"""Anomaly flags: port-days where the queue or berth activity broke from the port's own pattern.

What
    Runs of days at a port flagged as unusual, each with a kind, a score, the
    observed and expected value and a sentence saying why. They feed the
    "unusual events" answers and the status page.

How (every detector is causal: a day is judged only against days before it)
    queue_surge          ships waiting, as a robust z-score against the trailing
                         56 days (median and MAD), is at least 4, and at least
                         2 ships above that median. The scale has a floor of
                         0.5 ships so quiet ports do not flag on one arrival.
    berth_activity_drop  ships at berth below half the trailing 28-day median
                         for at least 2 days running, at a port that normally
                         has at least 5 at berth: closures, strikes, channel
                         blockages. Great Lakes ports are skipped from January
                         to March, when the locks close every winter.
    sustained_build_up   a one-sided CUSUM of the same z-score (k = 1, h = 10):
                         a queue that rises for days, with no single day
                         remarkable on its own.
    berth_activity_decline
                         the same CUSUM run downwards on ships at berth,
                         against its trailing 56-day median: a port losing
                         traffic over weeks (a blocked channel), which a
                         "half of recent" rule misses because the recent
                         median falls with it. Added after inspecting the
                         Key Bridge collapse in the development window, so
                         that event is not a clean test of this detector.

    Thresholds were set from the alert rate on days outside every known event
    (about 2.5 flag runs per port per year in total), never from the events
    themselves, which are kept for measuring recall.

Baseline
    p95_rule             ships waiting above the port's trailing-year 95th
                         percentile (and at least 2 ships): what a dashboard
                         threshold would do.

Evaluation
    There is no complete list of port disruptions, so recall is measured on
    known events (a curated list plus the IMF PortWatch disruptions database)
    and precision can only be bounded. An (event, port) pair counts as
    detected when any flag fires at that port from 2 days before the event
    to 7 days after it. Reported per detector: recall, detection delay,
    flag runs per port-year outside any event window (the alert burden) and
    the share of runs that fall in an event window (a lower bound on
    precision, since many real disruptions are not in any list).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

from dockwise import config
from dockwise.models import common
from dockwise.ports import registry

logger = logging.getLogger(__name__)

NAME = "anomaly"
VERSION = "robust_z_cusum_v1"
TRAIL_DAYS = 56
TRAIL_MIN_DAYS = 28
BERTH_TRAIL_DAYS = 28
Z_FLAG = 4.0
MIN_EXCESS_SHIPS = 2.0
SCALE_FLOOR_SHIPS = 0.5
SCALE_FLOOR_SHARE = 0.1
BERTH_DROP_SHARE = 0.5
MIN_BERTH_LEVEL = 5.0
MIN_RUN_DAYS = {"berth_activity_drop": 2}
WINTER_CLOSED_REGION = "Great Lakes"
WINTER_CLOSED_MONTHS = (1, 2, 3)
CUSUM_K = 1.0
CUSUM_H = 10.0
Z_CLIP = 4.0
P95_TRAIL_DAYS = 365
EVENT_BEFORE_DAYS = 2
EVENT_AFTER_DAYS = 7
KINDS = ("queue_surge", "berth_activity_drop", "sustained_build_up", "berth_activity_decline")
DISRUPTIONS_FILE = config.RAW / "portwatch" / "disruptions.parquet"

ILA_PORTS = (
    "Boston", "New York-New Jersey", "Philadelphia", "Wilmington, DE", "Baltimore", "Port of Virginia",
    "Norfolk", "Newport News", "Wilmington, NC", "Charleston", "Savannah", "Brunswick", "Jacksonville",
    "Port Everglades", "Miami", "Tampa Port", "Mobile", "Gulfport", "New Orleans", "Houston (US-TX)",
    "Freeport (US-FL)",
)


@dataclass(frozen=True)
class Event:
    name: str
    start: date
    end: date
    ports: tuple[str, ...]
    source: str


# Dates from public reporting; ports are those named as closed or struck. PortWatch's
# database adds its own list for the hurricanes and the bridge (see `known_events`).
CURATED = (
    Event("ILA strike, East and Gulf Coast ports", date(2024, 10, 1), date(2024, 10, 3), ILA_PORTS, "curated"),
    Event("Francis Scott Key Bridge collapse", date(2024, 3, 26), date(2024, 6, 10), ("Baltimore",), "curated"),
    Event("Hurricane Beryl", date(2024, 7, 7), date(2024, 7, 10),
          ("Houston (US-TX)", "Galveston", "Texas City", "Freeport (US-FL)", "Corpus Christi", "Port Lavaca",
           "Port Aransas"), "curated"),
    Event("Hurricane Francine", date(2024, 9, 10), date(2024, 9, 13),
          ("New Orleans", "South Louisiana", "Baton Rouge", "Plaquemines", "Fourchon",
           "United States - Offshore Oil Terminal 1"), "curated"),
    Event("Hurricane Helene", date(2024, 9, 25), date(2024, 9, 28), ("Tampa Port", "Port Manatee"), "curated"),
    Event("Hurricane Milton", date(2024, 10, 7), date(2024, 10, 11),
          ("Tampa Port", "Port Manatee", "Canaveral Harbor"), "curated"),
)


def known_events() -> list[Event]:
    """Curated events plus US events in PortWatch's disruptions database (ports mapped by id)."""
    events = list(CURATED)
    if DISRUPTIONS_FILE.exists():
        d = pd.read_parquet(DISRUPTIONS_FILE)
        ids = registry.load().set_index("port_id")["name"]
        for r in d.itertuples():
            ports = tuple(ids[p.strip()] for p in str(r.affectedports or "").split(";") if p.strip() in ids.index)
            if ports:
                events.append(Event(f"{r.eventname} (PortWatch)", pd.to_datetime(r.fromdate, unit="ms").date(),
                                    pd.to_datetime(r.todate, unit="ms").date(), ports, "portwatch"))
    return events


# ── detectors ─────────────────────────────────────────────────────────────────


def _mad(w: np.ndarray) -> float:
    return float(np.median(np.abs(w - np.median(w))))


def scores(panel: pd.DataFrame) -> pd.DataFrame:
    """Per port-day: robust z of ships waiting, berth ratio, CUSUM and the p95 threshold."""
    p = panel.sort_values(["port", "date"]).reset_index(drop=True)
    g = p.groupby("port", sort=False)
    prev = g["waiting_mean"].shift(1)

    def trailing(series: pd.Series, days: int, min_days: int, fn, *args, **kwargs) -> pd.Series:
        r = series.groupby(p["port"]).rolling(days, min_periods=min_days)
        return getattr(r, fn)(*args, **kwargs).reset_index(level=0, drop=True).reindex(p.index)

    med = trailing(prev, TRAIL_DAYS, TRAIL_MIN_DAYS, "median")
    mad = trailing(prev, TRAIL_DAYS, TRAIL_MIN_DAYS, "apply", _mad, raw=True)
    scale = np.maximum.reduce([1.4826 * mad.to_numpy(), np.full(len(p), SCALE_FLOOR_SHIPS),
                               SCALE_FLOOR_SHARE * med.to_numpy()])
    out = p[["port", "date", "region", "waiting_mean", "at_berth_mean"]].copy()
    out["median"] = med.to_numpy()
    out["z"] = (p["waiting_mean"].to_numpy() - out["median"].to_numpy()) / scale
    berth_prev = g["at_berth_mean"].shift(1)
    out["berth_median"] = trailing(berth_prev, BERTH_TRAIL_DAYS, 14, "median").to_numpy()
    out["p95"] = trailing(prev, P95_TRAIL_DAYS, TRAIL_DAYS, "quantile", 0.95).to_numpy()
    out["cusum"] = _cusum(out["z"].to_numpy(), out["port"].to_numpy())
    # downward CUSUM on ships at berth, against a longer (56-day) robust baseline
    b_med = trailing(berth_prev, TRAIL_DAYS, TRAIL_MIN_DAYS, "median").to_numpy()
    b_mad = trailing(berth_prev, TRAIL_DAYS, TRAIL_MIN_DAYS, "apply", _mad, raw=True).to_numpy()
    b_scale = np.maximum.reduce([1.4826 * b_mad, np.full(len(p), SCALE_FLOOR_SHIPS), SCALE_FLOOR_SHARE * b_med])
    out["berth_long_median"] = b_med
    out["berth_z"] = (p["at_berth_mean"].to_numpy() - b_med) / b_scale
    out["berth_cusum"] = _cusum(-out["berth_z"].to_numpy(), out["port"].to_numpy())
    return out


def _cusum(z: np.ndarray, ports: np.ndarray) -> np.ndarray:
    """One-sided upper CUSUM per port, restarting after each alarm."""
    out = np.zeros(len(z))
    z = np.clip(z, -Z_CLIP, Z_CLIP)
    acc, last = 0.0, None
    for i in range(len(z)):
        if ports[i] != last:
            acc, last = 0.0, ports[i]
        if np.isnan(z[i]):
            out[i] = acc
            continue
        acc = max(0.0, acc + z[i] - CUSUM_K)
        out[i] = acc
        if acc >= CUSUM_H:
            acc = 0.0  # restart after an alarm
    return out


def flags(s: pd.DataFrame) -> pd.DataFrame:
    """Flagged port-days for each detector and the baseline."""
    x, med = s["waiting_mean"], s["median"]
    winter = (s["region"] == WINTER_CLOSED_REGION) & pd.to_datetime(s["date"]).dt.month.isin(WINTER_CLOSED_MONTHS)
    kinds = {
        "queue_surge": (s["z"] >= Z_FLAG) & (x - med >= MIN_EXCESS_SHIPS),
        "berth_activity_drop": (s["berth_median"] >= MIN_BERTH_LEVEL)
        & (s["at_berth_mean"] < BERTH_DROP_SHARE * s["berth_median"]) & ~winter,
        "sustained_build_up": s["cusum"] >= CUSUM_H,
        "berth_activity_decline": (s["berth_cusum"] >= CUSUM_H) & (s["berth_long_median"] >= MIN_BERTH_LEVEL) & ~winter,
        "p95_rule": (x > s["p95"]) & (x >= MIN_EXCESS_SHIPS),
    }
    rows = []
    for kind, mask in kinds.items():
        part = s[mask.fillna(False)].assign(kind=kind)
        rows.append(part)
    return pd.concat(rows, ignore_index=True)


def runs(f: pd.DataFrame) -> pd.DataFrame:
    """Merge consecutive flagged days of one kind at one port into a run, described at its peak."""
    if f.empty:
        return pd.DataFrame(columns=["port", "date", "end_date", "kind", "days", "score", "observed", "expected"])
    f = f.sort_values(["port", "kind", "date"]).copy()
    d = pd.to_datetime(f["date"])
    gap = d.groupby([f["port"], f["kind"]]).diff().dt.days
    f["run"] = (gap.isna() | (gap > 1)).cumsum()
    f["strength"] = np.select(
        [f["kind"] == "berth_activity_drop", f["kind"] == "sustained_build_up", f["kind"] == "berth_activity_decline"],
        [1 - f["at_berth_mean"] / f["berth_median"].where(f["berth_median"] > 0), f["cusum"], f["berth_cusum"]],
        default=f["z"])
    peak = f.loc[f.groupby("run")["strength"].idxmax()]
    span = f.groupby("run").agg(date=("date", "min"), end_date=("date", "max"), days=("date", "size"))
    out = peak.set_index("run")[["port", "kind", "strength", "waiting_mean", "median", "at_berth_mean",
                                 "berth_median", "berth_long_median", "p95"]].join(span).reset_index(drop=True)
    berth = out["kind"].isin(["berth_activity_drop", "berth_activity_decline"])
    out["observed"] = np.where(berth, out["at_berth_mean"], out["waiting_mean"])
    out["expected"] = np.select(
        [out["kind"] == "berth_activity_drop", out["kind"] == "berth_activity_decline", out["kind"] == "p95_rule"],
        [out["berth_median"], out["berth_long_median"], out["p95"]], default=out["median"])
    out["score"] = out["strength"]
    out = out[out["days"] >= out["kind"].map(MIN_RUN_DAYS).fillna(1)]
    return out[["port", "date", "end_date", "kind", "days", "score", "observed", "expected"]].reset_index(drop=True)


def explain(r) -> str:
    span = f"{r.date} to {r.end_date}" if r.end_date != r.date else f"{r.date}"
    if r.kind == "queue_surge":
        return (f"ships waiting reached {r.observed:.1f} against a recent median of {r.expected:.1f} "
                f"({r.score:.1f} robust deviations), {span}")
    if r.kind == "berth_activity_drop":
        return (f"ships at berth fell to {r.observed:.1f} against a recent median of {r.expected:.1f} "
                f"({100 * r.score:.0f}% lower), {span}")
    if r.kind == "sustained_build_up":
        return f"ships waiting rose above normal for several days in a row, to {r.observed:.1f}, {span}"
    if r.kind == "berth_activity_decline":
        return (f"ships at berth declined over several days, to {r.observed:.1f} against a median of "
                f"{r.expected:.1f} over the previous 8 weeks, {span}")
    return f"ships waiting {r.observed:.1f}, above the trailing-year 95th percentile {r.expected:.1f}, {span}"


def attach_events(out: pd.DataFrame, events: list[Event]) -> pd.Series:
    names = []
    for r in out.itertuples():
        hit = next((e.name for e in events if r.port in e.ports
                    and r.date <= e.end + timedelta(days=EVENT_AFTER_DAYS)
                    and r.end_date >= e.start - timedelta(days=EVENT_BEFORE_DAYS)), None)
        names.append(hit)
    return pd.Series(names, index=out.index, dtype=object)


# ── evaluation ────────────────────────────────────────────────────────────────


def evaluate(all_runs: pd.DataFrame, panel: pd.DataFrame, events: list[Event]) -> tuple[pd.DataFrame, pd.DataFrame]:
    first, last = min(panel["date"]), max(panel["date"])
    ports = set(panel["port"].unique())
    pairs = [(e, p) for e in events for p in e.ports
             if p in ports and e.start - timedelta(days=TRAIL_DAYS) >= first and e.start <= last]
    detectors = {k: all_runs[all_runs["kind"] == k] for k in (*KINDS, "p95_rule")}
    detectors["combined"] = all_runs[all_runs["kind"].isin(KINDS)]
    port_years = len(ports) * ((last - first).days + 1) / 365.25
    per_pair, summary = [], []
    for name, r in detectors.items():
        hits, delays = 0, []
        for e, p in pairs:
            lo, hi = e.start - timedelta(days=EVENT_BEFORE_DAYS), e.end + timedelta(days=EVENT_AFTER_DAYS)
            m = r[(r["port"] == p) & (r["date"] <= hi) & (r["end_date"] >= lo)]
            ok = not m.empty
            delay = (max(min(m["date"]), lo) - e.start).days if ok else None
            hits += ok
            if ok:
                delays.append(delay)
            per_pair.append({"detector": name, "event": e.name, "source": e.source, "port": p,
                             "detected": ok, "delay_days": delay})
        in_event = attach_events(r, events).notna() if len(r) else pd.Series(dtype=bool)
        summary.append({
            "detector": name, "event_ports": len(pairs), "detected": hits,
            "recall": hits / len(pairs) if pairs else np.nan,
            "median_delay_days": float(np.median(delays)) if delays else np.nan,
            "runs": len(r), "runs_per_port_year_outside_events": float((~in_event).sum() / port_years),
            "share_of_runs_in_event_windows": float(in_event.mean()) if len(r) else np.nan,
        })
    return pd.DataFrame(summary), pd.DataFrame(per_pair)


# ── pipeline ──────────────────────────────────────────────────────────────────


def run(panel: pd.DataFrame | None = None) -> Path:
    panel = common.daily_panel() if panel is None else panel
    s = scores(panel)
    all_runs = runs(flags(s))
    events = known_events()
    summary, per_pair = evaluate(all_runs, panel, events)
    served = all_runs[all_runs["kind"].isin(KINDS)].copy()
    served["explanation"] = [explain(r) for r in served.itertuples()]
    served["event"] = attach_events(served, events)
    out_dir = common.model_dir(NAME)
    served.to_parquet(out_dir / "anomalies.parquet", index=False)
    per_pair.to_parquet(out_dir / "events.parquet", index=False)
    combined = summary.set_index("detector").loc["combined"]
    base = summary.set_index("detector").loc["p95_rule"]
    detected = per_pair[(per_pair["detector"] == "combined")]
    by_event = detected.groupby("event")["detected"].agg(["size", "sum"]).rename(
        columns={"size": "ports", "sum": "detected"}).reset_index()
    (out_dir / "report.md").write_text(
        f"# Anomaly flags\n\n{min(panel['date'])} to {max(panel['date'])}, {panel['port'].nunique()} ports.\n\n"
        f"## Detectors against known events\n\n{common.md_table(summary)}\n\n## By event (combined detector)\n\n"
        f"{common.md_table(by_event)}\n"
    )
    card = {
        "version": VERSION,
        "method": "causal robust z-score (trailing 56-day median and MAD) for queue surges, berth occupancy "
                  "against its 28-day median for activity drops, one-sided CUSUM for sustained build-ups",
        "thresholds": {"z": Z_FLAG, "min_excess_ships": MIN_EXCESS_SHIPS, "berth_drop_share": BERTH_DROP_SHARE,
                       "min_berth_level": MIN_BERTH_LEVEL, "cusum_k": CUSUM_K, "cusum_h": CUSUM_H},
        "events": [{"name": e.name, "start": e.start, "end": e.end, "ports": list(e.ports), "source": e.source}
                   for e in events],
        "evaluation": summary.to_dict("records"),
        "by_event": by_event.to_dict("records"),
        "summary": (
            f"Against {int(combined['event_ports'])} known event-port pairs the flags fired for "
            f"{int(combined['detected'])} ({combined['recall']:.0%}), against {base['recall']:.0%} for a simple "
            f"95th-percentile threshold; {combined['runs_per_port_year_outside_events']:.1f} flag runs per port "
            f"per year fall outside known events (the threshold: {base['runs_per_port_year_outside_events']:.1f})."
        ),
        "caveats": [
            "Recall is measured on the few disruptions with public dates and ports; most real anomalies have no label.",
            "Flags outside known events are not necessarily false: they include unlisted closures and fog.",
        ],
    }
    common.write_card(NAME, card)
    return out_dir / "card.json"
