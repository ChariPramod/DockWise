"""Serving snapshots: everything the API and the advisor read, frozen at one data date.

`publish()` gathers the latest labels and model outputs into one directory,

    processed/serving/snapshots/<as_of>_<built>/
        manifest.json      data date, build time, sources, model versions, row counts
        ports.parquet      registry + monitored flag + normal levels + current status
        queue.parquet      port-day queue metrics (every built day up to as_of)
        forecasts.parquet  latest queue forecast per monitored port and horizon
        wait_grid.parquet  waiting-time estimates by port, vessel class and length
        anomalies.parquet  flagged port-days
        vessels.parquet    ships waiting or at berth in the last observed hour, with
                           the remaining-wait estimate for those waiting
        validation.parquet AIS-derived counts next to the official BTS series
        models.json        model cards (what was trained, how it scored, gate decision)

and then points `processed/serving/current.json` at it. Readers only ever see a
complete snapshot, every table in it shares one data date, and the directory can
be copied to object storage as-is when the service moves to the cloud.

A missing model output is not an error: its table is empty and the manifest
says so, so the API can be brought up before every model exists.
"""

from __future__ import annotations

import json
import logging
import shutil
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from dockwise import config
from dockwise.ports import registry

logger = logging.getLogger(__name__)

SERVING_DIR = config.PROCESSED / "serving"
SNAPSHOTS_DIR = SERVING_DIR / "snapshots"
CURRENT_FILE = SERVING_DIR / "current.json"
MODELS_DIR = config.PROCESSED / "models"
KEEP_SNAPSHOTS = 5

# A port is monitored when, over the trailing year, at least this many ships were
# at berth or waiting there on an average day. Below that a daily queue is mostly
# zeros and noise.
MONITOR_MIN_PRESENT = 1.0
NORMAL_WINDOW_DAYS = 365
RECENT_WINDOW_DAYS = 7  # "this week" vs "the week before" in status answers
STATUS_LEVELS = ("normal", "elevated", "high")
MIN_SHIPS_ELEVATED = 1.0  # a "high" day must also be a real queue, not 0.4 ships
MIN_SHIPS_HIGH = 2.0

TABLES = ("ports", "queue", "forecasts", "wait_grid", "anomalies", "vessels", "validation")


def status_of(value: float, p75: float, p90: float) -> str:
    """Model-independent status: today's waiting count against the port's own year."""
    if value >= max(p90, MIN_SHIPS_HIGH) and value > p75:
        return "high"
    if value >= max(p75, MIN_SHIPS_ELEVATED) and value > 0:
        return "elevated"
    return "normal"


def _normal_levels(queue: pd.DataFrame, as_of: date) -> pd.DataFrame:
    window = queue[(queue["date"] > as_of - timedelta(days=NORMAL_WINDOW_DAYS)) & (queue["date"] <= as_of)]
    grouped = window.groupby("port")
    levels = pd.DataFrame(
        {
            "normal_waiting_p50": grouped["waiting_mean"].quantile(0.50),
            "normal_waiting_p75": grouped["waiting_mean"].quantile(0.75),
            "normal_waiting_p90": grouped["waiting_mean"].quantile(0.90),
            "normal_waiting_mean": grouped["waiting_mean"].mean(),
            "normal_at_berth_mean": grouped["at_berth_mean"].mean(),
            "days_in_window": grouped["date"].nunique(),
        }
    )
    present = levels["normal_waiting_mean"] + levels["normal_at_berth_mean"]
    levels["mean_ships_present"] = present
    return levels.reset_index()


def _ports_table(queue: pd.DataFrame, as_of: date) -> pd.DataFrame:
    ports = registry.load().copy()
    levels = _normal_levels(queue, as_of).rename(columns={"port": "name"})
    ports = ports.merge(levels, on="name", how="left")
    ports["monitored"] = ports["in_us_waters"] & (ports["mean_ships_present"].fillna(0) >= MONITOR_MIN_PRESENT)

    latest = queue[queue["date"] == as_of].set_index("port")
    recent = timedelta(days=RECENT_WINDOW_DAYS)
    week = queue[(queue["date"] > as_of - recent) & (queue["date"] <= as_of)]
    prior = queue[(queue["date"] > as_of - 2 * recent) & (queue["date"] <= as_of - recent)]
    ports["waiting_now"] = ports["name"].map(latest["waiting_mean"]) if len(latest) else np.nan
    ports["at_berth_now"] = ports["name"].map(latest["at_berth_mean"]) if len(latest) else np.nan
    ports["waiting_7d"] = ports["name"].map(week.groupby("port")["waiting_mean"].mean())
    ports["waiting_prior_7d"] = ports["name"].map(prior.groupby("port")["waiting_mean"].mean())
    ports["change_7d"] = ports["waiting_7d"] - ports["waiting_prior_7d"]
    ports["status"] = [
        status_of(w, p75, p90) if pd.notna(w) and pd.notna(p75) else None
        for w, p75, p90 in zip(
            ports["waiting_now"], ports["normal_waiting_p75"], ports["normal_waiting_p90"], strict=True
        )
    ]
    return ports


def _read_optional(path: Path) -> pd.DataFrame:
    return pd.read_parquet(path) if path.exists() else pd.DataFrame()


def _model_cards() -> dict:
    """Every model card, with any NaN from cards written before they were made strict JSON removed."""
    from dockwise.models.common import finite

    cards = {}
    for card in sorted(MODELS_DIR.glob("*/card.json")):
        cards[card.parent.name] = finite(json.loads(card.read_text()))
    return cards


def _vessels(as_of: date) -> pd.DataFrame:
    from dockwise.labels import states

    try:
        vh = states.load([as_of])
    except FileNotFoundError:
        return pd.DataFrame()
    vh = vh[vh["state"].isin(["waiting", "berth"]) & vh["port"].notna()]
    if vh.empty:
        return vh
    last = vh["hour"].max()
    snap = vh[vh["hour"] == last]
    cols = ["mmsi", "vessel_name", "imo", "vessel_class", "length_m", "state", "port", "lat", "lon",
            "sog", "anchorage_id", "hour"]
    snap = snap[[c for c in cols if c in snap.columns]].reset_index(drop=True)
    return _with_remaining_wait(snap, as_of)


REMAINING_WAIT_COLUMNS = ("waited_hours", "p_berth_24h", "hours_to_even")


def _with_remaining_wait(snap: pd.DataFrame, as_of: date) -> pd.DataFrame:
    """Add how long each waiting ship has waited and its chance of a berth within a day,
    when the remaining-wait model describes this data date."""
    from dockwise.models import remaining_wait

    latest = remaining_wait.latest_for(as_of)
    if latest.empty:
        return snap
    est = latest[["mmsi", *REMAINING_WAIT_COLUMNS]].drop_duplicates("mmsi")
    out = snap.merge(est, on="mmsi", how="left")
    out.loc[out["state"] != "waiting", list(REMAINING_WAIT_COLUMNS)] = np.nan
    return out


def _validation() -> pd.DataFrame:
    from dockwise.labels import validate

    try:
        return validate.joined()
    except (FileNotFoundError, KeyError, ValueError) as exc:  # no BTS pull yet, or no overlap
        logger.info("validation table skipped: %s", exc)
        return pd.DataFrame()


def publish(as_of: date | None = None) -> Path:
    """Build a new snapshot from processed tables and make it current."""
    from dockwise.labels import port_day

    queue = port_day.load()
    queue["date"] = pd.to_datetime(queue["date"]).dt.date
    as_of = as_of or max(queue["date"])
    queue = queue[queue["date"] <= as_of]
    built = datetime.now(UTC)
    target = SNAPSHOTS_DIR / f"{as_of:%Y-%m-%d}_{built:%Y%m%dT%H%M%S}"
    partial = target.with_name(target.name + ".part")
    partial.mkdir(parents=True, exist_ok=False)

    tables = {
        "ports": _ports_table(queue, as_of),
        "queue": queue,
        "forecasts": _read_optional(MODELS_DIR / "queue_forecast" / "forecast_latest.parquet"),
        "wait_grid": _read_optional(MODELS_DIR / "wait_time" / "grid_latest.parquet"),
        "anomalies": _read_optional(MODELS_DIR / "anomaly" / "anomalies.parquet"),
        "vessels": _vessels(as_of),
        "validation": _validation(),
    }
    for name, frame in tables.items():
        frame.to_parquet(partial / f"{name}.parquet", index=False)
    cards = _model_cards()
    (partial / "models.json").write_text(json.dumps(cards, indent=1, default=str, allow_nan=False))

    days = sorted(queue["date"].unique())
    manifest = {
        "as_of": as_of.isoformat(),
        "built_at": built.isoformat(timespec="seconds"),
        "first_day": days[0].isoformat(),
        "days_built": len(days),
        "ports_monitored": int(tables["ports"]["monitored"].sum()),
        "tables": {name: {"rows": len(frame), "available": not frame.empty} for name, frame in tables.items()},
        "models": {name: card.get("version") for name, card in cards.items()},
        "sources": {
            "positions": "NOAA Office for Coastal Management, MarineCadastre nationwide AIS (published quarterly)",
            "port_registry": "IMF PortWatch ports database",
            "geofences": "NOAA charted anchorages; USACE port facilities (docks)",
            "validation": "US DOT BTS Supply Chain and Freight Indicators: containerships awaiting berths "
                          "and anchored",
        },
        "live_feed": False,
    }
    (partial / "manifest.json").write_text(json.dumps(manifest, indent=1))
    partial.rename(target)
    CURRENT_FILE.write_text(json.dumps({"path": str(target.relative_to(SERVING_DIR))}))
    _prune()
    logger.info("published %s", target)
    return target


def _prune() -> None:
    snapshots = sorted(p for p in SNAPSHOTS_DIR.iterdir() if p.is_dir() and not p.name.endswith(".part"))
    for old in snapshots[:-KEEP_SNAPSHOTS]:
        shutil.rmtree(old)


@dataclass
class Snapshot:
    path: Path
    manifest: dict
    ports: pd.DataFrame
    queue: pd.DataFrame
    forecasts: pd.DataFrame
    wait_grid: pd.DataFrame
    anomalies: pd.DataFrame
    vessels: pd.DataFrame
    validation: pd.DataFrame
    models: dict = field(default_factory=dict)

    @property
    def as_of(self) -> date:
        return date.fromisoformat(self.manifest["as_of"])


def current_path() -> Path:
    if not CURRENT_FILE.exists():
        raise FileNotFoundError("no serving snapshot yet: run `dockwise serve publish`")
    return SERVING_DIR / json.loads(CURRENT_FILE.read_text())["path"]


@lru_cache(maxsize=2)
def _load(path: Path) -> Snapshot:
    tables = {name: pd.read_parquet(path / f"{name}.parquet") for name in TABLES}
    for name in ("queue", "forecasts", "anomalies", "validation"):
        frame = tables[name]
        for col in ("date", "origin"):
            if col in frame.columns:
                frame[col] = pd.to_datetime(frame[col]).dt.date
    return Snapshot(
        path=path,
        manifest=json.loads((path / "manifest.json").read_text()),
        models=json.loads((path / "models.json").read_text()),
        **tables,
    )


def load() -> Snapshot:
    """The current snapshot. Cheap to call per request: re-reads only when current.json moves."""
    return _load(current_path())
