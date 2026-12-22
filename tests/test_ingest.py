from datetime import date, datetime

import pandas as pd
import pytest
import shapely

from dockwise.ingest import arcgis, geofences, noaa_ais, portwatch

MIAMI = pd.DataFrame({"lat": [25.77], "lon": [-80.17]})


def test_arcgis_pages_by_object_id_until_empty(monkeypatch):
    rows = [{"ObjectId": i, "v": i * 10} for i in range(1, 6)]
    seen = []

    def fake_get_json(client, url, params):
        seen.append(params["where"])
        last = int(params["where"].rsplit(">", 1)[1])
        page = [r for r in rows if r["ObjectId"] > last][: params["resultRecordCount"]]
        return {"features": [{"attributes": r} for r in page], "exceededTransferLimit": True}

    monkeypatch.setattr(arcgis, "get_json", fake_get_json)
    out = list(arcgis.iter_features("https://example.test/L/FeatureServer/0", "a=1", page_size=2, client=object()))
    assert [r["ObjectId"] for r in out] == [1, 2, 3, 4, 5]
    assert seen[0] == "(a=1) AND ObjectId > -1" and seen[1] == "(a=1) AND ObjectId > 2"


def _vintage(directory, stamp, calls):
    pd.DataFrame(
        {
            "portid": ["port1", "port1"],
            "date": pd.to_datetime(["2026-01-01", "2026-01-02"]),
            "portcalls": calls,
            "pulled_at": pd.Timestamp(stamp),
        }
    ).to_parquet(directory / f"vintage={pd.Timestamp(stamp):%Y%m%dT%H%M%SZ}.parquet", index=False)


def test_latest_vintage_wins_and_as_of_replays_the_past(tmp_path):
    _vintage(tmp_path, "2026-01-03 06:00", [5, 2])
    _vintage(tmp_path, "2026-01-10 06:00", [5, 4])  # the source revised 2 January upward

    now = portwatch._current(tmp_path, "portid", None)
    then = portwatch._current(tmp_path, "portid", datetime(2026, 1, 5))
    assert now["portcalls"].tolist() == [5, 4]
    assert then["portcalls"].tolist() == [5, 2]
    assert len(now) == 2  # one row per (port, date), not one per vintage


def test_missing_vintages_fail_loudly(tmp_path):
    with pytest.raises(FileNotFoundError):
        portwatch._current(tmp_path, "portid", None)


def test_noaa_day_url_is_zero_padded():
    assert noaa_ais.day_url(date(2021, 3, 7)).endswith("/csv2021/ais-2021-03-07.csv.zst")


def test_neighbours_are_the_listed_countries_and_any_with_a_port_near_a_us_port():
    foreign = pd.DataFrame({"ISO3": ["HTI", "BRA", "PRI"],  # 80 nm off Miami, far away, a US territory
                            "lat": [26.5, -23.0, 25.5], "lon": [-79.0, -43.2, -80.0]})
    assert portwatch.neighbour_countries(foreign, MIAMI) == sorted({*portwatch.NEIGHBOUR_ISO3, "HTI"})


def test_country_outlines_kept_are_the_us_its_neighbours_and_any_near_a_us_port():
    countries = pd.DataFrame({
        "iso3": ["USA", "CAN", "HTI", "FRA"],
        "us": [True, False, False, False],
        "geometry": [shapely.box(-82.0, 25.0, -80.0, 27.0), shapely.box(-80.0, 43.0, -60.0, 60.0),
                     shapely.box(-79.5, 26.0, -78.5, 27.0), shapely.box(-5.0, 42.0, 8.0, 51.0)],
    })
    assert geofences.select_countries(countries, MIAMI)["iso3"].tolist() == ["USA", "CAN", "HTI"]


def test_border_files_not_yet_pulled_read_as_empty(tmp_path, monkeypatch):
    monkeypatch.setattr(geofences, "COUNTRIES_FILE", tmp_path / "countries.parquet")
    monkeypatch.setattr(portwatch, "NEIGHBOUR_PORTS_FILE", tmp_path / "neighbours.parquet")
    assert geofences.load_countries().empty and portwatch.load_neighbour_ports().empty
    outline = shapely.box(-80.0, 43.0, -60.0, 60.0)
    pd.DataFrame({"iso3": ["CAN"], "name": ["Canada"], "sovereign": ["CAN"], "us": [False],
                  "geom_wkb": [shapely.to_wkb(outline)]}).to_parquet(geofences.COUNTRIES_FILE, index=False)
    assert geofences.load_countries()["geometry"].iloc[0].equals(outline)
