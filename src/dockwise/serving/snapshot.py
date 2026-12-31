"""Serving snapshots: everything the API and the advisor read, frozen at one data date.

`publish()` gathers the latest labels and model outputs into one directory,

    processed/serving/snapshots/<as_of>_<built>/
        manifest.json      data date, build time, sources, model versions, row counts
        ports.parquet      registry + monitored flag + normal levels + current status
        queue.parquet      port-day queue metrics (every built day up to as_of)
        forecasts.parquet  latest queue forecast per modelled port and horizon
        wait_grid.parquet  waiting-time estimates by port, vessel class and length
        anomalies.parquet  flagged port-days
        vessels.parquet    ships waiting, idle or at berth in the last observed hour,
                           with the remaining-wait estimate for those waiting
        validation.parquet AIS-derived counts next to the official BTS series
        models.json        model cards (what was trained, how it scored, gate decision)

and then points `processed/serving/current.json` at it. Readers only ever see a
complete snapshot, every table in it shares one data date, and the directory can
be copied to object storage as-is when the service moves to the cloud.

Nothing after the data date gets in, so a snapshot published `--as-of` an earlier
day says what was known on that day: the queue, the flagged periods and the
validation rows are cut at it (a period still under way is cut at the data date,
and a peak or event after that is dropped), and the forecasts and the wait grid
are published only if they were issued for that very day. The model cards are
copied whole; the manifest records the last data day each model was trained on.

A missing model output is not an error: its table is empty and the manifest
says so, with the reason, so the API can be brought up before every model exists.
"""

from __future__ import annotations

import json
import logging
import shutil
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from functools import lru_cache
from pathlib import Path, PurePath

import numpy as np
import pandas as pd

from dockwise import config
from dockwise.ports import registry

logger = logging.getLogger(__name__)

SERVING_DIR = config.PROCESSED / "serving"
SNAPSHOTS_DIR = SERVING_DIR / "snapshots"
CURRENT_FILE = SERVING_DIR / "current.json"
MODELS_DIR = config.PROCESSED / "models"
KEEP_SNAPSHOTS = 5  # the most recently built ones; the current snapshot is kept whatever its age
# The models `dockwise models run` trains on the daily panel: when a card does not record its last
# training day, it is the last day of the longest run of built days, which is what that panel spans.
PANEL_MODELS = ("queue_forecast", "wait_time", "remaining_wait", "anomaly")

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
    # A port that is not monitored has no status: its queue is mostly zeros and noise, and "normal"
    # would read as a finding.
    ports["status"] = [
        status_of(w, p75, p90) if monitored and pd.notna(w) and pd.notna(p75) else None
        for w, p75, p90, monitored in zip(
            ports["waiting_now"], ports["normal_waiting_p75"], ports["normal_waiting_p90"], ports["monitored"],
            strict=True,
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


def _vessels(as_of: date) -> tuple[pd.DataFrame, str | None]:
    """Ships waiting or at berth in the last observed hour of `as_of`, or an empty table and why."""
    from dockwise.labels import states

    try:
        vh = states.load([as_of])
    except FileNotFoundError:
        return pd.DataFrame(), f"no hourly ship positions were built for {as_of}"
    vh = vh[vh["state"].isin(["waiting", "berth"]) & vh["port"].notna()]
    if vh.empty:
        return vh, f"no ship was waiting or at berth at a port in the positions for {as_of}"
    last = vh["hour"].max()
    snap = vh[vh["hour"] == last]
    cols = ["mmsi", "vessel_name", "imo", "vessel_class", "length_m", "state", "port", "lat", "lon",
            "sog", "anchorage_id", "hour"]
    snap = snap[[c for c in cols if c in snap.columns]].reset_index(drop=True)
    return _with_remaining_wait(_mark_idle(snap), as_of), None


def _mark_idle(snap: pd.DataFrame) -> pd.DataFrame:
    """State "idle" for the ships the queue figures no longer count: those waiting for more than
    `episodes.MAX_WAIT_DAYS` by this hour. Otherwise the ship list would show a longer queue than
    the daily count beside it."""
    from dockwise.labels import episodes, port_day

    if not episodes.EPISODES_FILE.exists():
        return snap
    ep = pd.read_parquet(episodes.EPISODES_FILE, columns=["mmsi", "start", "end", "idle"])
    idle = port_day.in_spells(snap, port_day.idle_spells(ep)) & (snap["state"] == "waiting")
    return snap.assign(state=snap["state"].mask(idle, "idle"))


REMAINING_WAIT_COLUMNS = ("waited_hours", "p_berth_24h", "hours_to_even", "no_estimate_reason")


def _with_remaining_wait(snap: pd.DataFrame, as_of: date) -> pd.DataFrame:
    """Add how long each waiting ship has waited and its chance of a berth within a day, when the
    remaining-wait model describes this data date. A waiting ship the model leaves out gets the
    length of its wait and the reason it has no chance, never blanks."""
    from dockwise.labels import episodes
    from dockwise.models import remaining_wait

    latest = remaining_wait.latest_for(as_of)
    if latest.empty:
        return snap
    # a ship that moved to another anchorage in the last hours has two open waits: the newer one is now
    if "waiting_since" in latest.columns:
        latest = latest.sort_values("waiting_since", kind="stable")
    est = latest.reindex(columns=["mmsi", *REMAINING_WAIT_COLUMNS]).drop_duplicates("mmsi", keep="last")
    out = snap.merge(est, on="mmsi", how="left")
    out["no_estimate_reason"] = out["no_estimate_reason"].astype(object)
    out.loc[out["state"] != "waiting", list(REMAINING_WAIT_COLUMNS)] = None
    left_out = (out["state"] == "waiting") & out["waited_hours"].isna()
    if left_out.any() and episodes.EPISODES_FILE.exists():
        modelled = set(((_model_cards().get(remaining_wait.NAME) or {}).get("data") or {}).get("modelled_ports") or [])
        rest = remaining_wait.waiting_without_estimate(
            pd.read_parquet(episodes.EPISODES_FILE), set(out.loc[left_out, "mmsi"]), modelled,
            pd.Timestamp(out["hour"].max()) + pd.Timedelta(hours=1)).set_index("mmsi")
        for col in ("waited_hours", "no_estimate_reason"):
            out.loc[left_out, col] = out.loc[left_out, "mmsi"].map(rest[col])
    return out


def _validation() -> pd.DataFrame:
    from dockwise.labels import validate

    try:
        return validate.joined()
    except (FileNotFoundError, KeyError, ValueError) as exc:  # no BTS pull yet, or no overlap
        logger.info("validation table skipped: %s", exc)
        return pd.DataFrame()


def _dates(frame: pd.DataFrame, col: str) -> pd.Series:
    return pd.to_datetime(frame[col]).dt.date


def _issued_on(frame: pd.DataFrame, col: str, as_of: date, what: str) -> tuple[pd.DataFrame, str | None]:
    """The rows of a model output issued on `as_of` (by its `col` date), or none and why."""
    if frame.empty:
        return frame, f"the {what} has not been run"
    days = _dates(frame, col)
    keep = frame[days == as_of]
    if keep.empty:
        issued = ", ".join(sorted({d.isoformat() for d in days.dropna()})) or "an unknown day"
        return keep, f"the latest {what} was made from data through {issued}, not the data date {as_of}"
    return keep, None


def _grid_day(grid: pd.DataFrame, card: dict, panel_end: date | None) -> date | None:
    """The data date the waiting-time grid was made from: its own `as_of` column, else its arrival
    `date` less one day, else the last training day its card records, else the end of the panel."""
    if "as_of" in grid.columns and grid["as_of"].notna().any():
        return _dates(grid, "as_of").dropna().max()
    if "date" in grid.columns and grid["date"].notna().any():
        return _dates(grid, "date").dropna().max() - timedelta(days=1)
    recorded = _trained_through("wait_time", card, panel_end)
    return date.fromisoformat(recorded) if recorded else None


def _wait_grid(grid: pd.DataFrame, as_of: date, card: dict, panel_end: date | None) -> tuple[pd.DataFrame, str | None]:
    """The waiting-time grid, if it was made from data through `as_of` (it is for the day after)."""
    if grid.empty:
        return grid, "the waiting-time model has not been run"
    made = _grid_day(grid, card, panel_end)
    if made != as_of:
        return grid.iloc[:0], (f"the latest waiting-time estimates were made from data through "
                               f"{made or 'an unknown day'}, not the data date {as_of}")
    return grid, None


def _anomalies_as_of(runs: pd.DataFrame, as_of: date, events: list | None = None) -> pd.DataFrame:
    """The flagged periods as they stood on `as_of`.

    Flags are causal (each day is judged on earlier days only), so a period that ended by `as_of`
    is what a run on data through `as_of` would have flagged. One that began after it is dropped.
    One still under way is cut at `as_of`: its last day and length change, its sentence says only
    that it was still flagged then, and its peak (day, values, score) is kept only if it was reached
    by `as_of`. When anything is cut, event names are matched again against the events that had
    begun by `as_of` (`events`, default the anomaly model's own lists), with the model's windows.
    """
    if runs.empty:
        return runs
    start = _dates(runs, "date")
    end = _dates(runs, "end_date") if "end_date" in runs.columns else start
    end = end.where(end.notna(), start)  # a run without an end is one day long
    # a flag that needs two days running did not exist on its first day
    raised = _dates(runs, "raised_date") if "raised_date" in runs.columns else start
    raised = raised.where(raised.notna(), start)
    if max(end.max(), raised.max()) <= as_of:
        return runs
    out = runs[raised <= as_of].copy()
    start, end = start[out.index], end[out.index]
    under_way = end > as_of
    out["end_date"] = end.where(~under_way, as_of)
    out["days"] = [(e - s).days + 1 for s, e in zip(start, out["end_date"], strict=True)]
    peak = _dates(out, "peak_date") if "peak_date" in out.columns else pd.Series(pd.NaT, index=out.index)
    unknown = under_way & (peak.isna() | (peak > as_of))
    out.loc[unknown, ["score", "observed", "expected"]] = np.nan
    if "peak_date" in out.columns:
        out["peak_date"] = peak.where(~unknown, None)
    out.loc[under_way, "explanation"] = [f"flagged from {s} and still flagged on {as_of}, the data date"
                                         for s in start[under_way]]
    from dockwise.models import anomaly

    try:
        known = (anomaly.independent_events() + anomaly.known_events()) if events is None else events
        begun = [e for e in known if e.start <= as_of]
        out["event"] = anomaly.attach_events(out.assign(date=start, end_date=out["end_date"]), begun)
    except (OSError, ValueError, KeyError) as exc:  # no event list: say nothing rather than something later
        logger.warning("event names left out of the snapshot for %s: %s", as_of, exc)
        out["event"] = None
    return out.reset_index(drop=True)


def _trained_through(name: str, card: dict, panel_end: date | None) -> str | None:
    """The last data day a model was trained on: as its card records it (`trained_through`, or the
    last day of its panel in `data`), else, for a model trained on the daily panel, the last day
    of the longest run of built days. None for the label rules, which are fixed, not trained."""
    data = card.get("data") if isinstance(card.get("data"), dict) else {}
    recorded = card.get("trained_through") or data.get("last_day")
    if recorded:
        return str(recorded)[:10]
    return panel_end.isoformat() if name in PANEL_MODELS and panel_end else None


def _pointer_path(relative: PurePath) -> str:
    """Return a snapshot pointer path with POSIX separators on every OS."""
    return relative.as_posix()


def publish(as_of: date | None = None) -> Path:
    """Build a new snapshot from processed tables and make it current. Nothing after `as_of` gets in."""
    from dockwise.labels import port_day
    from dockwise.models.common import longest_run

    queue = port_day.load()
    queue["date"] = pd.to_datetime(queue["date"]).dt.date
    run = longest_run(list(queue["date"].unique()))
    panel_end = run[-1] if run else None
    as_of = as_of or max(queue["date"])
    queue = queue[queue["date"] <= as_of]
    built = datetime.now(UTC)
    target = SNAPSHOTS_DIR / f"{as_of:%Y-%m-%d}_{built:%Y%m%dT%H%M%S}"
    partial = target.with_name(target.name + ".part")
    partial.mkdir(parents=True, exist_ok=False)

    cards = _model_cards()
    forecasts, forecasts_why = _issued_on(_read_optional(MODELS_DIR / "queue_forecast" / "forecast_latest.parquet"),
                                          "origin", as_of, "queue forecast")
    grid, grid_why = _wait_grid(_read_optional(MODELS_DIR / "wait_time" / "grid_latest.parquet"), as_of,
                                cards.get("wait_time", {}), panel_end)
    runs = _read_optional(MODELS_DIR / "anomaly" / "anomalies.parquet")
    flagged = _anomalies_as_of(runs, as_of)
    vessels, vessels_why = _vessels(as_of)
    validation = _validation()
    if not validation.empty:
        validation = validation[_dates(validation, "date") <= as_of]
    tables = {
        "ports": _ports_table(queue, as_of),
        "queue": queue,
        "forecasts": forecasts,
        "wait_grid": grid,
        "anomalies": flagged,
        "vessels": vessels,
        "validation": validation,
    }
    reasons = {"forecasts": forecasts_why, "wait_grid": grid_why, "vessels": vessels_why,
               "anomalies": None if not flagged.empty else "the anomaly model has not been run" if runs.empty
               else f"no period was flagged by {as_of}",
               "validation": None if not validation.empty else "no BTS comparison is published for this data date"}
    for name, frame in tables.items():
        frame.to_parquet(partial / f"{name}.parquet", index=False)
    (partial / "models.json").write_text(json.dumps(cards, indent=1, default=str, allow_nan=False))

    days = sorted(queue["date"].unique())
    manifest = {
        "as_of": as_of.isoformat(),
        "built_at": built.isoformat(timespec="seconds"),
        "first_day": days[0].isoformat(),
        "days_built": len(days),
        "ports_monitored": int(tables["ports"]["monitored"].sum()),
        "tables": {name: {"rows": len(frame), "available": not frame.empty,
                          **({"reason": reasons[name]} if frame.empty and reasons.get(name) else {})}
                   for name, frame in tables.items()},
        "models": {name: card.get("version") for name, card in cards.items()},
        "trained_through": {name: _trained_through(name, card, panel_end) for name, card in cards.items()},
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
    CURRENT_FILE.write_text(json.dumps({"path": _pointer_path(target.relative_to(SERVING_DIR))}))
    _prune()
    logger.info("published %s", target)
    return target


def _built_at(path: Path) -> datetime:
    """When a snapshot was built: its manifest's `built_at`, else its folder's modification time."""
    try:
        built = datetime.fromisoformat(json.loads((path / "manifest.json").read_text())["built_at"])
        return built if built.tzinfo else built.replace(tzinfo=UTC)
    except (OSError, ValueError, KeyError, TypeError):
        return datetime.fromtimestamp(path.stat().st_mtime, UTC)


def _prune() -> None:
    """Keep the KEEP_SNAPSHOTS most recently built snapshots and, whatever its age, the current one.

    By build time, not by folder name: the name starts with the data date, so a snapshot
    published `--as-of` an earlier day sorts first and would be deleted as soon as it is made.
    """
    try:
        current = current_path().resolve()
    except (OSError, KeyError, ValueError):
        current = None
    snapshots = sorted((p for p in SNAPSHOTS_DIR.iterdir() if p.is_dir() and not p.name.endswith(".part")),
                       key=_built_at, reverse=True)
    for old in snapshots[KEEP_SNAPSHOTS:]:
        if old.resolve() != current:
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
        raise FileNotFoundError("no serving snapshot yet: run `dockwise demo` for a ready-made one, or `dockwise serve publish`")
    return SERVING_DIR / json.loads(CURRENT_FILE.read_text())["path"]


@lru_cache(maxsize=2)
def _load(path: Path) -> Snapshot:
    tables = {name: pd.read_parquet(path / f"{name}.parquet") for name in TABLES}
    for name in ("queue", "forecasts", "anomalies", "validation"):
        frame = tables[name]
        for col in ("date", "origin", "end_date", "peak_date"):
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
