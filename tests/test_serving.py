import json
import re
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from conftest import AS_OF, port_rows
from dockwise.serving import service, snapshot
from dockwise.serving.snapshot import status_of


def test_status_levels_need_a_real_queue():
    assert status_of(0.4, p75=0.1, p90=0.3) == "normal"  # above the percentiles but under one ship
    assert status_of(1.5, p75=1.0, p90=3.0) == "elevated"
    assert status_of(3.5, p75=1.0, p90=3.0) == "high"
    assert status_of(9.0, p75=10.0, p90=15.0) == "normal"


def test_port_status_precomputes_comparisons(snapshot_env):
    out = service.port_status("savannah")
    assert out["port"] == "Savannah" and out["waiting"] == 12.4 and out["status"] == "elevated"
    assert out["vs_normal_pct"] == 46.0  # (12.4 - 8.5) / 8.5
    assert out["freshness"]["data_through"] == "2025-06-30" and out["freshness"]["live"] is False
    assert out["recent_anomalies"][0]["kind"] == "queue_surge"


def test_lookup_by_alias_and_ambiguity(snapshot_env):
    assert service.port_status("USSAV")["port"] == "Savannah"
    with pytest.raises(service.PortNotFound) as err:
        service.port_status("portland")
    assert set(err.value.candidates) == {"Portland, OR", "Portland, ME"}


def test_forecast_summary_and_wait_lookup(snapshot_env):
    fc = service.forecast("savannah")
    assert fc["available"] and len(fc["horizons"]) == 14
    assert fc["summary"]["horizon_days"] == 7 and fc["summary"]["direction"] == "rising"
    assert fc["model"] == "gbm_quantile_v1" and fc["horizons"][0]["model"] == "gbm_quantile_v1"
    assert service.forecast("charleston")["available"] is False
    wait = service.wait_estimate("savannah", length_m=330)
    assert wait["length_m"] == 350.0 and wait["probability_of_waiting"] == 0.62
    assert wait["length_assumed"] is False
    assert service.wait_estimate("charleston")["available"] is False


def test_a_wait_with_no_length_is_for_a_typical_ship_and_says_so(snapshot_env):
    from dockwise.advisor import offline

    grid = [float(x) for x in service._current().wait_grid["length_m"].unique()]
    wait = service.wait_estimate("savannah")
    assert wait["length_assumed"] is True
    assert abs(wait["length_m"] - service.TYPICAL_LENGTH_M) == min(abs(x - service.TYPICAL_LENGTH_M) for x in grid)
    assert "a typical size, as none was given" in offline.wait_time("savannah").text
    assert "typical size" not in offline.wait_time("savannah", length_m=330).text


def test_a_monitored_port_the_models_left_out_is_not_said_to_have_too_few_calls(snapshot_env):
    s = service._current()
    port = next(p for p in s.ports.loc[s.ports["monitored"], "name"] if p not in set(s.wait_grid["port"]))
    assert service.wait_estimate(port)["reason"] == service.NOT_MODELLED
    assert service.forecast(port)["reason"] == service.NOT_MODELLED
    assert service.wait_estimate("savannah", "tanker")["reason"].startswith("too few tanker calls")
    assert not any(c.isdigit() for c in service.NOT_MODELLED)


def test_forecast_label_names_the_method_of_each_run_of_horizons():
    f = pd.DataFrame({"horizon": range(1, 15),
                      "model": ["baseline:persistence"] + ["baseline:ar1"] * 12 + ["gbm_quantile_v1"]})
    assert service._model_spans(f) == ("baseline:persistence (day 1); baseline:ar1 (days 2-13); "
                                       "gbm_quantile_v1 (day 14)")
    assert service._model_spans(f.assign(model="baseline:ar1")) == "baseline:ar1"


def test_compare_and_rank(snapshot_env):
    out = service.compare(["savannah", "charleston", "atlantis"])
    assert [p["port"] for p in out["ports"]] == ["Savannah", "Charleston"]
    assert out["least_waiting"] == "Charleston" and out["not_found"][0]["query"] == "atlantis"
    ranked = service.rank(region="East Coast")["ports"]
    assert [p["port"] for p in ranked] == ["Savannah", "Charleston"]  # Portland, ME is not monitored


def test_api_endpoints(snapshot_env):
    from dockwise.api.app import create_app

    client = TestClient(create_app())
    assert client.get("/api/v3/health").json()["status"] == "ok"
    assert client.get("/api/v3/ports").json()["count"] == 3
    assert client.get("/api/v3/ports/savannah/queue?days=7").json()["stats"]["days"] == 7
    missing = client.get("/api/v3/ports/portland")
    assert missing.status_code == 404 and len(missing.json()["candidates"]) == 2
    assert client.get("/api/v3/compare?ports=savannah").status_code == 422
    chat = client.post("/api/v3/advisor/chat", json={"message": "hello", "session_id": "s1"})
    assert chat.status_code == 200 and chat.json()["intent"] == "smalltalk"


def test_api_without_snapshot(tmp_path, monkeypatch):
    from dockwise.api.app import create_app
    from dockwise.serving import snapshot

    monkeypatch.setattr(snapshot, "CURRENT_FILE", tmp_path / "missing.json")
    client = TestClient(create_app())
    assert client.get("/api/v3/health").json() == {"status": "no_snapshot"}
    assert client.get("/api/v3/ports").status_code == 503


def test_cards_are_strict_json_so_the_models_endpoint_cannot_fail(tmp_path, monkeypatch):
    from dockwise.models import common
    from dockwise.serving import snapshot

    monkeypatch.setattr(common, "MODELS_DIR", tmp_path)
    monkeypatch.setattr(snapshot, "MODELS_DIR", tmp_path)

    def strict(text):
        return json.loads(text, parse_constant=lambda c: pytest.fail(f"card contains {c}"))

    path = common.write_card("fresh", {"a": float("nan"), "b": [np.float64("inf"), 1.5],
                                       "c": {"d": np.float32("nan"), "e": 2}})
    card = strict(path.read_text())
    assert card["a"] is None and card["b"] == [None, 1.5] and card["c"] == {"d": None, "e": 2}

    (tmp_path / "old").mkdir()
    (tmp_path / "old" / "card.json").write_text('{"version": "v0", "skill": NaN, "half_life": Infinity}')
    cards = snapshot._model_cards()
    assert cards["old"] == {"version": "v0", "skill": None, "half_life": None}
    strict(json.dumps(cards, allow_nan=False))


# ── helpers for the review fixes ──────────────────────────────────────────────


def snap_dir(root):
    return root / "serving" / "snapshots" / f"{AS_OF}_test"


def rewrite(root, name: str, frame: pd.DataFrame) -> None:
    """Replace one table of the synthetic snapshot and drop the cached copy."""
    frame.to_parquet(snap_dir(root) / f"{name}.parquet", index=False)
    snapshot._load.cache_clear()
    service._resolver_for.cache_clear()


def registry_frame() -> pd.DataFrame:
    keep = ("port_id", "name", "display_name", "slug", "locode", "lat", "lon", "region", "quirk", "in_us_waters")
    return pd.DataFrame([{k: r[k] for k in keep} for r in port_rows()])


# ── publishing --as-of an earlier day (S2) ────────────────────────────────────


def test_publish_as_of_an_earlier_day_leaves_out_everything_after_it(tmp_path, monkeypatch):
    from dockwise.labels import port_day, states, validate
    from dockwise.models import anomaly

    day = [date(2025, 6, 1) + timedelta(days=n) for n in range(21)]
    as_of = day[10]
    serving, models = tmp_path / "serving", tmp_path / "models"
    for name, value in (("SERVING_DIR", serving), ("SNAPSHOTS_DIR", serving / "snapshots"),
                        ("CURRENT_FILE", serving / "current.json"), ("MODELS_DIR", models)):
        monkeypatch.setattr(snapshot, name, value)
    queue = pd.DataFrame([{"date": d, "port": p, "waiting_mean": 12.0 if p == "Savannah" else 3.0, "waiting_max": 14.0,
                           "waiting_cargo_mean": 5.0, "waiting_tanker_mean": 1.0, "at_berth_mean": 9.0}
                          for d in day for p in ("Savannah", "Charleston")])
    monkeypatch.setattr(port_day, "load", lambda: queue.copy())
    monkeypatch.setattr(snapshot.registry, "load", registry_frame)

    def no_positions(days):
        raise FileNotFoundError(days)

    monkeypatch.setattr(states, "load", no_positions)
    monkeypatch.setattr(validate, "joined", lambda: pd.DataFrame({"date": [day[5], day[15]], "port": "Savannah",
                                                                  "bts_awaiting_berth": [9.0, 30.0]}))
    early = anomaly.Event("Early closure", day[0], day[1], ("Savannah",), "curated")
    later = anomaly.Event("Later storm", day[13], day[14], ("Savannah",), "curated")
    monkeypatch.setattr(anomaly, "independent_events", lambda: [])
    monkeypatch.setattr(anomaly, "known_events", lambda: [early, later])
    for name, card in (("queue_forecast", {"version": "q1", "data": {"first_day": str(day[0]), "last_day": str(day[20])}}),
                       ("wait_time", {"version": "w1", "data": {"last_day": str(day[20])}}),
                       ("anomaly", {"version": "a1"})):
        (models / name).mkdir(parents=True)
        (models / name / "card.json").write_text(json.dumps(card))
    pd.DataFrame([{"port": "Savannah", "origin": day[20], "horizon": h, "date": day[20] + timedelta(days=h),
                   "p10": 1.0, "p50": 2.0, "p90": 3.0, "model": "baseline:ar1"} for h in (1, 2)]
                 ).to_parquet(models / "queue_forecast" / "forecast_latest.parquet")
    pd.DataFrame([{"port": "Savannah", "vessel_class": "cargo", "length_m": 250.0, "p_wait": 0.5, "wait_hours_p50": 10.0,
                   "wait_hours_p90": 40.0, "n_history": 50, "basis": "model"}]
                 ).to_parquet(models / "wait_time" / "grid_latest.parquet")
    run = {"kind": "p95_rule", "score": 3.0, "expected": 6.0, "explanation": "ships waiting reached 20.0", "event": None}
    pd.DataFrame([
        {**run, "port": "Savannah", "date": day[1], "end_date": day[2], "days": 2, "peak_date": day[2], "observed": 15.0,
         "event": "Early closure"},
        {**run, "port": "Savannah", "date": day[9], "end_date": day[14], "days": 6, "peak_date": day[12], "observed": 20.0,
         "event": "Later storm"},
        {**run, "port": "Charleston", "date": day[15], "end_date": day[16], "days": 2, "peak_date": day[15],
         "observed": 9.0},
    ]).to_parquet(models / "anomaly" / "anomalies.parquet")

    target = snapshot.publish(as_of=as_of)
    snapshot._load.cache_clear()
    service._resolver_for.cache_clear()
    snap = snapshot.load()
    assert snap.path == target and snap.as_of == as_of and max(snap.queue["date"]) == as_of
    assert snap.forecasts.empty and snap.wait_grid.empty and list(snap.validation["date"]) == [day[5]]
    flagged = snap.anomalies.sort_values("date").reset_index(drop=True)
    assert list(flagged["port"]) == ["Savannah", "Savannah"]  # the period that began later is gone
    assert flagged.loc[0, "event"] == "Early closure" and flagged.loc[0, "observed"] == 15.0
    cut = flagged.loc[1]
    assert cut["end_date"] == as_of and cut["days"] == 2 and pd.isna(cut["peak_date"]) and pd.isna(cut["observed"])
    assert pd.isna(cut["event"])  # the storm began after the data date
    assert cut["explanation"] == f"flagged from {day[9]} and still flagged on {as_of}, the data date"
    manifest = snap.manifest
    assert manifest["models"] == {"anomaly": "a1", "queue_forecast": "q1", "wait_time": "w1"}
    assert manifest["trained_through"] == {"anomaly": str(day[20]), "queue_forecast": str(day[20]),
                                           "wait_time": str(day[20])}
    assert str(day[20]) in manifest["tables"]["forecasts"]["reason"]
    assert manifest["tables"]["vessels"] == {"rows": 0, "available": False,
                                             "reason": f"no hourly ship positions were built for {as_of}"}
    fc = service.forecast("savannah")
    assert fc["available"] is False and "not the data date" in fc["reason"]
    wait = service.wait_estimate("savannah")
    assert wait["available"] is False and str(day[20]) in wait["reason"]
    assert [a["date"] for a in service.anomalies()["items"]] == [str(day[9]), str(day[1])]
    snapshot._load.cache_clear()
    service._resolver_for.cache_clear()


def test_a_forecast_issued_on_another_day_is_not_served(snapshot_env):
    f = pd.read_parquet(snap_dir(snapshot_env) / "forecasts.parquet")
    rewrite(snapshot_env, "forecasts", f.assign(origin=AS_OF - timedelta(days=1)))
    fc = service.forecast("savannah")
    assert fc["available"] is False and fc["horizons"] == [] and "data date" in fc["reason"]


# ── pruning old snapshots (S6) ────────────────────────────────────────────────


def test_prune_keeps_the_newest_builds_and_always_the_current_one(tmp_path, monkeypatch):
    serving = tmp_path / "serving"
    monkeypatch.setattr(snapshot, "SERVING_DIR", serving)
    monkeypatch.setattr(snapshot, "SNAPSHOTS_DIR", serving / "snapshots")
    monkeypatch.setattr(snapshot, "CURRENT_FILE", serving / "current.json")

    def build(name: str, built: str) -> str:
        folder = serving / "snapshots" / name
        folder.mkdir(parents=True)
        (folder / "manifest.json").write_text(json.dumps({"built_at": built}))
        return name

    latest = [build(f"2025-06-30_2025070{i}T000000", f"2025-07-0{i + 1}T00:00:00+00:00") for i in range(6)]
    earlier = build("2024-01-31_20250710T000000", "2025-07-10T00:00:00+00:00")  # published --as-of, built last
    (serving / "current.json").write_text(json.dumps({"path": f"snapshots/{earlier}"}))
    snapshot._prune()
    kept = sorted(p.name for p in (serving / "snapshots").iterdir())
    assert kept == sorted([earlier, *latest[-4:]])

    (serving / "current.json").write_text(json.dumps({"path": f"snapshots/{latest[2]}"}))  # an old build is current
    build("2025-06-30_20250720T000000", "2025-07-20T00:00:00+00:00")
    snapshot._prune()
    assert latest[2] in {p.name for p in (serving / "snapshots").iterdir()}
    assert len(list((serving / "snapshots").iterdir())) == snapshot.KEEP_SNAPSHOTS + 1


# ── ports that are not monitored (S7) ─────────────────────────────────────────


def test_unmonitored_ports_have_no_status_and_no_waiting_time(snapshot_env):
    grid = pd.read_parquet(snap_dir(snapshot_env) / "wait_grid.parquet")
    rewrite(snapshot_env, "wait_grid", pd.concat([grid, grid.assign(port="Portland, ME")]))  # a grid row exists
    out = service.port_status("portland-me")  # the fixture snapshot still says "normal", as old ones did
    assert out["monitored"] is False and out["status"] is None
    assert "not monitored" in out["note"] and "no status, forecast or waiting-time estimate" in out["note"]
    listed = {p["port"]: p["status"] for p in service.list_ports(monitored_only=False)["ports"]}
    assert listed["Portland, ME"] is None and listed["Savannah"] == "elevated"
    wait = service.wait_estimate("portland-me")
    assert wait["available"] is False and wait["reason"].startswith("this port is not monitored")
    assert "probability_of_waiting" not in wait
    assert service.forecast("portland-me")["reason"].startswith("this port is not monitored")


def test_the_ports_table_gives_a_status_to_monitored_ports_only(monkeypatch):
    monkeypatch.setattr(snapshot.registry, "load", registry_frame)
    days = [AS_OF - timedelta(days=n) for n in range(30)]
    queue = pd.DataFrame([{"date": d, "port": p, "waiting_mean": w, "at_berth_mean": w}
                          for d in days for p, w in (("Savannah", 12.0), ("Portland, ME", 0.1))])
    ports = snapshot._ports_table(queue, AS_OF).set_index("name")
    assert ports.loc["Savannah", "monitored"] and ports.loc["Savannah", "status"] in snapshot.STATUS_LEVELS
    assert not ports.loc["Portland, ME", "monitored"] and pd.isna(ports.loc["Portland, ME", "status"])


# ── bad input (S9) ────────────────────────────────────────────────────────────


def test_bad_dates_and_counts_are_rejected_with_422(snapshot_env):
    from dockwise.api.app import create_app

    client = TestClient(create_app())
    for url in ("/api/v3/ports/savannah/queue?end=0001-01-01", "/api/v3/ports/savannah/queue?start=9999-12-31",
                "/api/v3/ports/savannah/queue?start=2025-06-30&end=2025-06-01", "/api/v3/anomalies?since=0001-01-01",
                "/api/v3/anomalies?limit=0", "/api/v3/anomalies?limit=501",
                "/api/v3/anomalies?offset=-1", "/api/v3/anomalies?region=Gulf", "/api/v3/ports/savannah/wait-time?length_m=5"):
        response = client.get(url)
        assert response.status_code == 422, url
    with pytest.raises(service.InvalidInput):
        service.anomalies(limit=-1)
    with pytest.raises(service.InvalidInput):
        service.wait_estimate("savannah", length_m=float("nan"))


# ── days with a queue (S10) ───────────────────────────────────────────────────


def test_days_with_queue_counts_days_a_ship_waited_in_some_hour(snapshot_env):
    from dockwise.advisor import offline

    q = pd.read_parquet(snap_dir(snapshot_env) / "queue.parquet")
    sav = q["port"] == "Savannah"
    q.loc[sav, ["waiting_mean", "waiting_max"]] = [0.5, 2.0]  # under one ship on average, but ships waited
    quiet = sav & (pd.to_datetime(q["date"]).dt.date > AS_OF - timedelta(days=3))
    q.loc[quiet, ["waiting_mean", "waiting_max"]] = [0.0, 0.0]
    rewrite(snapshot_env, "queue", q)
    assert service.queue_history("savannah", days=30)["stats"]["days_with_queue"] == 27
    assert "27 days had at least one ship waiting at some hour" in offline.history("Savannah", 30).text


# ── what errors reveal (S11) ──────────────────────────────────────────────────


def test_no_snapshot_errors_name_no_file_path(tmp_path, monkeypatch):
    from dockwise.advisor import tools
    from dockwise.api.app import create_app

    serving = tmp_path / "serving"
    serving.mkdir()
    (serving / "current.json").write_text(json.dumps({"path": "snapshots/removed"}))
    monkeypatch.setattr(snapshot, "SERVING_DIR", serving)
    monkeypatch.setattr(snapshot, "CURRENT_FILE", serving / "current.json")
    snapshot._load.cache_clear()
    response = TestClient(create_app()).get("/api/v3/ports")
    assert response.status_code == 503 and str(tmp_path) not in response.text and "parquet" not in response.text
    assert "dockwise serve publish" in response.json()["detail"]
    out, ok = tools.execute("get_port_status", {"port": "savannah"})
    assert not ok and str(tmp_path) not in json.dumps(out)


# ── the day a waiting-time estimate is for (S12) ──────────────────────────────


def test_wait_estimate_is_for_a_ship_arriving_the_day_after_the_data_date(snapshot_env):
    from dockwise.advisor import agent, tools
    from dockwise.serving import glossary

    wait = service.wait_estimate("savannah")
    assert wait["as_of"] == "2025-06-30" and wait["arrival_date"] == "2025-07-01"
    method = next(e.text for e in glossary.ENTRIES if e.key == "wait_method")
    assert "arriving the day after the data date" in method and "arriving on the data date" not in method
    spec = next(s["description"] for s in tools.SPECS if s["name"] == "get_wait_estimate")
    assert "day after the data date" in spec and "day after the data date" in agent.SYSTEM_PROMPT


def test_every_glossary_source_names_a_file_and_heading_that_exist():
    from dockwise.serving import glossary

    root = Path(__file__).resolve().parents[1]
    for entry in glossary.ENTRIES:
        path, _, anchor = entry.source.partition("#")
        text = (root / path).read_text(encoding="utf-8")
        if anchor:
            headings = re.findall(r"^#+ (.+)$", text, flags=re.M)
            # GitHub's rule: lower case, punctuation dropped, spaces to hyphens.
            slugs = {re.sub(r"[^\w\- ]", "", h.lower()).replace(" ", "-") for h in headings}
            assert anchor in slugs, f"{entry.key}: {entry.source}"


# ── a missing ship list (S13) ─────────────────────────────────────────────────


def test_a_missing_ship_list_is_unavailable_not_zero_ships(snapshot_env):
    from dockwise.api.app import create_app

    assert service.vessels(port="savannah")["available"] is True
    manifest = json.loads((snap_dir(snapshot_env) / "manifest.json").read_text())
    manifest["tables"] = {"vessels": {"rows": 0, "available": False,
                                      "reason": "no hourly ship positions were built for 2025-06-30"}}
    (snap_dir(snapshot_env) / "manifest.json").write_text(json.dumps(manifest))
    rewrite(snapshot_env, "vessels", pd.DataFrame({"mmsi": pd.Series([], dtype="int64")}))
    out = TestClient(create_app()).get("/api/v3/ports/savannah/vessels").json()
    assert out["available"] is False and out["count"] == 0 and out["items"] == []
    assert out["reason"] == "no hourly ship positions were built for 2025-06-30" and out["port"] == "Savannah"


# ── flagged periods (frontend change 1) ───────────────────────────────────────


def test_anomalies_are_periods_with_their_end_peak_and_length(snapshot_env):
    base = {"kind": "queue_build", "score": 3.0, "observed": 15.0, "expected": 6.0, "explanation": "built up",
            "event": None}
    rewrite(snapshot_env, "anomalies", pd.DataFrame([
        {**base, "port": "Savannah", "date": AS_OF - timedelta(days=10), "end_date": AS_OF - timedelta(days=5),
         "days": 6, "peak_date": AS_OF - timedelta(days=7)},
        {**base, "port": "Savannah", "date": AS_OF - timedelta(days=2), "end_date": AS_OF - timedelta(days=2),
         "days": 1, "peak_date": AS_OF - timedelta(days=2)},
        {**base, "port": "Charleston", "date": AS_OF - timedelta(days=40), "end_date": AS_OF - timedelta(days=39),
         "days": 2, "peak_date": None},
        {**base, "port": "Charleston", "date": AS_OF + timedelta(days=2), "end_date": AS_OF + timedelta(days=3),
         "days": 2, "peak_date": AS_OF + timedelta(days=2)},  # after the data date: never shown
    ]))
    out = service.anomalies(since=AS_OF - timedelta(days=6))
    assert [(a["date"], a["end_date"], a["days"], a["peak_date"]) for a in out["items"]] == [
        ("2025-06-28", "2025-06-28", 1, "2025-06-28"), ("2025-06-20", "2025-06-25", 6, "2025-06-23")]
    everything = service.anomalies()["items"]
    assert len(everything) == 3 and everything[-1]["peak_date"] is None
    assert service.anomalies(port="charleston")["port"] == "Charleston"


def test_anomalies_can_be_paged_and_kept_to_one_region(snapshot_env):
    base = {"kind": "queue_build", "score": 3.0, "observed": 15.0, "expected": 6.0, "explanation": "built up",
            "event": None, "days": 1, "peak_date": None}
    # the same day and score everywhere, so only the tie-break keeps the pages apart
    ports = pd.read_parquet(snap_dir(snapshot_env) / "ports.parquet")
    day = AS_OF - timedelta(days=3)
    rewrite(snapshot_env, "anomalies", pd.DataFrame(
        [{**base, "port": name, "date": day, "end_date": day} for name in ports["name"]]))
    everything = service.anomalies()
    assert everything["total"] == everything["count"] == len(ports)
    pages = [service.anomalies(limit=2, offset=n) for n in range(0, len(ports), 2)]
    assert [a["key"] for p in pages for a in p["items"]] == [a["key"] for a in everything["items"]]
    assert {p["total"] for p in pages} == {len(ports)}
    beyond = service.anomalies(offset=len(ports))
    assert (beyond["count"], beyond["total"], beyond["items"]) == (0, len(ports), [])

    east = service.anomalies(region="east coast", limit=1)
    names = set(ports.loc[ports["region"] == "East Coast", "name"])
    assert (east["region"], east["count"], east["total"]) == ("East Coast", 1, len(names))
    assert {a["key"] for a in service.anomalies(region="East Coast")["items"]} == names
    with pytest.raises(service.InvalidInput, match="East Coast"):
        service.anomalies(region="Gulf")


# ── forecast accuracy (frontend change 5) ─────────────────────────────────────


def test_forecast_accuracy_is_the_served_size_group_passed_through(snapshot_env):
    group = "normal queue of 3 or more"
    accuracy = {group: {"7": {"median": "baseline:ar1", "interval": "model", "mae": 2.4, "mae_ar1": 2.4,
                              "skill_vs_ar1": 0.0, "coverage": 0.81, "n": 900, "scored_on": "2025-01-01 to 2025-06-30"}},
                "short queue": {"7": {"median": "model", "mae": 0.5}}}
    models = json.loads((snap_dir(snapshot_env) / "models.json").read_text())
    models["queue_forecast"]["serving_accuracy"] = accuracy
    (snap_dir(snapshot_env) / "models.json").write_text(json.dumps(models))
    f = pd.read_parquet(snap_dir(snapshot_env) / "forecasts.parquet")
    rewrite(snapshot_env, "forecasts", f.assign(size_group=group))
    fc = service.forecast("savannah")
    assert fc["accuracy"] == accuracy[group] and fc["size_group"] == group
    # a group the card has no accuracy for gets none, not the table of every group keyed like horizons
    rewrite(snapshot_env, "forecasts", f.assign(size_group="a group the card lacks"))
    assert "accuracy" not in service.forecast("savannah")


# ── ships idle for over 30 days, and ships the model cannot judge ─────────────


def test_a_ship_waiting_over_30_days_is_listed_as_idle(monkeypatch, tmp_path):
    from dockwise.labels import episodes

    hour = pd.Timestamp("2025-06-30 23:00")
    ep = pd.DataFrame({"mmsi": [1, 2], "start": [hour - pd.Timedelta(days=31), hour - pd.Timedelta(days=29)],
                       "end": [hour + pd.Timedelta(hours=1)] * 2, "idle": [True, False]})
    monkeypatch.setattr(episodes, "EPISODES_FILE", tmp_path / "episodes.parquet")
    ep.to_parquet(episodes.EPISODES_FILE, index=False)
    snap = pd.DataFrame({"mmsi": [1, 2, 3], "state": ["waiting", "waiting", "berth"], "hour": [hour] * 3})
    assert snapshot._mark_idle(snap)["state"].tolist() == ["idle", "waiting", "berth"]


def test_ships_the_model_cannot_judge_are_counted_apart(snapshot_env):
    from dockwise.advisor import offline

    ship = pd.read_parquet(snap_dir(snapshot_env) / "vessels.parquet").iloc[0].to_dict()
    ships = [{**ship, "no_estimate_reason": None},
             {**ship, "mmsi": 2, "waited_hours": 400.0, "p_berth_24h": np.nan, "no_estimate_reason": "waited 400 h"},
             {**ship, "mmsi": 3, "state": "idle", "waited_hours": np.nan, "p_berth_24h": np.nan}]
    rewrite(snapshot_env, "vessels", pd.DataFrame(ships))
    now = service.wait_estimate("savannah")["waiting_now"]
    assert (now["ships"], now["ships_without_estimate"], now["expected_to_berth"]) == (2, 1, 0.4)
    assert "leaves out 1 ship the model cannot judge" in offline.wait_time("Savannah").text
    items = {v["mmsi"]: v for v in service.vessels(port="savannah")["items"]}
    assert items[2]["no_estimate_reason"] == "waited 400 h" and items[3]["state"] == "idle"
    assert items[366000001]["no_estimate_reason"] is None
    # none it can judge: the ships are still mentioned
    rewrite(snapshot_env, "vessels", pd.DataFrame(ships[1:]))
    now = service.wait_estimate("savannah")["waiting_now"]
    assert (now["ships"], now["ships_without_estimate"], now["expected_to_berth"]) == (1, 1, None)
    text = offline.wait_time("Savannah").text
    assert "One cargo ship was waiting there" in text and "the model cannot judge it" in text


def test_a_flag_not_yet_raised_on_the_data_date_is_not_published():
    day = date(2025, 6, 30)
    runs = pd.DataFrame({"port": ["A", "B"], "date": [day, day], "end_date": [day + timedelta(days=1)] * 2,
                         "raised_date": [day + timedelta(days=1), day], "peak_date": [day, day], "days": [2, 2],
                         "kind": ["berth_activity_drop", "queue_surge"], "score": [1.0, 4.0], "observed": [1.0, 9.0],
                         "expected": [5.0, 3.0], "explanation": ["", ""], "event": [None, None]})
    assert snapshot._anomalies_as_of(runs, day, events=[])["port"].tolist() == ["B"]
