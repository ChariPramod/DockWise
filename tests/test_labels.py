"""Label rules on hand-built cases, with a small synthetic geography.

    port P at (30.0, -90.0), a dock 200 m from it, an anchorage square 10-12 nm
    to the east and an oil terminal 21 nm east. Nothing else exists, unless a
    test adds a foreign port (`with_foreign_port`) or a coast and a border
    (`with_border`).
"""

import dataclasses
from datetime import date, timedelta

import numpy as np
import pandas as pd
import pytest
import shapely
from sklearn.neighbors import BallTree

from dockwise.ingest import noaa_ais
from dockwise.labels import episodes, port_day, reference, states

PORT = (30.0, -90.0)
OIL_TERMINAL = (30.0, -89.60)
DOCK = (30.0, -89.998)
ANCHORAGE = shapely.box(-89.80, 29.95, -89.76, 30.05)


def tree(points) -> BallTree:
    return BallTree(np.radians(np.array(points, dtype=float)), metric="haversine")


@pytest.fixture
def ref() -> reference.Reference:
    return reference.Reference(
        port_names=np.array(["P", "Oil Terminal"], dtype=object),
        port_calls={"cargo": np.array([900.0, 0.0]), "tanker": np.array([50.0, 400.0])},
        port_tree=tree([PORT, OIL_TERMINAL]),
        dock_tree=tree([DOCK]),
        anchorage_tree=shapely.STRtree([ANCHORAGE]),
        anchorage_ids=np.array([7]),
    )


FOREIGN_PORT = (30.0, -89.50)  # 5 nm beyond the oil terminal, and far busier than P


def with_foreign_port(ref: reference.Reference) -> reference.Reference:
    return dataclasses.replace(ref, foreign_calls={"cargo": np.array([5000.0]), "tanker": np.array([0.0])},
                               foreign_tree=tree([FOREIGN_PORT]))


# A coast 6 nm north of P, US land west of -89.9 and foreign land east of it, and a US dock
# that the coarse outline puts inside the foreign country
US_SIDE = shapely.box(-91.0, 30.1, -89.9, 31.0)
FOREIGN_SIDE = shapely.box(-89.9, 30.1, -88.5, 31.0)
INLAND_DOCK = (30.15, -89.85)
COUNTRIES = pd.DataFrame({"us": [True, False], "geometry": [US_SIDE, FOREIGN_SIDE]})


def with_border(ref: reference.Reference) -> reference.Reference:
    borders = {i: reference.border_of(lat, lon, COUNTRIES, reference.ATTRIBUTION_RADIUS_NM)
               for i, (lat, lon) in enumerate([PORT, OIL_TERMINAL])}
    return dataclasses.replace(ref, dock_tree=tree([DOCK, INLAND_DOCK]), borders=borders)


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


def test_a_ship_at_berth_is_at_the_nearest_port_whatever_its_class(ref):
    # 5 nm from the oil terminal and 16 nm from P: a cargo ship waiting there is waiting for P,
    # but one moored there is at the oil terminal
    berth = classify_one(ref, lat=30.0, lon=-89.70, nav_status=5, vessel_type=70)
    waiting = classify_one(ref, lat=30.0, lon=-89.70, sog=0.2, vessel_type=70)
    assert (berth.state, berth.port) == ("berth", "Oil Terminal")
    assert (waiting.state, waiting.port) == ("waiting", "P")


def test_a_ship_at_or_bound_for_a_foreign_port_is_in_no_us_queue(ref):
    abroad = with_foreign_port(ref)
    berth = classify_one(abroad, lat=30.0, lon=-89.52, nav_status=5)  # nearest the foreign port
    bound = classify_one(abroad, lat=30.0, lon=-89.70, sog=0.2)  # the foreign port's pull is the strongest
    anchored = classify_one(abroad, lat=30.0, lon=-89.78, nav_status=1)  # the same pull, in a US anchorage
    assert (berth.state, berth.port) == ("berth", None)
    assert (bound.state, bound.port) == ("waiting", None)
    assert (anchored.state, anchored.port) == ("waiting", "P")


def test_positions_in_foreign_waters_are_in_no_us_queue(ref):
    bordered = with_border(ref)

    def port_at(lat, lon, **over):
        return classify_one(bordered, lat=lat, lon=lon, **over).port

    assert port_at(30.0, -89.95, sog=0.2) == "P"  # at sea, the US shore the nearest land
    assert port_at(30.0, -89.85, sog=0.2) is None  # at sea, the foreign shore the nearest land
    assert port_at(30.2, -89.70, nav_status=5) is None  # moored inside the foreign country
    assert port_at(30.0, -89.78, nav_status=1) == "P"  # in a US anchorage ground, whatever the outline says
    assert port_at(*INLAND_DOCK) == "P"  # at a USACE dock, whatever the outline says
    assert reference.in_us_waters(30.5, -90.5, COUNTRIES)
    assert not reference.in_us_waters(30.5, -89.0, COUNTRIES)
    assert not reference.in_us_waters(25.0, -90.0, COUNTRIES)  # no land within reach: nobody's waters


def test_in_the_salish_sea_the_treaty_outline_alone_decides():
    cherry_point = (48.86, -122.75)
    # outlines that make Canada the nearest land west of Cherry Point, south of the boundary
    countries = pd.DataFrame({"us": [True, False], "geometry": [shapely.box(-122.7, 48.5, -122.0, 48.82),
                                                                  shapely.box(-123.5, 48.82, -122.0, 49.5)]})
    ref = reference.Reference(
        port_names=np.array(["Cherry Point"], dtype=object),
        port_calls={"cargo": np.array([10.0]), "tanker": np.array([200.0])},
        port_tree=tree([cherry_point]),
        dock_tree=tree([cherry_point]),
        anchorage_tree=shapely.STRtree([ANCHORAGE]),
        anchorage_ids=np.array([7]),
        borders={0: reference.border_of(*cherry_point, countries, reference.ATTRIBUTION_RADIUS_NM)},
    )
    assert classify_one(ref, lat=48.80, lon=-122.80, nav_status=1).port == "Cherry Point"
    assert classify_one(ref, lat=49.30, lon=-123.20, nav_status=1).port is None  # English Bay


def test_small_craft_are_left_out_but_ships_of_unknown_length_are_kept(ref):
    later = pd.Timestamp("2021-10-19 13:00")
    rows = [hour_row(mmsi=1, length_m=60),  # a workboat
            hour_row(mmsi=2, length_m=0),  # no static data: size unknown, so kept
            hour_row(mmsi=3, length_m=0), hour_row(mmsi=3, length_m=80, hour=later),  # small, once it says so
            hour_row(mmsi=4, length_m=150)]
    out = states.classify(pd.DataFrame(rows), ref)
    assert sorted(out["mmsi"].unique()) == [2, 4]


def test_a_day_without_vessel_hours_is_named_in_the_error(tmp_path, monkeypatch):
    monkeypatch.setattr(noaa_ais, "POSITIONS_DIR", tmp_path)
    day = date(2026, 6, 3)
    columns = {"mmsi": "int64", "ts": "datetime64[us]", "lon": "float64", "lat": "float64", "sog": "float32",
               "nav_status": "int16", "vessel_type": "int16", "length_m": "int16", "draft_m": "float32",
               "vessel_name": "str", "imo": "int32"}
    pd.DataFrame({c: pd.Series(dtype=t) for c, t in columns.items()}).to_parquet(noaa_ais.positions_path(day))
    with pytest.raises(ValueError, match="2026-06-03: no vessel-hours"):
        states.build_day(day)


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


def test_a_wait_that_ends_at_a_foreign_berth_is_charged_to_no_port(ref):
    abroad = with_foreign_port(ref)
    at_foreign_port = {"lat": FOREIGN_PORT[0], "lon": FOREIGN_PORT[1], "nav_status": 5}
    vh = vessel_track(abroad, [(20, UNDER_WAY), (30, AT_ANCHOR), (2, UNDER_WAY), (40, at_foreign_port), (20, UNDER_WAY)])
    wait, berth = episodes.build_episodes(vh).iloc[:2].itertuples()
    assert wait.port == "P" and pd.isna(berth.port)  # it waited in a US anchorage, then berthed abroad
    assert pd.isna(wait.next_berth_port) and pd.isna(wait.port_final)


def test_a_spell_mostly_in_foreign_waters_is_charged_to_no_port(ref):
    drifting = {"lat": 30.0, "sog": 0.2}
    vh = vessel_track(with_border(ref), [(20, UNDER_WAY), (10, drifting | {"lon": -89.95}),
                                         (20, drifting | {"lon": -89.85}), (20, UNDER_WAY)])
    ep = episodes.build_episodes(vh)
    assert len(ep) == 1 and ep.iloc[0].hours == 30 and pd.isna(ep.iloc[0].port)  # 10 hours US, 20 foreign
    assert episodes.usual_port(pd.Series(["P", None])) == "P"  # a tie goes to the port


def test_a_wait_past_max_wait_days_is_idle_not_a_queue(ref, monkeypatch):
    monkeypatch.setattr(port_day.registry, "load", lambda: pd.DataFrame({"name": ["P", "Oil Terminal"]}))
    long_wait = (episodes.MAX_WAIT_DAYS + 1) * 24
    idle = vessel_track(ref, [(20, UNDER_WAY), (long_wait, AT_ANCHOR), (2, UNDER_WAY), (40, ALONGSIDE), (20, UNDER_WAY)])
    queued = vessel_track(ref, [(20, UNDER_WAY), (30, AT_ANCHOR), (2, UNDER_WAY), (40, ALONGSIDE), (20, UNDER_WAY)])
    vh = pd.concat([idle.assign(mmsi=1), queued.assign(mmsi=2)], ignore_index=True)
    ep = episodes.build_episodes(vh)
    assert ep[ep["state"] == "waiting"].set_index("mmsi")["idle"].to_dict() == {1: True, 2: False}

    # the wait began at 20:00 on 17 October: from 20:00 on 16 November it is idle
    table = port_day.occupancy(vh, idle=port_day.idle_spells(ep)).set_index(["date", "port"])["waiting_mean"]
    assert table[(date(2021, 11, 15), "P")] == 1.0
    assert table[(date(2021, 11, 16), "P")] == pytest.approx(20 / 24)
    assert table[(date(2021, 11, 17), "P")] == 0.0

    flow = port_day.flow(ep).set_index(["date", "port"])
    after_idle = flow.loc[(date(2021, 11, 17), "P")]  # the berth after the idle wait
    assert after_idle.berth_arrivals == 1 and after_idle.arrivals_that_waited == 0
    assert np.isnan(after_idle.wait_hours_mean) and np.isnan(after_idle.waits_ended)
    # it left the queue on its 30th day, when the count above dropped it: 30 days, not 31
    left_queue = flow.loc[(date(2021, 11, 16), "P")]
    assert (left_queue.waits_ended, left_queue.wait_days_ended, left_queue.wait_days_sq_ended) == (1, 30, 900)
    # so the ship-days in the queue equal the ship-days of the waits that ended
    assert table.loc[:, "P"].sum() == pytest.approx(flow["wait_days_ended"].sum())


def test_a_wait_cut_by_the_start_of_the_data_has_no_length_to_average(ref):
    cut = vessel_track(ref, [(30, AT_ANCHOR), (2, UNDER_WAY), (40, ALONGSIDE), (20, UNDER_WAY)])
    seen = vessel_track(ref, [(14, UNDER_WAY), (16, AT_ANCHOR), (2, UNDER_WAY), (40, ALONGSIDE), (20, UNDER_WAY)])
    ep = episodes.build_episodes(pd.concat([cut.assign(mmsi=1), seen.assign(mmsi=2)], ignore_index=True))
    row = port_day.flow(ep).set_index("date").loc[date(2021, 10, 18)]  # both berth at 08:00
    assert row.berth_arrivals == 2 and row.arrivals_that_waited == 2 and row.waits_left_censored == 1
    assert row.wait_hours_mean == 16  # the known wait only, not (30 + 16) / 2


def test_flow_is_blank_on_the_days_the_edges_of_a_run_cut():
    first, last = date(2024, 1, 1), date(2024, 3, 1)
    days = [d.date() for d in pd.date_range(first, last)]
    columns = [*port_day.ARRIVAL_COLUMNS, *port_day.ARRIVAL_WAIT_COLUMNS, *port_day.ENDED_COLUMNS]
    table = pd.DataFrame({"date": days, "port": "P"}).assign(**dict.fromkeys(columns, 1.0))
    table.loc[table["date"] == date(2024, 2, 10), list(port_day.FLOW_COUNTS)] = np.nan  # a day with no flow
    out = port_day.complete_flow(table, [(first, last)]).set_index("date")

    def blank(column):
        return [d for d in days if np.isnan(out.loc[d, column])]

    assert blank("berth_arrivals") == [first]  # berths begun in the first hours are cut
    assert blank("arrivals_that_waited") == blank("wait_hours_mean") == days[:32]  # to 1 February
    assert blank("waits_ended") == [*days[:31], last]
    assert out.loc[date(2024, 2, 10), "waits_ended"] == 0  # a quiet day inside the run is a zero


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


@pytest.mark.parametrize("missing", [[], [1], list(range(1, 8)), list(range(9))])
def test_build_range_summarises_missing_positions(tmp_path, monkeypatch, caplog, missing):
    first = date(2025, 3, 1)
    days = [first + timedelta(days=i) for i in range(9)]
    present = [d for i, d in enumerate(days) if i not in missing]
    monkeypatch.setattr(port_day.noaa_ais, "POSITIONS_DIR", tmp_path)
    for day in present:
        port_day.noaa_ais.positions_path(day).touch()
    built, rebuilt = [], []
    output = tmp_path / "port_day.parquet"
    monkeypatch.setattr(states, "build_day", built.append)

    def rebuild():
        rebuilt.append(True)
        return output

    monkeypatch.setattr(port_day, "rebuild", rebuild)
    if present:
        assert port_day.build_range(days[0], days[-1]) == output
    else:
        with pytest.raises(FileNotFoundError, match="no AIS positions"):
            port_day.build_range(days[0], days[-1])
    assert built == present
    assert len(rebuilt) == bool(present)
    warnings = [r.message for r in caplog.records if r.name == port_day.__name__]
    if not missing:
        assert not warnings
    else:
        assert len(warnings) == 1
        assert f"{len(missing)} day(s)" in warnings[0]
        for i in missing[:5]:
            assert str(days[i]) in warnings[0]
        for i in missing[5:]:
            assert str(days[i]) not in warnings[0]
        assert f"dockwise ingest noaa-ais {days[missing[0]]}" in warnings[0]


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


def thinning_feed(offshore: int = 0) -> pd.DataFrame:
    """Two days of vessel-hours whose coverage near the ports collapses at 14:00 on the second,
    with `offshore` ships far out at sea seen in every hour."""
    rows = []
    for day, cut in ((pd.Timestamp("2026-06-03"), 24), (pd.Timestamp("2026-06-04"), 14)):
        for h in range(24):
            hour, complete = day + pd.Timedelta(hours=h), h < cut
            moving = {"hour": hour, "port": None, "state": "moving", "vessel_class": "cargo", "large": False}
            rows += [moving | {"mmsi": m, "near_port": True} for m in range(200 if complete else 2)]
            rows += [moving | {"mmsi": 5000 + m, "near_port": False} for m in range(offshore)]
            if complete:  # three ships wait at P whenever the feed is complete
                rows += [{"mmsi": 1000 + k, "hour": hour, "port": "P", "state": "waiting",
                          "vessel_class": "cargo", "large": True, "near_port": True} for k in range(3)]
    return pd.DataFrame(rows)


def test_port_day_counts_skip_hours_the_feed_missed(monkeypatch):
    monkeypatch.setattr(port_day.registry, "load", lambda: pd.DataFrame({"name": ["P"]}))
    table = port_day.occupancy(thinning_feed()).set_index("date")
    assert table["waiting_mean"].tolist() == pytest.approx([3.0, 3.0])  # not 3 x 14 / 24 on the short day
    assert table["hours_observed"].tolist() == [24, 14]


def test_the_feed_is_judged_by_the_ships_near_the_ports(monkeypatch):
    # ships far out at sea keep each hour's total up while the ports go dark
    monkeypatch.setattr(port_day.registry, "load", lambda: pd.DataFrame({"name": ["P"]}))
    table = port_day.occupancy(thinning_feed(offshore=300)).set_index("date")
    assert table["hours_observed"].tolist() == [24, 14]
    assert table["waiting_mean"].tolist() == pytest.approx([3.0, 3.0])


def test_ports_the_archive_does_not_cover_are_blank_not_zero():
    ports = pd.DataFrame({"name": ["P", "Kodiak"], "lat": [30.0, 57.79], "lon": [-90.0, -152.41]})
    vh = pd.DataFrame({"lat": [30.0] * 30 + [30.5], "lon": [-90.0] * 30 + [-90.2], "near_port": True})
    seen = port_day.port_vessel_hours(vh, ports)
    assert seen.to_dict() == {"P": 31, "Kodiak": 0}
    day = date(2026, 6, 3)
    table = pd.DataFrame({"date": [day, day], "port": ["P", "Kodiak"], "waiting_mean": [0.0, 0.0],
                          "hours_observed": [24.0, 24.0]})
    out = port_day.with_coverage(table, seen / 1.0).set_index("port")  # one day
    assert out["covered"].to_dict() == {"P": True, "Kodiak": False}
    assert out.loc["P", "waiting_mean"] == 0.0  # a zero queue where ships are seen
    assert out.loc["Kodiak", ["waiting_mean", "hours_observed"]].isna().all()  # unknown where none can be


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
