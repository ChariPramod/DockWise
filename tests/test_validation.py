"""The container-ship register and the comparison with the official BTS series."""

from datetime import date

import pandas as pd
import pytest

from dockwise.labels import validate, vessels


def hours(rows) -> pd.DataFrame:
    """Berth hours from (mmsi, dock, hours); dock -1 means no dock point nearby."""
    return pd.DataFrame(rows, columns=["mmsi", "dock", "hours"])


NAMES = pd.Series({1: "MSC ANNA", 2: "MAERSK KOLKATA", 3: "NORTHERN JUVENILE", 4: "GLOVIS STAR",
                   5: "PACIFIC BULKER", 9: "EVER GIVEN"}, name="name")
# Dock 0 is a container terminal used by two liner-named ships and one chartered ship;
# dock 1 is a car and bulk terminal; dock 7 is used by one liner-named ship only.
BERTHS = hours([(1, 0, 100), (2, 0, 80), (3, 0, 60), (3, 1, 10), (3, -1, 300),
                (4, 1, 100), (5, 1, 90), (9, 7, 100)])


def test_weak_labels_match_brands_not_lookalike_names():
    names = pd.Series(["MSC ANNA", "ONE APUS", "ONEGO SPIRIT", "EVER GIVEN", "EVEREST", "HOEGH TRAVELLER",
                       "PACIFIC BULKER", "MORNING LEADER"])
    labels = vessels.weak_labels(names)
    assert labels["liner"].tolist() == [True, True, False, True, False, False, False, False]
    assert labels["other"].tolist() == [False, False, False, False, False, True, True, True]


def test_docks_learned_from_liner_ships_tag_a_chartered_container_ship():
    tags = vessels.tag(BERTHS, vessels.weak_labels(NAMES)["liner"])
    assert tags["container"].to_dict() == {1: True, 2: True, 3: True, 4: False, 5: False, 9: True}
    # hours away from any dock point say nothing about the ship, so they do not dilute its share
    assert tags.loc[3, "container_share"] == pytest.approx(60 / 70)


def test_a_dock_seen_for_a_few_hours_is_not_trusted():
    tags = vessels.tag(hours([(1, 0, 5)]), pd.Series({1: True}))
    assert not tags.loc[1, "container"]  # 5 / (5 + PRIOR_HOURS) is below the dock threshold


def test_check_never_grades_a_ship_with_docks_scored_from_itself():
    liner = vessels.weak_labels(NAMES)["liner"]
    assert vessels.tag(BERTHS, liner).loc[9, "container"]
    result = vessels.check(BERTHS, NAMES)
    # ship 9 is the only liner at dock 7, so with it held out dock 7 scores zero
    assert result["liner_named"] == 3
    assert result["liner_recall"] < 1.0
    assert result["other_named"] == 2 and result["other_tagged"] == 0.0


def test_thresholds_are_chosen_by_recall_without_tagging_car_carriers(monkeypatch):
    calls = []

    def fake_check(hours, names, dock_share=0.2, ship_share=0.5):
        calls.append((dock_share, ship_share))
        # the loosest setting finds the most liner ships but tags car carriers; the next is clean
        recall = {0.1: 0.99, 0.2: 0.95, 0.3: 0.95}[dock_share]
        return {"liner_named": 10, "liner_recall": recall, "other_named": 5,
                "other_tagged": 0.2 if dock_share == 0.1 else 0.0, "tagged": 1, "tagged_without_brand": 0}

    monkeypatch.setattr(vessels, "check", fake_check)
    monkeypatch.setattr(vessels, "THRESHOLD_GRID", ((0.1, 0.5), (0.2, 0.5), (0.3, 0.5)))
    chosen, grid = vessels.choose(BERTHS, NAMES)
    assert len(grid) == 3 and calls == [(0.1, 0.5), (0.2, 0.5), (0.3, 0.5)]
    assert chosen["dock_liner_share"] == 0.3  # 0.1 tags car carriers; 0.2 and 0.3 tie, the stricter wins


def test_a_setting_over_the_false_tag_limit_is_rejected_however_little(monkeypatch):
    # dock 0 is used by ten liner-named ships, dock 2 by two and a bulker, dock 1 by 95 bulkers.
    # The looser setting finds every liner-named ship but tags the bulker at dock 2: 1 in 96,
    # 0.0104, which rounds to the 0.01 limit but is over it.
    names = pd.Series({m: f"MSC SHIP {m}" for m in range(1, 13)}
                      | {m: f"PACIFIC BULKER {m}" for m in range(101, 197)}, name="name")
    berths = hours([(m, 0, 100) for m in range(1, 11)] + [(11, 2, 100), (12, 2, 100), (101, 2, 100)]
                   + [(m, 1, 100) for m in range(102, 197)])
    monkeypatch.setattr(vessels, "THRESHOLD_GRID", ((0.4, 0.5), (0.7, 0.5)))
    chosen, grid = vessels.choose(berths, names)
    assert grid[0]["liner_recall"] == 1.0 and grid[0]["other_tagged"] == pytest.approx(1 / 96)
    assert grid[1]["liner_recall"] < 1.0 and grid[1]["other_tagged"] == 0.0
    assert chosen["dock_liner_share"] == 0.7


PORTS = pd.DataFrame({
    "name": ["Los Angeles-Long Beach", "Savannah", "Charleston", "Houston"],
    "region": ["West Coast", "East Coast", "East Coast", "Gulf Coast"],
    "in_us_waters": [True, True, True, True],
})


def labels_on(day: date, counts: dict[str, float]) -> pd.DataFrame:
    return pd.DataFrame([{"date": day, "port": p, "waiting_cargo_mean": 2 * n, "waiting_large_cargo_mean": 1.5 * n,
                          "waiting_container_mean": n} for p, n in counts.items()])


def test_series_sum_the_ports_they_cover_and_split_the_periods():
    tuning, held = date(2023, 12, 26), date(2024, 1, 2)
    counts = {"Los Angeles-Long Beach": 1.0, "Savannah": 4.0, "Charleston": 2.0, "Houston": 3.0}
    labels = pd.concat([labels_on(tuning, counts), labels_on(held, counts)])
    official = pd.DataFrame([
        {"date": d, "series": s, "official": v}
        for d in (tuning, held)
        for s, v in (("LA-LB awaiting berth", 1.0), ("East Coast anchored", 9.0),
                     ("Other ports awaiting berth", 5.0), ("All U.S. ports awaiting berth", 10.0))
    ])
    df = validate.series_joined(labels, official, PORTS).set_index(["series", "date"])
    assert df.loc[("East Coast anchored", held), "waiting_container_mean"] == 6.0  # Savannah + Charleston
    assert df.loc[("Other ports awaiting berth", held), "waiting_container_mean"] == 5.0  # all but LA-LB, Savannah
    assert df.loc[("All U.S. ports awaiting berth", held), "waiting_container_mean"] == 10.0
    assert df.loc[("LA-LB awaiting berth", tuning), "segment"] == "LA-LB awaiting berth, queue held offshore"
    assert df.loc[("LA-LB awaiting berth", held), "segment"] == "LA-LB awaiting berth, held-out period"

    table = validate.summary(df.reset_index())
    east = table[(table["segment"] == "East Coast anchored, held-out period")].set_index("measure")
    assert east.loc["waiting_container_mean", "bias"] == -3.0
    assert east.loc["waiting_container_mean", "within_2"] == 0.0
    assert east.loc["waiting_cargo_mean", "bias"] == 3.0

    port_rows = validate.joined(df.reset_index())
    assert set(port_rows["port"]) == {"Los Angeles-Long Beach"}
    assert set(port_rows["segment"]) == {"Los Angeles-Long Beach, queue held offshore",
                                         "Los Angeles-Long Beach, held-out period"}
    assert "bts_awaiting_berth" in port_rows


def test_an_unbuilt_container_count_is_left_out_of_the_agreement():
    labels = labels_on(date(2024, 3, 5), {"Savannah": 2.0}).assign(waiting_container_mean=float("nan"))
    official = pd.DataFrame([{"date": date(2024, 3, 5), "series": "Savannah awaiting berth", "official": 2.0}])
    table = validate.summary(validate.series_joined(labels, official, PORTS))
    assert "waiting_container_mean" not in set(table["measure"])


def test_coast_sums_count_us_ports_only():
    ports = pd.concat([PORTS, pd.DataFrame({"name": ["Sydney"], "region": ["East Coast"], "in_us_waters": [False]})],
                      ignore_index=True)
    day = date(2024, 1, 2)
    labels = labels_on(day, {"Savannah": 4.0, "Charleston": 2.0, "Sydney": 5.0})
    official = pd.DataFrame([{"date": day, "series": "East Coast anchored", "official": 6.0}])
    joined = validate.series_joined(labels, official, ports)
    assert joined["waiting_container_mean"].tolist() == [6.0]  # Savannah and Charleston, not Sydney (Nova Scotia)
    assert "Sydney" not in validate.members(ports)["All U.S. ports awaiting berth"]
