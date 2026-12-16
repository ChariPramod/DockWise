"""The remaining-wait survival model on hand-built waits."""

import numpy as np
import pandas as pd
import pytest

from dockwise.models import remaining_wait as rw
from dockwise.models import wait_time

T0 = pd.Timestamp("2024-03-01 00:00")


def wait_table(rows) -> pd.DataFrame:
    """Waits from (hours until the end, outcome); one ship each, same port and class."""
    w = pd.DataFrame([
        {"wait": i, "mmsi": 100 + i, "port": "P", "vessel_class": "cargo", "is_tanker": 0, "length_m": 250,
         "start": T0, "end": T0 + pd.Timedelta(hours=h), "outcome": outcome, "dur_h": float(h),
         "start_date": T0.date(), "left_censored": False}
        for i, (h, outcome) in enumerate(rows)
    ])
    return w


def test_each_wait_is_cut_into_intervals_ending_with_its_outcome():
    w = wait_table([(13, rw.BERTH), (13, rw.CONTINUE), (5, rw.LEAVE), (12, rw.BERTH)])
    rows = rw.intervals(w)
    by_wait = rows.groupby("wait")["y"].apply(list).to_dict()
    assert by_wait[0] == [rw.CONTINUE, rw.CONTINUE, rw.BERTH]  # ends inside the third interval
    assert by_wait[1] == [rw.CONTINUE, rw.CONTINUE]  # censored: complete intervals only
    assert by_wait[2] == [rw.LEAVE]
    assert by_wait[3] == [rw.CONTINUE, rw.CONTINUE, rw.BERTH]  # at exactly 12 h: the [12, 18) interval
    assert rows.loc[rows["wait"] == 0, "elapsed_h"].tolist() == [0.0, 6.0, 12.0]


def test_a_wait_longer_than_the_follow_up_is_censored_there():
    hours = rw.STEP_HOURS * rw.MAX_STEPS + 30
    rows = rw.intervals(wait_table([(hours, rw.BERTH)]))
    assert len(rows) == rw.MAX_STEPS
    assert (rows["y"] == rw.CONTINUE).all()



def episode(mmsi, state, start, hours, port, port_final=None, wait_before=np.nan) -> dict:
    start = pd.Timestamp(start)
    return {"mmsi": mmsi, "state": state, "start": start, "end": start + pd.Timedelta(hours=hours),
            "hours": float(hours), "port": port, "port_final": port_final or port,
            "wait_hours_before": wait_before, "vessel_class": "cargo", "length_m": 250, "large": True,
            "left_censored": False, "right_censored": False}


def test_a_wait_and_the_berth_that_ends_it_are_charged_to_the_attributed_port():
    ep = pd.DataFrame([
        episode(1, "waiting", "2024-03-01 00:00", 20, "Long Beach", port_final="Los Angeles"),
        episode(1, "berth", "2024-03-01 21:00", 30, "Los Angeles", wait_before=20.0),
        episode(2, "waiting", "2024-03-01 00:00", 10, None, port_final="Savannah"),
        episode(2, "berth", "2024-03-01 11:00", 30, "Savannah", wait_before=10.0),
        episode(3, "berth", "2024-03-01 00:00", 30, "Houston", wait_before=0.0),
    ])
    by_berth = wait_time.build_calls(ep).set_index("mmsi")
    by_attributed = wait_time.build_calls(rw.attributed(ep)).set_index("mmsi")
    assert by_berth.loc[1, "port"] == "Los Angeles"
    assert by_attributed.loc[1, "port"] == "Long Beach"
    assert by_attributed.loc[1, "berthed"] and by_attributed.loc[1, "wait_hours"] == 20
    assert rw.waits(by_attributed.reset_index()).set_index("mmsi").loc[1, "outcome"] == rw.BERTH
    # a wait with no attributed port is not a wait at any port; the berth after it keeps its own
    assert by_attributed.loc[2, "port"] == "Savannah" and by_attributed.loc[2, "raw_wait_hours"] == 0
    assert by_attributed.loc[3, "port"] == "Houston"
    assert ep.loc[1, "port"] == "Los Angeles" and ep.loc[2, "port_final"] == "Savannah"  # input left alone


def test_queue_position_counts_open_waits_that_began_earlier():
    starts = np.array([0, 2, 5], dtype=np.int64)
    ends = np.array([10, 8, np.iinfo(np.int64).max], dtype=np.int64)
    # rows of the third wait (began at 5) at times 5 and 9, and of the first at time 0
    open_now, ahead = rw._open_counts(starts, ends, np.array([5, 5, 0]), np.array([5, 9, 0]))
    assert open_now.tolist() == [3, 2, 1]  # at 9 the second wait has ended
    assert ahead.tolist() == [2, 1, 0]


def test_life_table_shrinks_a_thin_port_toward_its_class():
    rows = pd.DataFrame({"port": ["A"] * 100 + ["B"] * 10, "vessel_class": "cargo", "elapsed_h": 0.0,
                         "y": [rw.BERTH] * 50 + [rw.CONTINUE] * 50 + [rw.BERTH] * 10})
    table = rw.LifeTable.fit(rows)
    hb, hl = table.hazards(pd.DataFrame({"port": ["A", "B", "C"], "vessel_class": "cargo", "elapsed_h": 1.0}))
    class_rate = 60 / 110
    assert hb[1] == pytest.approx((10 + rw.SHRINK * class_rate) / (10 + rw.SHRINK))
    assert hb[2] == pytest.approx(class_rate)  # an unseen port gets the class-wide hazard
    assert hb[0] < hb[1] and (hl == 0).all()


class ConstantHazard:
    def __init__(self, berth: float, leave: float):
        self.berth, self.leave = berth, leave

    def hazards(self, rows):
        return np.full(len(rows), self.berth), np.full(len(rows), self.leave)


def test_incidence_accumulates_berths_among_ships_still_waiting():
    state = pd.DataFrame({"elapsed_h": [0.0], "t0": [T0]})
    cif = rw.incidence(ConstantHazard(0.5, 0.25), state, horizons_h=(6, 12))
    assert cif[6][0] == pytest.approx(0.5)
    assert cif[12][0] == pytest.approx(0.5 + 0.25 * 0.5)  # a quarter still waiting after one interval
    assert rw.hours_to_even(ConstantHazard(0.5, 0.0), state)[0] == 6.0
    assert np.isnan(rw.hours_to_even(ConstantHazard(0.0, 0.5), state)[0])  # never more likely than not


def test_snapshot_attaches_the_estimate_to_waiting_ships_only(monkeypatch):
    from datetime import date

    from dockwise.serving import snapshot

    latest = pd.DataFrame({"mmsi": [1, 2], "waited_hours": [30.0, 5.0], "p_berth_24h": [0.4, 0.9],
                           "hours_to_even": [36.0, 6.0]})
    monkeypatch.setattr(rw, "latest_for", lambda as_of: latest)
    snap = pd.DataFrame({"mmsi": [1, 2, 3], "state": ["waiting", "berth", "waiting"]})
    out = snapshot._with_remaining_wait(snap, date(2024, 5, 31)).set_index("mmsi")
    assert out.loc[1, "p_berth_24h"] == 0.4
    assert np.isnan(out.loc[2, "p_berth_24h"])  # at berth: no remaining wait
    assert np.isnan(out.loc[3, "waited_hours"])  # waiting but not in the model's output
