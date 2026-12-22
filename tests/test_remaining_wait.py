"""The remaining-wait survival model on hand-built waits."""

import numpy as np
import pandas as pd
import pytest

from dockwise.evaluation import metrics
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


def test_a_ship_counts_in_the_queue_for_30_days_and_is_idle_after_that():
    # ship 0 waits 40 days; ship 1 arrives on day 29 and waits four days
    w = wait_table([(24 * 40, rw.BERTH), (24 * 4, rw.BERTH)])
    arrival = T0 + pd.Timedelta(days=29)
    w.loc[1, ["start", "end"]] = [arrival, arrival + pd.Timedelta(days=4)]
    rows = rw.add_queue_position(rw.intervals(w), w)
    second = rows[rows["wait"] == 1].sort_values("t0")
    # on day 29 nobody can know ship 0 is not queueing; from day 30 it no longer counts
    assert second["queue_class_now"].tolist()[:6] == [2, 2, 2, 2, 1, 1]
    assert second["ahead"].tolist()[:6] == [1, 1, 1, 1, 0, 0]
    assert (rows["wait"] == 0).sum() == rw.MAX_STEPS  # its own first 14 days are still learned from


def test_an_idle_ship_is_not_served():
    w = wait_table([(24 * 31, rw.CONTINUE), (24, rw.CONTINUE)])
    end = T0 + pd.Timedelta(days=31)
    w.loc[1, "start"] = end - pd.Timedelta(days=1)
    ctx = pd.DataFrame([{"port": "P", "date": end.date(), "port_code": 0, "region_code": 0, "queue_prev": 1.0,
                         "berth_prev": 1.0, "berth_mean7": 1.0, "queue_vs_normal": 0.0}])
    state = rw.current_state(w, ctx, end)
    assert state["mmsi"].tolist() == [101] and state["queue_class_now"].tolist() == [1]


def test_queue_position_counts_open_waits_that_began_earlier():
    starts = np.array([0, 2, 5], dtype=np.int64)
    ends = np.array([10, 8, np.iinfo(np.int64).max], dtype=np.int64)
    # rows of the third wait (began at 5) at times 5 and 9, and of the first at time 0
    open_now, ahead = rw._open_counts(starts, ends, np.array([5, 5, 0]), np.array([5, 9, 0]))
    assert open_now.tolist() == [3, 2, 1]  # at 9 the second wait has ended
    assert ahead.tolist() == [2, 1, 0]


def test_a_ship_counts_itself_in_its_queue_on_every_interval():
    w = wait_table([(12, rw.BERTH)])  # alone; its last interval starts at its end, 12 h on
    rows = rw.add_queue_position(rw.intervals(w), w)
    assert rows["queue_class_now"].tolist() == [1, 1, 1] and rows["ahead"].tolist() == [0, 0, 0]
    # a second wait from 6 h to 30 h: the first ship is ahead of it until the first ends
    w = wait_table([(12, rw.BERTH), (24, rw.BERTH)])
    w.loc[1, ["start", "end"]] = [T0 + pd.Timedelta(hours=6), T0 + pd.Timedelta(hours=30)]
    rows = rw.add_queue_position(rw.intervals(w), w)
    by_wait = rows.groupby("wait")[["queue_class_now", "ahead"]].agg(list)
    assert by_wait.loc[0, "queue_class_now"] == [1, 2, 2] and by_wait.loc[0, "ahead"] == [0, 0, 0]
    assert by_wait.loc[1, "queue_class_now"] == [2, 1, 1, 1, 1] and by_wait.loc[1, "ahead"] == [1, 0, 0, 0, 0]
    # serving: a ship still waiting counts itself the same way
    open_w = wait_table([(12, rw.CONTINUE)])
    state = open_w.assign(t0=T0 + pd.Timedelta(hours=12))
    assert rw.add_queue_position(state, open_w)["queue_class_now"].tolist() == [1]


def brute_force_position(w: pd.DataFrame, rows: pd.DataFrame) -> tuple[list[int], list[int]]:
    """The row's own ship plus the other open waits of its port and class, and those that began earlier."""
    end = w["end"].where(w["outcome"] != rw.CONTINUE, pd.Timestamp.max)
    queue, ahead = [], []
    for r in rows.itertuples():
        same = (w["port"] == r.port) & (w["vessel_class"] == r.vessel_class) & (w["wait"] != r.wait)
        open_ = same & (w["start"] <= r.t0) & (r.t0 < end)
        queue.append(int(open_.sum()) + 1)
        ahead.append(int((open_ & (w["start"] < r.start)).sum()))
    return queue, ahead


def test_queue_position_matches_a_brute_force_count():
    rng = np.random.default_rng(0)
    for _ in range(60):
        n = int(rng.integers(1, 9))
        starts = T0 + pd.to_timedelta(6 * rng.integers(0, 6, n), unit="h")  # on interval edges: ties
        hours = 6.0 * rng.integers(1, 5, n) + rng.choice([0.0, 3.0], n)  # some end on an edge
        outcome = rng.choice([rw.BERTH, rw.LEAVE, rw.CONTINUE], n)
        w = pd.DataFrame({"wait": np.arange(n), "mmsi": np.arange(n), "port": rng.choice(["P", "Q"], n),
                          "vessel_class": rng.choice(["cargo", "tanker"], n), "is_tanker": 0, "length_m": 200,
                          "start": starts, "end": starts + pd.to_timedelta(hours, unit="h"), "outcome": outcome,
                          "dur_h": hours, "start_date": T0.date(), "left_censored": False})
        rows = rw.add_queue_position(rw.intervals(w), w)
        queue, ahead = brute_force_position(w, rows)
        assert rows["queue_class_now"].tolist() == queue and rows["ahead"].tolist() == ahead


def test_the_open_wait_sweep_matches_a_brute_force_count():
    rng = np.random.default_rng(1)
    for _ in range(300):
        n = int(rng.integers(1, 8))
        starts = rng.integers(0, 8, n).astype(np.int64)  # small range: equal starts, ends and row times
        ends = starts + rng.integers(1, 5, n)
        pick = rng.integers(0, n, 5)
        row_start, row_time = starts[pick], starts[pick] + rng.integers(0, 6, 5)
        open_now, ahead = rw._open_counts(starts, ends, row_start, row_time)
        is_open = (starts[None, :] <= row_time[:, None]) & (row_time[:, None] < ends[None, :])
        assert open_now.tolist() == is_open.sum(axis=1).tolist()
        assert ahead.tolist() == (is_open & (starts[None, :] < row_start[:, None])).sum(axis=1).tolist()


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


def test_no_chance_is_given_beyond_the_span_the_model_is_trained_on():
    elapsed = [10.0, 320.0, 400.0]  # the model is trained on the first 336 h of a wait
    state = pd.DataFrame({"mmsi": [1, 2, 3], "port": "P", "vessel_class": "cargo", "length_m": 250.0,
                          "start": [T0 - pd.Timedelta(hours=e) for e in elapsed], "elapsed_h": elapsed,
                          "t0": T0, "queue_class_now": 1, "ahead": 0})
    out = rw.describe_waiting(ConstantHazard(0.1, 0.0), state).set_index("mmsi")
    chances = [f"p_berth_{h}h" for h in rw.HORIZONS_H]
    assert out.loc[1, chances].notna().all() and pd.isna(out.loc[1, "no_estimate_reason"])
    assert out.loc[1, "hours_to_even"] == 42.0  # 1 - 0.9 ** 7 > 0.5
    assert out.loc[2, "p_berth_12h"] == pytest.approx(0.19) and out.loc[2, ["p_berth_24h", "p_berth_48h"]].isna().all()
    assert "24, 48 h" in out.loc[2, "no_estimate_reason"] and np.isnan(out.loc[2, "hours_to_even"])
    assert out.loc[3, chances].isna().all() and "336 h" in out.loc[3, "no_estimate_reason"]


def test_a_berth_exactly_24_hours_on_is_not_within_24_hours():
    w = wait_table([(24, rw.BERTH), (23, rw.BERTH)])
    lm = rw.landmark_rows(rw.intervals(w), w, data_end=T0 + pd.Timedelta(days=10))
    at_start = lm[lm["landmark_h"] == 0].set_index("wait")["berthed_within"]
    assert not at_start[0] and at_start[1]  # [t, t + 24 h), the four intervals the forecast sums


def test_the_gate_resamples_blocks_of_consecutive_start_days(monkeypatch):
    seen = []

    def record(values, clusters, statistic, *, block, n_boot):
        seen.append((block, clusters.dtype.kind))
        return 0.0, 0.0

    monkeypatch.setattr(metrics, "block_bootstrap_ci", record)
    days = np.array([T0.date()] * 3)
    rw.improvement_ci(np.ones(3), np.ones(3), days, n_boot=5)
    assert seen == [(rw.BOOT_BLOCK_DAYS, "M")] and rw.BOOT_BLOCK_DAYS == 28


def test_snapshot_attaches_the_estimate_to_waiting_ships_only(monkeypatch, tmp_path):
    from datetime import date

    from dockwise.labels import episodes
    from dockwise.serving import snapshot

    # ship 1 moved here from another anchorage: its older wait is listed too, and is not the one shown
    latest = pd.DataFrame({"mmsi": [1, 1, 2], "waited_hours": [30.0, 41.0, 5.0], "p_berth_24h": [0.4, 0.6, 0.9],
                           "hours_to_even": [36.0, 9.0, 6.0],
                           "waiting_since": pd.to_datetime(["2024-05-30 18:00", "2024-05-30 07:00", "2024-05-31 00:00"])})
    monkeypatch.setattr(rw, "latest_for", lambda as_of: latest)
    monkeypatch.setattr(snapshot, "_model_cards", lambda: {rw.NAME: {"data": {"modelled_ports": ["P"]}}})
    monkeypatch.setattr(episodes, "EPISODES_FILE", tmp_path / "episodes.parquet")
    back = [episode(3, "berth", "2024-05-30 00:00", 24, "P"), episode(3, "waiting", "2024-05-31 14:00", 10, "P")]
    pd.DataFrame(back).to_parquet(episodes.EPISODES_FILE, index=False)
    snap = pd.DataFrame({"mmsi": [1, 2, 3], "state": ["waiting", "berth", "waiting"],
                         "hour": pd.Timestamp("2024-05-31 23:00")})
    out = snapshot._with_remaining_wait(snap, date(2024, 5, 31)).set_index("mmsi")
    assert out.loc[1, "p_berth_24h"] == 0.4
    assert np.isnan(out.loc[2, "p_berth_24h"])  # at berth: no remaining wait
    # waiting but not in the model's output: how long, and why there is no chance
    assert out.loc[3, "waited_hours"] == 10.0 and np.isnan(out.loc[3, "p_berth_24h"])
    assert out.loc[3, "no_estimate_reason"].startswith("waiting again after a berth")


def test_waiting_ships_the_model_leaves_out_get_a_length_and_a_reason():
    end = pd.Timestamp("2025-07-01")

    def spell(mmsi, state, port, hours_ago, until=0, left=False):
        start = end - pd.Timedelta(hours=hours_ago)
        stop = end - pd.Timedelta(hours=until)
        return {"mmsi": mmsi, "state": state, "port": port, "port_final": port, "start": start, "end": stop,
                "hours": hours_ago - until, "wait_hours_before": 0.0, "vessel_class": "cargo", "length_m": 250,
                "large": True, "left_censored": left, "right_censored": until == 0}

    ep = pd.DataFrame([
        spell(1, "berth", "P", 60, 20), spell(1, "waiting", "P", 20),  # back at anchor after a berth
        spell(2, "waiting", "Q", 30),                                  # a port outside the training panel
        spell(3, "waiting", "P", 500, left=True),                      # there when its record began
        spell(4, "waiting", "P", 40),                                  # not asked about
    ])
    out = rw.waiting_without_estimate(ep, {1, 2, 3}, {"P"}, end).set_index("mmsi")
    assert out["waited_hours"].to_dict() == {1: 20.0, 2: 30.0, 3: 500.0}
    assert out.loc[1, "no_estimate_reason"].startswith("waiting again after a berth;")
    assert out.loc[2, "no_estimate_reason"].startswith("port not modelled;")
    assert out.loc[3, "no_estimate_reason"].startswith("start of wait not known;")
