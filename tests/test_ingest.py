from datetime import date, datetime

import duckdb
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


DAY = date(2026, 6, 3)


def _raw_day(tmp_path, monkeypatch, transceiver="A", ships=5):
    """A small NOAA day file, one position per ship, in place of the download."""
    monkeypatch.setattr(noaa_ais, "RAW_DIR", tmp_path / "raw")
    monkeypatch.setattr(noaa_ais, "POSITIONS_DIR", tmp_path / "positions")
    raw = noaa_ais.raw_path(DAY)
    raw.parent.mkdir(parents=True)
    duckdb.sql(
        f"""
        COPY (
            SELECT 366000000 + i AS mmsi, TIMESTAMP '2026-06-03 12:00:00' AS base_date_time,
                   -90.0 AS longitude, 30.0 AS latitude, 0.1 AS sog, 0.0 AS cog, 1 AS status,
                   70 AS vessel_type, 200 AS length, 10.0 AS draft, 'TEST' AS vessel_name,
                   'IMO9000001' AS imo, '{transceiver}' AS transceiver
            FROM range({ships}) t(i)
        ) TO '{raw}' (FORMAT csv, HEADER true, COMPRESSION zstd)
        """
    )
    return raw


def _empty_positions():
    """What an earlier version left behind for a day without ships."""
    path = noaa_ais.positions_path(DAY)
    path.parent.mkdir(parents=True)
    duckdb.sql(f"COPY (SELECT 1::BIGINT AS mmsi WHERE false) TO '{path}' (FORMAT parquet)")
    return path


def test_a_day_without_ships_fails_and_keeps_the_raw_file(tmp_path, monkeypatch):
    raw = _raw_day(tmp_path, monkeypatch, transceiver="Class A")
    [result] = noaa_ais.ingest_days([DAY])
    assert result.path is None
    assert "2026-06-03" in result.error and "0 ships" in result.error and str(raw) in result.error
    assert raw.exists()
    assert list(noaa_ais.POSITIONS_DIR.iterdir()) == []


def test_a_day_with_too_few_ships_fails(tmp_path, monkeypatch):
    raw = _raw_day(tmp_path, monkeypatch, ships=4)
    monkeypatch.setattr(noaa_ais, "MIN_SHIPS", 5)
    with pytest.raises(ValueError, match="only 4 ships"):
        noaa_ais.filter_day(DAY)
    assert raw.exists() and not noaa_ais.positions_path(DAY).exists()


def test_a_normal_day_is_reduced_once(tmp_path, monkeypatch):
    raw = _raw_day(tmp_path, monkeypatch, ships=5)
    monkeypatch.setattr(noaa_ais, "MIN_SHIPS", 5)
    out = noaa_ais.filter_day(DAY)
    assert pd.read_parquet(out)["mmsi"].nunique() == 5
    assert not raw.exists()
    assert noaa_ais.filter_day(DAY) == out  # done: the raw file is gone, so a second read would download


def test_an_empty_file_from_an_earlier_run_is_not_done(tmp_path, monkeypatch):
    _raw_day(tmp_path, monkeypatch, ships=5)
    monkeypatch.setattr(noaa_ais, "MIN_SHIPS", 5)
    empty = _empty_positions()
    assert noaa_ais.filter_day(DAY) == empty
    assert len(pd.read_parquet(empty)) == 5


def test_an_empty_file_does_not_survive_another_failed_run(tmp_path, monkeypatch):
    _raw_day(tmp_path, monkeypatch, transceiver="Class A")
    empty = _empty_positions()
    [result] = noaa_ais.ingest_days([DAY])
    assert result.error and not empty.exists()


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


def test_empty_disruption_pull_preserves_existing_file(tmp_path, monkeypatch):
    path = tmp_path / "disruptions.parquet"
    pd.DataFrame({"event": ["old"]}).to_parquet(path, index=False)
    before = path.read_bytes()
    monkeypatch.setattr(portwatch, "DISRUPTIONS_FILE", path)
    monkeypatch.setattr(portwatch, "_fetch", lambda *args: [])
    with pytest.raises(RuntimeError, match="no disruption"):
        portwatch.pull_disruptions()
    assert path.read_bytes() == before
    assert list(tmp_path.iterdir()) == [path]


@pytest.fixture(params=["disruptions", "ports", "neighbours", "vintage"])
def portwatch_write(request, tmp_path, monkeypatch):
    from dockwise.ports import registry

    old = pd.DataFrame({"event": ["old"]})
    if request.param == "disruptions":
        path = tmp_path / "disruptions.parquet"
        rows = [{"ObjectId": 7, "event": "new"}]
        write = portwatch.pull_disruptions
        monkeypatch.setattr(portwatch, "DISRUPTIONS_FILE", path)
        expected = pd.DataFrame(rows)
    elif request.param == "ports":
        path = tmp_path / "ports.parquet"
        rows = [{"ObjectId": 8, "portid": "new"}]
        write = portwatch.pull_ports_database
        monkeypatch.setattr(portwatch, "PORTS_DB_FILE", path)
        expected = pd.DataFrame({"portid": ["new"]})
    elif request.param == "neighbours":
        path = tmp_path / "neighbours.parquet"
        rows = [{"ObjectId": 9, "portid": "new", "ISO3": "CAN", "lat": 26.5, "lon": -79.0}]
        write = portwatch.pull_neighbour_ports
        monkeypatch.setattr(portwatch, "NEIGHBOUR_PORTS_FILE", path)
        monkeypatch.setattr(registry, "load", lambda: MIAMI.assign(in_us_waters=True))
        expected = pd.DataFrame(rows).drop(columns=["ObjectId"])
    else:
        from datetime import UTC

        stamp = datetime(2026, 1, 1, tzinfo=UTC)

        class FrozenDatetime(datetime):
            @classmethod
            def now(cls, tz=None):
                return stamp

        monkeypatch.setattr(portwatch, "datetime", FrozenDatetime)
        path = tmp_path / "vintage=20260101T000000Z.parquet"
        rows = [{"ObjectId": 10, "portid": "new", "date": "2026-01-01"}]
        def write():
            return portwatch._write_vintage(pd.DataFrame(rows), tmp_path)
        expected = pd.DataFrame({"portid": ["new"], "date": pd.to_datetime(["2026-01-01"]),
                                 "pulled_at": pd.Timestamp("2026-01-01")})
    old.to_parquet(path, index=False)
    monkeypatch.setattr(portwatch, "_fetch", lambda *args: rows)
    return path, write, expected


def test_portwatch_interrupted_write_preserves_existing_file(portwatch_write, monkeypatch):
    path, write, _ = portwatch_write
    before = path.read_bytes()

    def fail_after_partial_write(self, output, **kwargs):
        from pathlib import Path

        Path(output).write_bytes(b"partial")
        raise OSError("simulated interrupted write")

    monkeypatch.setattr(pd.DataFrame, "to_parquet", fail_after_partial_write)
    with pytest.raises(OSError, match="simulated interrupted write"):
        write()
    assert path.read_bytes() == before
    assert list(path.parent.iterdir()) == [path]


def test_portwatch_successful_write_replaces_existing_file(portwatch_write):
    path, write, expected = portwatch_write
    assert write() == path
    pd.testing.assert_frame_equal(pd.read_parquet(path), expected)
    assert list(path.parent.iterdir()) == [path]
