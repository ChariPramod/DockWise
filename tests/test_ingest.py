from datetime import date, datetime

import pandas as pd
import pytest

from dockwise.ingest import arcgis, noaa_ais, portwatch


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
