"""Shared fixtures: a small synthetic serving snapshot, so API, service and advisor tests need no data."""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta

import numpy as np
import pandas as pd
import pytest

AS_OF = date(2025, 6, 30)

PORTS = [
    # name, display, slug, locode, lat, lon, region, monitored, waiting_now, at_berth_now
    ("Savannah", "Savannah", "savannah", "USSAV", 32.10, -81.10, "East Coast", True, 12.4, 9.0),
    ("Charleston", "Charleston", "charleston", "USCHS", 32.90, -79.92, "East Coast", True, 3.0, 11.5),
    ("Portland, OR", "Portland, OR", "portland-or", None, 45.60, -122.74, "West Coast", True, 1.2, 4.0),
    ("Portland, ME", "Portland, ME", "portland-me", "USPWM", 43.64, -70.27, "East Coast", False, 0.0, 0.4),
]


def port_rows() -> list[dict]:
    rows = []
    for i, (name, display, slug, locode, lat, lon, region, monitored, waiting, berth) in enumerate(PORTS):
        rows.append({
            "port_id": f"port{i}", "name": name, "display_name": display, "slug": slug, "locode": locode,
            "lat": lat, "lon": lon, "region": region, "quirk": None, "in_us_waters": True,
            "calls_total": 100, "calls_container": 50, "calls_cargo": 80, "calls_tanker": 20,
            "monitored": monitored, "normal_waiting_p50": 8.0, "normal_waiting_p75": 10.0,
            "normal_waiting_p90": 15.0, "normal_waiting_mean": 8.5, "normal_at_berth_mean": 9.0,
            "days_in_window": 365, "mean_ships_present": 17.5, "waiting_now": waiting, "at_berth_now": berth,
            "waiting_7d": waiting - 1.0, "waiting_prior_7d": waiting - 3.0, "change_7d": 2.0,
            "status": "elevated" if name == "Savannah" else "normal",
        })
    return rows


def write_snapshot(root) -> None:
    serving = root / "serving"
    snap_dir = serving / "snapshots" / f"{AS_OF}_test"
    snap_dir.mkdir(parents=True)
    days = [AS_OF - timedelta(days=n) for n in range(29, -1, -1)]
    rng = np.random.default_rng(0)
    queue = pd.DataFrame([
        {"date": d, "port": p[0], "waiting_mean": float(rng.uniform(0, 15)), "waiting_max": 16.0,
         "waiting_cargo_mean": 5.0, "waiting_large_cargo_mean": 3.0, "waiting_tanker_mean": 1.0,
         "at_berth_mean": 9.0, "queue_share": 0.5, "hours_observed": 24, "berth_arrivals": 4.0,
         "wait_hours_mean": 20.0}
        for d in days for p in PORTS
    ])
    queue.loc[(queue["port"] == "Savannah") & (queue["date"] == AS_OF), "waiting_mean"] = 12.4
    forecasts = pd.DataFrame([
        {"port": "Savannah", "origin": AS_OF, "horizon": h, "date": AS_OF + timedelta(days=h),
         "p10": 8.0 + h * 0.1, "p50": 12.0 + h * 0.2, "p90": 17.0 + h * 0.3, "model": "gbm_quantile_v1"}
        for h in range(1, 15)
    ])
    wait_grid = pd.DataFrame([
        {"port": "Savannah", "vessel_class": "cargo", "length_m": length, "p_wait": 0.62,
         "wait_hours_p50": 18.0, "wait_hours_p90": 71.0, "wait_hours_if_wait_p50": 30.0,
         "n_history": 412, "basis": "model"}
        for length in (150.0, 250.0, 350.0)
    ])
    anomalies = pd.DataFrame([
        {"port": "Savannah", "date": AS_OF - timedelta(days=3), "kind": "queue_surge", "score": 4.2,
         "observed": 14.0, "expected": 6.0, "explanation": "ships waiting 4.2 robust deviations above normal",
         "event": None}
    ])
    vessels = pd.DataFrame([
        {"mmsi": 366000001, "vessel_name": "TEST ONE", "imo": 9000001, "vessel_class": "cargo",
         "length_m": 300, "state": "waiting", "port": "Savannah", "lat": 31.9, "lon": -80.8, "sog": 0.1,
         "anchorage_id": 3, "hour": datetime(2025, 6, 30, 23), "waited_hours": 30.0, "p_berth_24h": 0.4,
         "hours_to_even": 36.0},
    ])
    validation = pd.DataFrame([
        {"date": AS_OF - timedelta(days=7), "port": "Savannah", "segment": "Savannah",
         "bts_awaiting_berth": 10.0, "waiting_cargo_mean": 11.0, "waiting_large_cargo_mean": 9.5},
    ])
    tables = {"ports": pd.DataFrame(port_rows()), "queue": queue, "forecasts": forecasts, "wait_grid": wait_grid,
              "anomalies": anomalies, "vessels": vessels, "validation": validation}
    for name, frame in tables.items():
        frame.to_parquet(snap_dir / f"{name}.parquet", index=False)
    (snap_dir / "models.json").write_text(json.dumps({
        "queue_forecast": {"version": "test", "summary": "beats persistence at 3-14 days",
                           "serving_accuracy": {"7": {"mae": 1.9, "baseline_mae": 2.4}}},
    }))
    (snap_dir / "manifest.json").write_text(json.dumps({
        "as_of": AS_OF.isoformat(), "built_at": "2025-07-01T00:00:00+00:00", "first_day": days[0].isoformat(),
        "days_built": 30, "ports_monitored": 3, "tables": {}, "models": {}, "sources": {}, "live_feed": False,
    }))
    (serving / "current.json").write_text(json.dumps({"path": f"snapshots/{AS_OF}_test"}))


@pytest.fixture
def snapshot_env(tmp_path, monkeypatch):
    """Point the serving layer at a synthetic snapshot."""
    from dockwise.serving import service, snapshot

    write_snapshot(tmp_path)
    monkeypatch.setattr(snapshot, "SERVING_DIR", tmp_path / "serving")
    monkeypatch.setattr(snapshot, "CURRENT_FILE", tmp_path / "serving" / "current.json")
    snapshot._load.cache_clear()
    service._resolver_for.cache_clear()
    yield tmp_path
    snapshot._load.cache_clear()
    service._resolver_for.cache_clear()


@pytest.fixture
def resolver():
    from dockwise.nlp.ports import PortResolver

    return PortResolver(port_rows())


@pytest.fixture(autouse=True)
def fresh_caches():
    """Process-wide caches (resolver, intent model, advisor) must not carry one test's data into the next."""
    from dockwise.advisor import agent
    from dockwise.nlp import intent, ports

    def clear():
        ports.default_resolver.cache_clear()
        intent.default_model.cache_clear()
        agent.default_advisor.cache_clear()

    clear()
    yield
    clear()
