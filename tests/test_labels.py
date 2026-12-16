"""Label rules on hand-built cases, with a small synthetic geography.

    port P at (30.0, -90.0), a dock 200 m from it, and an anchorage square
    10-12 nm to the east. Nothing else exists.
"""

import numpy as np
import pandas as pd
import pytest
import shapely
from sklearn.neighbors import BallTree

from dockwise.labels import episodes, port_day, reference, states

PORT = (30.0, -90.0)
DOCK = (30.0, -89.998)
ANCHORAGE = shapely.box(-89.80, 29.95, -89.76, 30.05)


@pytest.fixture
def ref() -> reference.Reference:
    def tree(points):
        return BallTree(np.radians(np.array(points, dtype=float)), metric="haversine")

    return reference.Reference(
        port_names=np.array(["P", "Oil Terminal"], dtype=object),
        port_calls={"cargo": np.array([900.0, 0.0]), "tanker": np.array([50.0, 400.0])},
        port_tree=tree([PORT, (30.0, -89.60)]),
        dock_tree=tree([DOCK]),
        anchorage_tree=shapely.STRtree([ANCHORAGE]),
        anchorage_ids=np.array([7]),
    )


def hour_row(**over) -> dict:
    row = {
        "mmsi": 366000001, "hour": pd.Timestamp("2021-10-19 12:00"), "n_points": 60,
        "lat": DOCK[0], "lon": DOCK[1], "sog": 0.0, "nav_status": 0, "vessel_type": 70,
        "length_m": 300, "draft_m": 12.0, "vessel_name": "TEST", "imo": 9000001,
        "span_h": 4, "extent_nm": 0.05,
    }  # fmt: skip
    return row | over


def classify_one(ref, **over) -> pd.Series:
    return states.classify(pd.DataFrame([hour_row(**over)]), ref).iloc[0]


def test_stationary_at_a_dock_is_at_berth(ref):
    assert classify_one(ref).state == "berth"


def test_anchored_in_an_anchorage_is_waiting(ref):
    row = classify_one(ref, lat=30.0, lon=-89.78, nav_status=1)
    assert (row.state, row.anchorage_id) == ("waiting", 7)


def test_drifting_slowly_in_a_small_area_is_waiting(ref):
    row = classify_one(ref, lat=29.7, lon=-89.9, sog=1.4, extent_nm=3.0)
    assert row.state == "waiting"


def test_slow_transit_is_not_waiting(ref):
    # 2.5 kn but covering 10 nm in four hours: a ship going somewhere slowly
    row = classify_one(ref, lat=29.7, lon=-89.9, sog=2.5, extent_nm=10.0)
    assert row.state == "moving"


def test_stopped_far_from_every_port_is_not_a_queue(ref):
    row = classify_one(ref, lat=27.0, lon=-88.0, sog=0.1)
    assert row.state == "moving" and row.port is None


def test_moored_away_from_listed_docks_still_counts_as_berth(ref):
    row = classify_one(ref, lat=29.9, lon=-89.9, nav_status=5)
    assert row.state == "berth"


def test_cargo_ship_is_charged_to_the_cargo_port_not_the_nearest_port(ref):
    # 13 nm from P, 8 nm from the oil terminal, which no cargo ship ever calls at
    cargo = classify_one(ref, lat=30.0, lon=-89.75, sog=0.2, vessel_type=70)
    tanker = classify_one(ref, lat=30.0, lon=-89.75, sog=0.2, vessel_type=80)
    assert cargo.state == tanker.state == "waiting"
    assert (cargo.port, tanker.port) == ("P", "Oil Terminal")


def test_foreign_waters_are_never_charged_to_a_us_port():
    english_bay = (49.30, -123.20)
    ref = reference.Reference(
        port_names=np.array(["Cherry Point"], dtype=object),
        port_calls={"cargo": np.array([10.0]), "tanker": np.array([200.0])},
        port_tree=BallTree(np.radians([[48.86, -122.75]]), metric="haversine"),
        dock_tree=BallTree(np.radians([[48.86, -122.75]]), metric="haversine"),
        anchorage_tree=shapely.STRtree([ANCHORAGE]),
        anchorage_ids=np.array([7]),
    )
    row = classify_one(ref, lat=english_bay[0], lon=english_bay[1], nav_status=1)
    assert row.state == "waiting" and row.port is None


def vessel_track(ref, spells) -> pd.DataFrame:
    """Consecutive hours for one vessel from (hours, overrides) spells, classified."""
    rows, hour = [], pd.Timestamp("2021-10-17 00:00")
    for hours, over in spells:
        for _ in range(hours):
            rows.append(hour_row(hour=hour, **over))
            hour += pd.Timedelta(hours=1)
    return states.classify(pd.DataFrame(rows), ref)


AT_ANCHOR = {"lat": 30.0, "lon": -89.78, "nav_status": 1}
UNDER_WAY = {"lat": 30.0, "lon": -89.9, "sog": 9.0, "extent_nm": 30.0}
ALONGSIDE = {"nav_status": 5}


def test_a_wait_followed_by_a_berth_is_linked_and_timed(ref):
    vh = vessel_track(ref, [(20, UNDER_WAY), (30, AT_ANCHOR), (2, UNDER_WAY), (40, ALONGSIDE), (20, UNDER_WAY)])
    ep = episodes.build_episodes(vh)
    assert ep.state.tolist() == ["waiting", "berth"]
    wait, berth = ep.iloc[0], ep.iloc[1]
    assert wait.hours == 30 and wait.next_berth_port == "P" and wait.port_final == "P"
    assert berth.wait_hours_before == 30
    assert not wait.left_censored and not berth.right_censored


def test_a_short_reposition_does_not_split_a_wait(ref):
    vh = vessel_track(ref, [(20, UNDER_WAY), (10, AT_ANCHOR), (3, UNDER_WAY | {"lon": -89.79}), (10, AT_ANCHOR), (20, UNDER_WAY)])
    ep = episodes.build_episodes(vh)
    assert len(ep) == 1 and ep.iloc[0].hours == 23


def test_spells_touching_the_edge_of_the_data_are_flagged(ref):
    vh = vessel_track(ref, [(30, AT_ANCHOR), (20, UNDER_WAY), (30, ALONGSIDE)])
    ep = episodes.build_episodes(vh)
    assert ep.iloc[0].left_censored and ep.iloc[-1].right_censored


def test_berth_without_a_preceding_wait_has_zero_wait(ref):
    vh = vessel_track(ref, [(20, UNDER_WAY), (15, ALONGSIDE), (20, UNDER_WAY)])
    assert episodes.build_episodes(vh).iloc[0].wait_hours_before == 0


def test_flow_counts_finished_waits_with_their_lengths(ref):
    one = vessel_track(ref, [(20, UNDER_WAY), (30, AT_ANCHOR), (2, UNDER_WAY), (40, ALONGSIDE), (20, UNDER_WAY)])
    edge = vessel_track(ref, [(30, AT_ANCHOR), (20, UNDER_WAY), (30, ALONGSIDE)]).assign(mmsi=2)
    ep = episodes.build_episodes(pd.concat([one, edge], ignore_index=True))
    waits = port_day.flow(ep).dropna(subset=["waits_ended"]).set_index("date")
    # the second ship's wait began before the data did, so its length is unknown and it is left out
    assert list(waits.index) == [pd.Timestamp("2021-10-19").date()]  # last waiting hour 01:00 on the 19th
    row = waits.iloc[0]
    assert row.waits_ended == 1 and row.wait_days_ended == pytest.approx(1.25)
    assert row.wait_days_sq_ended == pytest.approx(1.5625)


def test_contiguous_runs():
    days = [pd.Timestamp(d).date() for d in ("2021-10-16", "2021-10-17", "2021-10-19", "2021-11-02")]
    assert [len(run) for run in episodes.contiguous_runs(days)] == [2, 1, 1]


def test_port_day_counts_average_ships_and_fills_zeros(ref, monkeypatch):
    monkeypatch.setattr(port_day.registry, "load", lambda: pd.DataFrame({"name": ["P", "Oil Terminal"]}))
    day = [(24, AT_ANCHOR)]
    half = [(12, AT_ANCHOR), (12, UNDER_WAY)]
    vh = pd.concat([vessel_track(ref, day).assign(mmsi=1), vessel_track(ref, half).assign(mmsi=2)])
    table = port_day.occupancy(vh).set_index("port")
    assert table.loc["P", "waiting_mean"] == pytest.approx(1.5)
    assert table.loc["P", "waiting_max"] == 2
    assert table.loc["P", "waiting_large_cargo_mean"] == pytest.approx(1.5)
    assert table.loc["Oil Terminal", "waiting_mean"] == 0
    assert table.loc["P", "queue_share"] == pytest.approx(1.0)


def test_port_day_counts_skip_hours_the_feed_missed(monkeypatch):
    monkeypatch.setattr(port_day.registry, "load", lambda: pd.DataFrame({"name": ["P"]}))
    rows = []
    for day, cut in ((pd.Timestamp("2026-06-03"), 24), (pd.Timestamp("2026-06-04"), 14)):
        for h in range(24):
            hour, complete = day + pd.Timedelta(hours=h), h < cut
            rows += [{"mmsi": m, "hour": hour, "port": None, "state": "moving", "vessel_class": "cargo",
                      "large": False} for m in range(200 if complete else 2)]
            if complete:  # three ships wait at P whenever the feed is complete
                rows += [{"mmsi": 1000 + k, "hour": hour, "port": "P", "state": "waiting",
                          "vessel_class": "cargo", "large": True} for k in range(3)]
    table = port_day.occupancy(pd.DataFrame(rows)).set_index("date")
    assert table["waiting_mean"].tolist() == pytest.approx([3.0, 3.0])  # not 3 x 14 / 24 on the short day
    assert table["hours_observed"].tolist() == [24, 14]


def test_port_day_counts_only_tagged_container_ships(ref, monkeypatch):
    monkeypatch.setattr(port_day.registry, "load", lambda: pd.DataFrame({"name": ["P", "Oil Terminal"]}))
    day = [(24, AT_ANCHOR)]
    vh = pd.concat([vessel_track(ref, day).assign(mmsi=1), vessel_track(ref, day).assign(mmsi=2)])
    tagged = port_day.occupancy(vh, pd.Index([1])).set_index("port")
    assert tagged.loc["P", "waiting_cargo_mean"] == pytest.approx(2.0)
    assert tagged.loc["P", "waiting_container_mean"] == pytest.approx(1.0)
    assert tagged.loc["Oil Terminal", "waiting_container_mean"] == 0
    # no register yet: unknown, not zero
    assert port_day.occupancy(vh)["waiting_container_mean"].isna().all()
