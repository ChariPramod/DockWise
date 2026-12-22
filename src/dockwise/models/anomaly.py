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

    The 56-day median and MAD both skip missing days and need 28 measured days,
    so the z-scores start 28 days into a port's series, and a missing day does
    not blind them for the next 56.

    Thresholds were set on January to May 2024, the first months built, from
    the alert rate on days outside every event known then, never from the events
    themselves, which are kept for measuring recall. No threshold has been tuned
    on later days. Version 1.1 changed how the scale is computed when a day is
    missing, after the first test run; it changed no flag in the test period.

Baseline
    p95_rule             ships waiting above the port's trailing-year 95th
                         percentile (and at least 2 ships): what a dashboard
                         threshold would do.

Gate (the rule every model follows: it ships only if it beats the baseline)
    The four detectors are served only if, on the test events, they catch more
    event-port pairs than the baseline by an exact paired (McNemar) test at the
    5% level. Otherwise the baseline's flags are served, as
    `queue_above_95th_percentile`, and the detectors are still computed and
    scored so that later data can test them again. The gate was written after
    the first test run (EXP-05), in the form the rule states.

Evaluation (EXP-05)
    Recall is measured on an independent table of US port disruptions from
    2024 to September 2026 (`data/port_disruptions.json`), dated from USCG
    notices, NHC advisories, pilot logs, port, union and company statements
    and the trade press, never from AIS. Events from 1 January 2025 are the
    test, since the thresholds were fixed on 2024 data. An (event, port) pair
    counts as detected when any flag fires at that port from 2 days before the
    event to 7 days after it. Reported per detector: recall with an exact
    binomial interval, detection delay (from the day the alert could first be
    raised: a berth-activity drop needs its second day), alert episodes per
    port-year outside every event window (the alert burden) and the share of
    episodes inside one (a lower bound on precision: the table misses many
    short closures). An episode is a detector's flagged days at one port, all
    its kinds together for "combined", with runs fewer than EPISODE_GAP_DAYS
    quiet days apart merged; the same rule counts the baseline's. Demand
    shifts mark event windows but are not scored as disruptions. The curated
    list and IMF PortWatch's disruptions, which PortWatch derives from AIS,
    are scored too, for comparison.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

from dockwise import config
from dockwise.evaluation import metrics
from dockwise.models import common
from dockwise.ports import registry

logger = logging.getLogger(__name__)

NAME = "anomaly"
VERSION = "robust_z_cusum_v1.1"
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
# Alert episodes: runs at one port fewer than 7 quiet (unflagged) days apart are one episode. A
# week is the span after an event within which scoring already ties a flag to it, and it covers
# the CUSUM's re-alarm: after an alarm it restarts at 0 and needs at least 4 more days (a z
# clipped at 4 adds at most 3 a day towards h = 10), so one long excursion would otherwise count
# as a new 1-day run every 4 days or more.
EPISODE_GAP_DAYS = 7
KINDS = ("queue_surge", "berth_activity_drop", "sustained_build_up", "berth_activity_decline")
# A flag run as stored (runs.parquet, anomalies.parquet): its span, the peak day its values describe
# and the first day it could have been raised (see `runs`).
RUN_COLUMNS = ["port", "date", "end_date", "kind", "days", "peak_date", "raised_date", "score", "observed",
               "expected"]
DISRUPTIONS_FILE = config.RAW / "portwatch" / "disruptions.parquet"
EVENTS_FILE = Path(__file__).parent / "data" / "port_disruptions.json"
EVENT_KINDS = ("weather", "closure", "infrastructure", "strike", "cyber", "demand")
NOT_DISRUPTIONS = ("demand",)  # they mark event windows but are not scored for recall
DEVELOPMENT_DAYS = (date(2024, 1, 1), date(2024, 5, 31))  # what the thresholds were set on
TEST_START = date(2025, 1, 1)  # EXP-05: the thresholds were fixed on 2024 data
BASELINE = "p95_rule"
SERVED_BASELINE = "queue_above_95th_percentile"  # the baseline's kind where it is served
GATE_ALPHA = 0.05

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
    kind: str = "disruption"
    severity: str | None = None
    confidence: str | None = None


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


def independent_events(path: Path = EVENTS_FILE) -> list[Event]:
    """The independent event table, checked: registry port names, known kinds, start <= end."""
    names = set(registry.load()["name"])
    events = []
    for r in json.loads(path.read_text()):
        start, end = date.fromisoformat(r["start"]), date.fromisoformat(r["end"])
        unknown = [p for p in r["ports"] if p not in names]
        if unknown or r["kind"] not in EVENT_KINDS or end < start:
            raise ValueError(f"bad event {r['name']!r}: ports {unknown}, kind {r['kind']}, {start} to {end}")
        events.append(Event(r["name"], start, end, tuple(r["ports"]), "independent", r["kind"],
                            r.get("severity"), r.get("confidence")))
    return events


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
    """Median absolute deviation of the window's measured days.

    Missing days are skipped, as the rolling median skips them: the first day of a
    port's trailing window is always missing (the series is shifted by a day), so
    a plain median would keep the MAD, and every z, missing until that day left the
    56-day window, though the median starts after TRAIL_MIN_DAYS days.
    """
    v = w[~np.isnan(w)]
    return float(np.median(np.abs(v - np.median(v))))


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
    """Merge consecutive flagged days of one kind at one port into a run, described at its peak.

    `date` and `end_date` are the run's first and last flagged days. `peak_date` is the day
    its `score`, `observed` and `expected` come from (its strongest day; the first, if no day
    has a score). `raised_date` is the first day the alert could have been raised: a kind
    that needs MIN_RUN_DAYS days running is known only on the last of them, not the first.
    """
    if f.empty:
        return pd.DataFrame(columns=RUN_COLUMNS)
    f = f.sort_values(["port", "kind", "date"]).copy()
    d = pd.to_datetime(f["date"])
    gap = d.groupby([f["port"], f["kind"]]).diff().dt.days
    f["run"] = (gap.isna() | (gap > 1)).cumsum()
    f["strength"] = np.select(
        [f["kind"] == "berth_activity_drop", f["kind"] == "sustained_build_up", f["kind"] == "berth_activity_decline"],
        [1 - f["at_berth_mean"] / f["berth_median"].where(f["berth_median"] > 0), f["cusum"], f["berth_cusum"]],
        default=f["z"])
    peak = f.loc[f["strength"].fillna(-np.inf).groupby(f["run"]).idxmax()]
    span = f.groupby("run").agg(date=("date", "min"), end_date=("date", "max"), days=("date", "size"))
    out = peak.set_index("run")[["port", "kind", "date", "strength", "waiting_mean", "median", "at_berth_mean",
                                 "berth_median", "berth_long_median", "p95"]].rename(columns={"date": "peak_date"})
    out = out.join(span).reset_index(drop=True)
    berth = out["kind"].isin(["berth_activity_drop", "berth_activity_decline"])
    out["observed"] = np.where(berth, out["at_berth_mean"], out["waiting_mean"])
    out["expected"] = np.select(
        [out["kind"] == "berth_activity_drop", out["kind"] == "berth_activity_decline", out["kind"] == "p95_rule"],
        [out["berth_median"], out["berth_long_median"], out["p95"]], default=out["median"])
    out["score"] = out["strength"]
    need = out["kind"].map(MIN_RUN_DAYS).fillna(1).astype(int)
    out = out[out["days"] >= need].copy()
    out["raised_date"] = [start + timedelta(days=int(n) - 1)
                          for start, n in zip(out["date"], need[out.index], strict=True)]
    return out[RUN_COLUMNS].reset_index(drop=True)


def episode_ids(r: pd.DataFrame, gap_days: int = EPISODE_GAP_DAYS) -> pd.Series:
    """Number the alert episode of each run (aligned to `r`'s index).

    At one port, runs taken by first day join the episode so far unless they start at least
    `gap_days` quiet days after its last flagged day. Runs that overlap or touch always join,
    so gap_days = 1 merges exactly those: the union of the runs' flagged days.
    """
    if r.empty:
        return pd.Series(np.zeros(0, dtype=int), index=r.index)
    o = r.sort_values(["port", "date", "end_date"])
    start, end = pd.to_datetime(o["date"]), pd.to_datetime(o["end_date"])
    reach = end.groupby(o["port"]).cummax().groupby(o["port"]).shift(1)  # last flagged day so far
    quiet = (start - reach).dt.days - 1
    return (reach.isna() | (quiet >= gap_days)).cumsum().reindex(r.index)


def alert_episodes(r: pd.DataFrame, gap_days: int = EPISODE_GAP_DAYS) -> pd.DataFrame:
    """Alert episodes in a set of runs (of one kind, or of several for "combined").

    Runs merge by `episode_ids`. Columns: port, date and end_date (first and last flagged
    day), days (flagged days, each counted once), runs (how many merged) and score (the
    strongest run's).
    """
    columns = ["port", "date", "end_date", "days", "runs", "score"]
    if r.empty:
        return pd.DataFrame(columns=columns)
    union = r.groupby(episode_ids(r, 1)).agg(port=("port", "first"), date=("date", "min"),
                                             end_date=("end_date", "max"), runs=("port", "size"),
                                             score=("score", "max"))
    union["days"] = (pd.to_datetime(union["end_date"]) - pd.to_datetime(union["date"])).dt.days + 1
    out = union.groupby(episode_ids(union, gap_days)).agg(
        port=("port", "first"), date=("date", "min"), end_date=("end_date", "max"), days=("days", "sum"),
        runs=("runs", "sum"), score=("score", "max"))
    return out[columns].reset_index(drop=True)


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
    return (f"ships waiting reached {r.observed:.1f}, above the 95th percentile of the previous 365 days "
            f"({r.expected:.1f}), {span}")


def attach_events(out: pd.DataFrame, events: list[Event]) -> pd.Series:
    names = []
    for r in out.itertuples():
        hit = next((e.name for e in events if r.port in e.ports
                    and r.date <= e.end + timedelta(days=EVENT_AFTER_DAYS)
                    and r.end_date >= e.start - timedelta(days=EVENT_BEFORE_DAYS)), None)
        names.append(hit)
    return pd.Series(names, index=out.index, dtype=object)


# ── evaluation ────────────────────────────────────────────────────────────────


def evaluate(all_runs: pd.DataFrame, panel: pd.DataFrame, events: list[Event], start: date | None = None,
             end: date | None = None) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Score each detector on the (event, port) pairs whose event starts from `start` to `end`
    (default: the whole panel), and count its alert burden on those days.

    A pair needs a modelled port and TRAIL_DAYS of history before the event. Every event
    marks a window, but events of a kind in NOT_DISRUPTIONS are not scored for recall. A
    pair is detected when one of the detector's runs overlaps its window; the delay runs
    from the event's start to the first such run's `raised_date` (the window's start at the
    earliest). The burden counts alert episodes (`alert_episodes`, EPISODE_GAP_DAYS), the
    same rule for every detector, "combined" and the baseline; `runs` counts the distinct
    runs of flagged days (for "combined", the union of its kinds' days). Each belongs to the
    period of its first day.
    """
    first, last = min(panel["date"]), max(panel["date"])
    lo_day, hi_day = max(first, start or first), min(last, end or last)
    ports = set(panel["port"].unique())
    pairs = [(e, p) for e in events if e.kind not in NOT_DISRUPTIONS for p in e.ports
             if p in ports and e.start - timedelta(days=TRAIL_DAYS) >= first and lo_day <= e.start <= hi_day]
    kinds = {k: [k] for k in (*KINDS, "p95_rule")} | {"combined": list(KINDS)}
    port_years = len(ports) * ((hi_day - lo_day).days + 1) / 365.25
    per_pair, summary = [], []
    for name, members in kinds.items():
        r = all_runs[all_runs["kind"].isin(members)]
        hits, delays = 0, []
        for e, p in pairs:
            lo, hi = e.start - timedelta(days=EVENT_BEFORE_DAYS), e.end + timedelta(days=EVENT_AFTER_DAYS)
            m = r[(r["port"] == p) & (r["date"] <= hi) & (r["end_date"] >= lo)]
            ok = not m.empty
            delay = (max(min(m["raised_date"]), lo) - e.start).days if ok else None
            hits += ok
            if ok:
                delays.append(delay)
            per_pair.append({"detector": name, "event": e.name, "source": e.source, "kind": e.kind,
                             "severity": e.severity, "confidence": e.confidence, "start": e.start,
                             "end": e.end, "port": p, "detected": ok, "delay_days": delay})
        union, episodes = alert_episodes(r, 1), alert_episodes(r, EPISODE_GAP_DAYS)
        n_runs = int(((union["date"] >= lo_day) & (union["date"] <= hi_day)).sum()) if len(union) else 0
        here = episodes[(episodes["date"] >= lo_day) & (episodes["date"] <= hi_day)] if len(episodes) else episodes
        in_event = attach_events(here, events).notna() if len(here) else pd.Series(dtype=bool)
        recall_lo, recall_hi = metrics.exact_binomial_ci(hits, len(pairs))
        summary.append({
            "detector": name, "event_ports": len(pairs), "detected": hits,
            "recall": hits / len(pairs) if pairs else np.nan, "recall_lo": recall_lo, "recall_hi": recall_hi,
            "median_delay_days": float(np.median(delays)) if delays else np.nan,
            "runs": n_runs, "episodes": len(here),
            "episodes_per_port_year_outside_events": float((~in_event).sum() / port_years),
            "share_of_episodes_in_event_windows": float(in_event.mean()) if len(here) else np.nan,
        })
    columns = ["detector", "event", "source", "kind", "severity", "confidence", "start", "end", "port",
               "detected", "delay_days"]
    return pd.DataFrame(summary), pd.DataFrame(per_pair, columns=columns)


def recall_by(per_pair: pd.DataFrame, by: str, detector: str = "combined") -> pd.DataFrame:
    """Recall of one detector within each value of `by` (event kind, severity, confidence)."""
    rows = []
    for key, g in per_pair[per_pair["detector"] == detector].groupby(by, dropna=False):
        k, n = int(g["detected"].sum()), len(g)
        lo, hi = metrics.exact_binomial_ci(k, n)
        rows.append({by: key, "event_ports": n, "detected": k, "recall": k / n, "recall_lo": lo, "recall_hi": hi})
    return pd.DataFrame(rows, columns=[by, "event_ports", "detected", "recall", "recall_lo", "recall_hi"])


def event_table(per_pair: pd.DataFrame) -> pd.DataFrame:
    """One row per event: ports scored, ports where any flag fired, and which detectors fired."""
    columns = ["start", "end", "event", "kind", "severity", "ports", "detected", "detectors"]
    combined = per_pair[per_pair["detector"] == "combined"]
    if combined.empty:
        return pd.DataFrame(columns=columns)
    out = combined.groupby(["event", "start", "end"], sort=False).agg(
        kind=("kind", "first"), severity=("severity", "first"), ports=("port", "size"),
        detected=("detected", "sum")).reset_index()
    fired = per_pair[per_pair["detector"].isin(KINDS) & per_pair["detected"].astype(bool)]
    which = fired.groupby("event")["detector"].agg(lambda d: ", ".join(k for k in KINDS if k in set(d)))
    out["detectors"] = out["event"].map(which).fillna("")
    return out.sort_values(["start", "event"])[columns].reset_index(drop=True)


def gate(test_pairs: pd.DataFrame) -> dict:
    """Serve the detectors only if they catch more test event-port pairs than the baseline, by
    an exact paired test at GATE_ALPHA; otherwise serve the baseline."""
    from scipy.stats import binomtest

    scored = test_pairs[test_pairs["detector"].isin(["combined", BASELINE])]
    wide = scored.pivot_table(index=["event", "port"], columns="detector", values="detected", aggfunc="first")
    if wide.empty:
        return {"served": "baseline", "reason": "no test events", "event_ports": 0}
    flags, rule = wide["combined"].astype(bool), wide[BASELINE].astype(bool)
    flags_only, rule_only = int((flags & ~rule).sum()), int((~flags & rule).sum())
    p = float(binomtest(flags_only, flags_only + rule_only).pvalue) if flags_only + rule_only else 1.0
    passed = flags_only > rule_only and p < GATE_ALPHA
    return {
        "served": "detectors" if passed else "baseline", "event_ports": len(wide),
        "detected_by_detectors": int(flags.sum()), "detected_by_baseline": int(rule.sum()),
        "detectors_only": flags_only, "baseline_only": rule_only, "p_value": p, "alpha": GATE_ALPHA,
        "reason": ("the detectors caught more test events than the baseline" if passed else
                   "the detectors did not catch more test events than the baseline"),
    }


# ── pipeline ──────────────────────────────────────────────────────────────────


def run(panel: pd.DataFrame | None = None) -> Path:
    panel = common.daily_panel() if panel is None else panel
    s = scores(panel)
    all_runs = runs(flags(s))
    independent = independent_events()
    known = known_events()
    test, test_pairs = evaluate(all_runs, panel, independent, start=TEST_START)
    year, year_pairs = evaluate(all_runs, panel, independent, end=TEST_START - timedelta(days=1))
    listed, listed_pairs = evaluate(all_runs, panel, known)
    decision = gate(test_pairs)
    served_kinds = KINDS if decision["served"] == "detectors" else (BASELINE,)
    served = all_runs[all_runs["kind"].isin(served_kinds)].copy()
    served["explanation"] = [explain(r) for r in served.itertuples()]
    served["event"] = attach_events(served, independent + known)
    served["kind"] = served["kind"].replace({BASELINE: SERVED_BASELINE})
    out_dir = common.model_dir(NAME)
    served.to_parquet(out_dir / "anomalies.parquet", index=False)
    all_runs.to_parquet(out_dir / "runs.parquet", index=False)  # every kind, served or not, for EXP-05
    pairs = pd.concat([test_pairs.assign(period="test"), year_pairs.assign(period="2024"),
                       listed_pairs.assign(period="curated and PortWatch")], ignore_index=True)
    pairs.to_parquet(out_dir / "events.parquet", index=False)
    first, last = min(panel["date"]), max(panel["date"])
    dev_from, dev_to = DEVELOPMENT_DAYS
    episode_rule = (f"An alert episode is a detector's flagged days at one port (all four kinds together for "
                    f"the detectors combined), with runs fewer than {EPISODE_GAP_DAYS} quiet days apart merged; "
                    f"the threshold's are counted the same way. A week covers the CUSUM's re-alarms (at least "
                    f"4 days apart) and matches the 7 days after an event within which a flag counts for it.")
    (out_dir / "report.md").write_text(
        f"# Anomaly flags\n\n{first} to {last}, {panel['port'].nunique()} ports. Thresholds set on "
        f"{dev_from} to {dev_to} and not changed since. {episode_rule}\n\n"
        f"## Test: independent events starting from {TEST_START}\n\n{common.md_table(test)}\n\n"
        f"### Gate\n\nServed: {decision['served']} ({decision['reason']}). Of "
        f"{decision['event_ports']} test event-port pairs, only the detectors caught "
        f"{decision.get('detectors_only', 0)} and only the baseline {decision.get('baseline_only', 0)}; "
        f"exact paired test p = {decision.get('p_value', float('nan')):.3g}.\n\n"
        f"### Combined detector, by event kind\n\n{common.md_table(recall_by(test_pairs, 'kind'))}\n\n"
        f"### Combined detector, by severity\n\n{common.md_table(recall_by(test_pairs, 'severity'))}\n\n"
        f"### Combined detector, by confidence in the dates\n\n"
        f"{common.md_table(recall_by(test_pairs, 'confidence'))}\n\n"
        f"### By event\n\n{common.md_table(event_table(test_pairs))}\n\n"
        f"## 2024: independent events (the thresholds were set on {dev_from} to {dev_to})\n\n"
        f"{common.md_table(year)}\n\n### By event\n\n{common.md_table(event_table(year_pairs))}\n\n"
        f"## For comparison: the curated list and PortWatch's disruptions, whole period\n\n"
        f"{common.md_table(listed)}\n\n### By event\n\n{common.md_table(event_table(listed_pairs))}\n"
    )
    combined = test.set_index("detector").loc["combined"]
    base = test.set_index("detector").loc[BASELINE]
    n_events = test_pairs.loc[test_pairs["detector"] == "combined", "event"].nunique()
    detectors = ("causal robust z-score (trailing 56-day median and MAD) for queue surges, berth occupancy "
                 "against its 28-day median for activity drops, one-sided CUSUM for sustained build-ups and "
                 "for declines in berth occupancy")
    threshold = "ships waiting above the 95th percentile of the previous 365 days, and at least 2 ships"
    served_text = (f"{threshold} (the baseline)" if decision["served"] == "baseline" else detectors)
    card = {
        "version": VERSION,
        "method": f"Served: {served_text}. Also computed and scored: "
                  f"{detectors if decision['served'] == 'baseline' else threshold}.",
        "gate": decision,
        "served_kinds": [SERVED_BASELINE] if decision["served"] == "baseline" else list(KINDS),
        "thresholds": {"z": Z_FLAG, "min_excess_ships": MIN_EXCESS_SHIPS, "berth_drop_share": BERTH_DROP_SHARE,
                       "min_berth_level": MIN_BERTH_LEVEL, "cusum_k": CUSUM_K, "cusum_h": CUSUM_H},
        "thresholds_set_on": {"from": dev_from, "to": dev_to},
        "test_from": TEST_START,
        "data": common.panel_card(panel),
        "alert_episodes": {"gap_days": EPISODE_GAP_DAYS, "rule": episode_rule},
        "events": [{"name": e.name, "start": e.start, "end": e.end, "ports": list(e.ports), "source": e.source,
                    "kind": e.kind} for e in independent + known],
        "evaluation": test.to_dict("records"),
        "evaluation_2024": year.to_dict("records"),
        "evaluation_curated_and_portwatch": listed.to_dict("records"),
        "by_event": event_table(test_pairs).to_dict("records"),
        "summary": (
            f"Tested on {n_events} port disruptions from {TEST_START} on ({int(combined['event_ports'])} "
            f"event-port pairs), dated from sources other than AIS: the four detectors fired for "
            f"{int(combined['detected'])} pairs ({combined['recall']:.0%}, 95% interval "
            f"{combined['recall_lo']:.0%} to {combined['recall_hi']:.0%}) and a simple threshold, ships waiting "
            f"above the port's 95th percentile of the previous 365 days, for {int(base['detected'])} "
            f"({base['recall']:.0%}, {base['recall_lo']:.0%} to {base['recall_hi']:.0%}). Outside every listed "
            f"event the detectors raise {combined['episodes_per_port_year_outside_events']:.1f} alert episodes "
            f"per port per year and the threshold {base['episodes_per_port_year_outside_events']:.1f}. "
            + ("The detectors caught more events than the threshold, so they are served."
               if decision["served"] == "detectors"
               else "The detectors did not catch more events than the threshold, so the threshold's flags "
                    "are served.")
        ) if combined["event_ports"] else "No test events.",
        "caveats": [
            "Recall is measured on disruptions with public dates and ports; short fog and wind closures are "
            "listed in full only for the Sabine-Neches waterway and Lake Charles.",
            "Flags outside listed events are not necessarily false: they include unlisted closures and fog.",
            "The berth-activity decline detector was added after looking at the Key Bridge collapse in 2024.",
            "The gate was added after the first test run, in the form the project's rule for every model "
            "states. No threshold has changed since; version 1.1 only lets the scale skip missing days, which "
            "adds flags early in 2024 and changes none in the test period.",
        ],
    }
    common.write_card(NAME, card)
    return out_dir / "card.json"
