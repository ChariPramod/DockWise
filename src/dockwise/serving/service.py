"""Read-side queries over the current snapshot. The API and the advisor's tools both call these.

Every function returns plain JSON-ready values (dicts, lists, ISO dates, rounded
floats), names the data date it describes, and precomputes the comparisons users
ask for (change over 7 days, distance from normal) so that a language model never
has to do arithmetic: the advisor's grounding check accepts a number only if it
is a numeric field of some tool output (or is in the user's question).

Bad arguments (a date outside EARLIEST_DAY to LATEST_DAY, a start after its end,
a count below one, a ship length outside SHIP_LENGTH_M) raise `InvalidInput`.
"""

from __future__ import annotations

import math
from datetime import date, timedelta
from functools import lru_cache
from typing import Any

import numpy as np
import pandas as pd

from dockwise.nlp.ports import PortResolver
from dockwise.serving import snapshot as snap
from dockwise.serving.glossary import search as glossary_search

COUNT_DECIMALS = 1
HOUR_DECIMALS = 0
RECENT_WINDOW_DAYS = snap.RECENT_WINDOW_DAYS
INTERVAL_COVERAGE_PCT = 80  # forecasts publish p10 and p90
DEFAULT_HISTORY_DAYS = 90
MAX_HISTORY_DAYS = 1100
MAX_ANOMALIES = 500  # the most flagged periods one request returns
RECENT_ANOMALY_DAYS = 30  # "flagged recently" in a port's status: periods under way in the last 30 days
# A date outside these years is a typing error, not a period without data; inside them the
# window arithmetic (a start up to MAX_HISTORY_DAYS before an end) cannot overflow.
EARLIEST_DAY, LATEST_DAY = date(1900, 1, 1), date(2100, 12, 31)
# The shortest and longest ships a waiting-time estimate is asked for (the API and the tool agree).
SHIP_LENGTH_M = (20, 450)
QUEUE_SHIPS = 1  # a day "had a queue" when at least this many ships were waiting in some hour of it


class PortNotFound(LookupError):
    def __init__(self, query: str, candidates: tuple[str, ...] = ()):
        self.query, self.candidates = query, candidates
        hint = f"; did you mean one of: {', '.join(candidates)}" if candidates else ""
        super().__init__(f"no single port matches {query!r}{hint}")


class InvalidInput(ValueError):
    """An argument no answer can be given for: a date outside EARLIEST_DAY to LATEST_DAY, a start
    after its end, a count below one. The API answers 422; the advisor's tools return the message."""


def _check_day(name: str, day: date | None) -> None:
    if day is not None and not EARLIEST_DAY <= day <= LATEST_DAY:
        raise InvalidInput(f"{name} must be a date from {EARLIEST_DAY} to {LATEST_DAY}")


def _check_count(name: str, value: int | None) -> None:
    if value is not None and value < 1:
        raise InvalidInput(f"{name} must be at least 1")


def _num(value: Any, decimals: int = COUNT_DECIMALS) -> float | None:
    if value is None:
        return None
    try:
        value = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(value) or math.isinf(value):
        return None
    out = round(value, decimals)
    return 0.0 if out == 0 else out


def _text(value: Any) -> str | None:
    return value if isinstance(value, str) and value else None


def _current() -> snap.Snapshot:
    return snap.load()


def _resolver(s: snap.Snapshot) -> PortResolver:
    return _resolver_for(str(s.path))


@lru_cache(maxsize=2)
def _resolver_for(snapshot_path: str) -> PortResolver:
    return PortResolver(_current().ports.to_dict("records"))


def _port_row(s: snap.Snapshot, query: str) -> pd.Series:
    ports = s.ports
    hit = ports[(ports["slug"] == query) | (ports["name"] == query)]
    if len(hit) == 1:
        return hit.iloc[0]
    res = _resolver(s).resolve(query)
    if res.port is None:
        raise PortNotFound(query, tuple(_display(s, n) for n in res.candidates))
    return ports[ports["name"] == res.port].iloc[0]


def _display(s: snap.Snapshot, name: str) -> str:
    row = s.ports[s.ports["name"] == name]
    return str(row["display_name"].iloc[0]) if len(row) else name


def _freshness(s: snap.Snapshot, today: date | None = None) -> dict:
    today = today or date.today()
    age = (today - s.as_of).days
    return {
        "data_through": s.as_of.isoformat(),
        "days_old": age,
        "live": bool(s.manifest.get("live_feed")),
        "note": (
            "Live AIS feed connected." if s.manifest.get("live_feed") else
            f"Based on the NOAA AIS archive, which is published quarterly; the latest day available "
            f"here is {s.as_of.isoformat()} ({age} days ago). It describes that date, not today."
        ),
    }


def _table(s: snap.Snapshot, name: str) -> dict:
    """What the manifest says about one table: rows, available and, when it is empty, why."""
    return (s.manifest.get("tables") or {}).get(name) or {}


# A port monitored now but missing from the panel the models chose their ports on. No digits here either.
NOT_MODELLED = ("the models cover the ports that were busy enough over the year their ports were chosen on, and "
                "this is not one of them")


def _not_monitored(row: pd.Series) -> str:
    """Why a port is not monitored, as a clause without digits (no tool field would back them)."""
    if not bool(row.get("in_us_waters", True)):
        return "its recorded location is outside US waters"
    if pd.isna(row.get("mean_ships_present")):
        return "the AIS archive has no figures for it over the past year"
    least = "one ship" if snap.MONITOR_MIN_PRESENT == 1 else f"{snap.MONITOR_MIN_PRESENT:g} ships"
    return f"over the past year it averaged fewer than {least} at berth or waiting a day"


def _summary(s: snap.Snapshot, row: pd.Series) -> dict:
    normal_mean = row.get("normal_waiting_mean")
    waiting = row.get("waiting_now")
    monitored = bool(row["monitored"])
    vs_normal = None
    if pd.notna(waiting) and pd.notna(normal_mean) and normal_mean >= 0.5:
        vs_normal = _num(100.0 * (waiting - normal_mean) / normal_mean, 0)
    status = row.get("status")
    return {
        "port": row["display_name"],
        "key": row["name"],
        "slug": row["slug"],
        "locode": row["locode"] if isinstance(row["locode"], str) else None,
        "region": row["region"],
        "lat": _num(row["lat"], 4),
        "lon": _num(row["lon"], 4),
        "monitored": monitored,
        "date": s.as_of.isoformat(),
        "waiting": _num(waiting),
        "at_berth": _num(row.get("at_berth_now")),
        # only a monitored port has a status; snapshots published before that rule gave the rest "normal"
        "status": status if monitored and isinstance(status, str) else None,
        "waiting_7d_avg": _num(row.get("waiting_7d")),
        "change_vs_prior_7d": _num(row.get("change_7d")),
        "recent_window_days": RECENT_WINDOW_DAYS,
        "vs_normal_pct": vs_normal,
        "normal": {
            "waiting_median": _num(row.get("normal_waiting_p50")),
            "waiting_p75": _num(row.get("normal_waiting_p75")),
            "waiting_p90": _num(row.get("normal_waiting_p90")),
            "waiting_mean": _num(normal_mean),
            "at_berth_mean": _num(row.get("normal_at_berth_mean")),
            "window_days": snap.NORMAL_WINDOW_DAYS,
        },
        "quirk": row["quirk"] if isinstance(row.get("quirk"), str) else None,
    }


# ── public queries ────────────────────────────────────────────────────────────


def meta() -> dict:
    s = _current()
    return {**s.manifest, "freshness": _freshness(s)}


def list_ports(monitored_only: bool = True, region: str | None = None) -> dict:
    s = _current()
    ports = s.ports
    if monitored_only:
        ports = ports[ports["monitored"]]
    if region:
        ports = ports[ports["region"].str.lower() == region.lower()]
    rows = [_summary(s, r) for _, r in ports.sort_values("display_name").iterrows()]
    return {"as_of": s.as_of.isoformat(), "count": len(rows), "ports": rows, "freshness": _freshness(s)}


def port_status(port: str) -> dict:
    s = _current()
    row = _port_row(s, port)
    out = _summary(s, row)
    out["freshness"] = _freshness(s)
    since = s.as_of - timedelta(days=RECENT_ANOMALY_DAYS)
    out["recent_anomalies"] = anomalies(port=row["name"], since=since, limit=5)["items"]
    if not row["monitored"]:
        has = ("It has no daily figures, status, forecast or waiting-time estimate."
               if pd.isna(row.get("mean_ships_present")) else
               "Its daily figures are shown, but it has no status, forecast or waiting-time estimate.")
        out["note"] = f"{row['display_name']} is not monitored: {_not_monitored(row)}. {has}"
    return out


def queue_history(port: str, start: date | None = None, end: date | None = None,
                  days: int | None = None) -> dict:
    """Daily figures for one port from `start` (or `days` back from `end`) to `end` (at most the data date).

    `days_with_queue` counts the days on which at least one ship was waiting in some hour.
    """
    s = _current()
    row = _port_row(s, port)
    _check_day("start", start)
    _check_day("end", end)
    _check_count("days", days)
    end = min(end or s.as_of, s.as_of)
    if start is None:
        start = end - timedelta(days=min(days or DEFAULT_HISTORY_DAYS, MAX_HISTORY_DAYS) - 1)
    if start > end:
        raise InvalidInput(f"start ({start}) is after end ({end}; the data runs to {s.as_of})")
    q = s.queue[(s.queue["port"] == row["name"]) & (s.queue["date"] >= start) & (s.queue["date"] <= end)]
    q = q.sort_values("date")
    series = [
        {
            "date": d.isoformat(),
            "waiting": _num(w),
            "waiting_max": _num(wm),
            "waiting_cargo": _num(wc),
            "waiting_container": _num(wk),
            "waiting_tanker": _num(wt),
            "at_berth": _num(b),
            "berth_arrivals": _num(a, 0),
            "wait_hours_mean": _num(h, HOUR_DECIMALS),
        }
        for d, w, wm, wc, wk, wt, b, a, h in zip(
            q["date"], q["waiting_mean"], q["waiting_max"], q["waiting_cargo_mean"],
            q.get("waiting_container_mean", pd.Series(np.nan, index=q.index)), q["waiting_tanker_mean"],
            q["at_berth_mean"], q.get("berth_arrivals", pd.Series(np.nan, index=q.index)),
            q.get("wait_hours_mean", pd.Series(np.nan, index=q.index)), strict=True,
        )
    ]
    stats = {}
    counted = q[q["waiting_mean"].notna()]  # a port the archive does not cover has no figure, not zero
    if len(counted):
        peak = counted.loc[counted["waiting_mean"].idxmax()]
        stats = {
            "days": len(counted),
            "waiting_avg": _num(counted["waiting_mean"].mean()),
            "waiting_peak": _num(peak["waiting_mean"]),
            "waiting_peak_date": peak["date"].isoformat(),
            "at_berth_avg": _num(counted["at_berth_mean"].mean()),
            "days_with_queue": int((counted["waiting_max"] >= QUEUE_SHIPS).sum()),
        }
    return {"port": row["display_name"], "key": row["name"], "start": start.isoformat(), "end": end.isoformat(),
            "stats": stats, "series": series, "freshness": _freshness(s)}


def _model_spans(f: pd.DataFrame) -> str:
    """The method behind each run of horizons, e.g. "baseline:persistence (day 1); baseline:ar1 (days 2-14)".

    The gate chooses per horizon, so one name for the whole forecast would mislabel the rest.
    """
    runs: list[list] = []
    for h, m in zip(f["horizon"].astype(int), f["model"].astype(str), strict=True):
        if runs and runs[-1][0] == m and runs[-1][2] == h - 1:
            runs[-1][2] = h
        else:
            runs.append([m, h, h])
    if len(runs) == 1:
        return runs[0][0]
    return "; ".join(f"{m} (day {a})" if a == b else f"{m} (days {a}-{b})" for m, a, b in runs)


def forecast(port: str) -> dict:
    """The forecast issued on the data date. One issued on any other day is not served as this one."""
    s = _current()
    row = _port_row(s, port)
    out = {"port": row["display_name"], "key": row["name"], "origin": s.as_of.isoformat(),
           "available": False, "horizons": [], "freshness": _freshness(s)}
    f = s.forecasts
    if not row["monitored"]:
        out["reason"] = f"this port is not monitored: {_not_monitored(row)}"
        return out
    if f.empty:
        out["reason"] = _table(s, "forecasts").get("reason") or "no forecast is published for this port"
        return out
    f = f[f["port"] == row["name"]]
    if "origin" in f.columns:
        f = f[f["origin"] == s.as_of]
    f = f.sort_values("horizon")
    if f.empty:
        out["reason"] = (NOT_MODELLED if not s.forecasts["port"].eq(row["name"]).any()
                         else "no forecast from the data date is published for this port")
        return out
    out.update(available=True, model=_model_spans(f), target="ships waiting (daily mean)",
               interval={"coverage_pct": INTERVAL_COVERAGE_PCT, "lower": "p10", "upper": "p90"})
    out["horizons"] = [
        {"date": d.isoformat(), "horizon_days": int(h), "p10": _num(lo), "p50": _num(mid), "p90": _num(hi),
         "model": str(m)}
        for d, h, lo, mid, hi, m in zip(f["date"], f["horizon"], f["p10"], f["p50"], f["p90"], f["model"],
                                        strict=True)
    ]
    today = row.get("waiting_now")
    week = f[f["horizon"] == min(7, int(f["horizon"].max()))]
    if len(week) and pd.notna(today):
        p50 = float(week["p50"].iloc[0])
        delta = p50 - float(today)
        direction = "rising" if delta >= 0.5 else "falling" if delta <= -0.5 else "about flat"
        out["summary"] = {"horizon_days": int(week["horizon"].iloc[0]), "p50": _num(p50),
                          "waiting_on_origin": _num(today), "change_vs_today": _num(delta),
                          "direction": direction}
    card = s.models.get("queue_forecast", {})
    if card:
        # The gate decides per port-size group: pass on, unchanged, the accuracy of the group this
        # port's forecast was served in. A forecast without a group has the card's whole table.
        accuracy = card.get("serving_accuracy") or {}
        group = str(f["size_group"].iloc[0]) if "size_group" in f.columns else None
        if group is None:
            out["accuracy"] = accuracy
        elif group in accuracy:
            out["accuracy"] = accuracy[group]
        if group:
            out["size_group"] = group
    return out


REMAINING_HORIZON_HOURS = 24
# The size assumed when a question gives none: the middle cargo ship in the episode table is 199 m
# long, the middle tanker 183 m.
TYPICAL_LENGTH_M = 200.0


def _waiting_now(s: snap.Snapshot, key: str, vessel_class: str) -> dict | None:
    """Ships of the class waiting at the port in the last observed hour, with the remaining-wait
    estimate: how long they have waited, and how many are expected to reach a berth within a day.
    The expectation covers the ships the model can judge; `ships_without_estimate` have waited
    longer than the waits it learned from, or are waiting again after a berth. When it can judge
    none of them the expected figures are None."""
    v = s.vessels
    if v.empty or "p_berth_24h" not in v.columns:
        return None
    here = v[(v["port"] == key) & (v["state"] == "waiting") & (v["vessel_class"] == vessel_class)
             & v["waited_hours"].notna()]
    judged = here[here["p_berth_24h"].notna()]
    if here.empty:
        return None
    return {"ships": len(here), "ships_without_estimate": len(here) - len(judged),
            "median_hours_waited": _num(here["waited_hours"].median(), 0),
            "expected_to_berth": _num(judged["p_berth_24h"].sum(), 1) if len(judged) else None,
            "share_expected_to_berth": _num(judged["p_berth_24h"].mean(), 2) if len(judged) else None,
            "horizon_hours": REMAINING_HORIZON_HOURS}


def wait_estimate(port: str, vessel_class: str = "cargo", length_m: float | None = None) -> dict:
    """The waiting-time estimate for a ship arriving the day after the data date (`arrival_date`),
    the day the model's grid is computed for. A port that is not monitored, or that the model was not
    trained on, gets none. With no `length_m` the estimate is for a ship of typical size, and
    `length_assumed` says so."""
    s = _current()
    row = _port_row(s, port)
    if length_m is not None and not (math.isfinite(length_m) and SHIP_LENGTH_M[0] <= length_m <= SHIP_LENGTH_M[1]):
        raise InvalidInput(f"length_m must be from {SHIP_LENGTH_M[0]} to {SHIP_LENGTH_M[1]} metres")
    vessel_class = (vessel_class or "cargo").lower()
    if vessel_class not in {"cargo", "tanker"}:
        vessel_class = "tanker" if vessel_class in {"lng", "lpg", "chemical", "oil", "product"} else "cargo"
    out = {"port": row["display_name"], "key": row["name"], "vessel_class": vessel_class,
           "length_m": _num(length_m, 0), "as_of": s.as_of.isoformat(),
           "arrival_date": (s.as_of + timedelta(days=1)).isoformat(), "available": False,
           "freshness": _freshness(s)}
    if not row["monitored"]:
        out["reason"] = f"this port is not monitored: {_not_monitored(row)}"
        return out
    now = _waiting_now(s, row["name"], vessel_class)
    if now:
        out["waiting_now"] = now
    g = s.wait_grid
    if "as_of" in g.columns:  # a grid that records its data date must describe this one
        g = g[pd.to_datetime(g["as_of"]).dt.date == s.as_of]
    if g.empty:
        out["reason"] = _table(s, "wait_grid").get("reason") or "waiting-time model not published yet"
        return out
    g = g[g["port"] == row["name"]]
    if g.empty:
        out["reason"] = NOT_MODELLED
        return out
    g = g[g["vessel_class"] == vessel_class]
    if g.empty:
        out["reason"] = f"too few {vessel_class} calls at this port to estimate a wait"
        return out
    wanted = TYPICAL_LENGTH_M if length_m is None else float(length_m)
    r = g.iloc[int((g["length_m"] - wanted).abs().argmin())]
    out.update(
        available=True,
        basis=str(r.get("basis", "model")),
        length_m=_num(r.get("length_m"), 0),
        length_assumed=length_m is None,
        probability_of_waiting=_num(r["p_wait"], 2),
        wait_hours_p50=_num(r["wait_hours_p50"], HOUR_DECIMALS),
        wait_hours_p90=_num(r["wait_hours_p90"], HOUR_DECIMALS),
        typical_wait_if_waiting_hours=_num(r.get("wait_hours_if_wait_p50"), HOUR_DECIMALS),
        n_history=int(r.get("n_history", 0) or 0),
        queue_now=_num(row.get("waiting_now")),
    )
    return out


def vessels(port: str | None = None, state: str | None = None) -> dict:
    """Ships waiting, idle (waiting for over 30 days, so not counted in the queue) or at berth in
    the last observed hour. `available` is false, with a `reason`,
    when the snapshot has no ship list for its data date: that says nothing about how many ships
    were there, so it is never reported as a count of zero."""
    s = _current()
    v = s.vessels
    key = None
    if port:
        key = _port_row(s, port)["name"]
    available = bool(_table(s, "vessels").get("available", not v.empty)) and not v.empty
    if not available:
        return {"available": False, "reason": _table(s, "vessels").get("reason")
                or "no ship positions are published for this data date", "as_of_hour": None, "count": 0,
                "port": _display(s, key) if key else None, "items": [], "freshness": _freshness(s)}
    if key:
        v = v[v["port"] == key]
    if state:
        v = v[v["state"] == state]
    hour = str(v["hour"].max()) if not v.empty else None
    items = [] if v.empty else [
        {"mmsi": int(r.mmsi), "name": r.vessel_name if isinstance(r.vessel_name, str) else None,
         "class": r.vessel_class, "length_m": _num(r.length_m, 0), "state": r.state,
         "port": _display(s, r.port), "lat": _num(r.lat, 4), "lon": _num(r.lon, 4),
         # remaining-wait estimate, for waiting ships when the model describes this data date
         "waited_hours": _num(getattr(r, "waited_hours", None), 0),
         "p_berth_24h": _num(getattr(r, "p_berth_24h", None), 2),
         "hours_to_even": _num(getattr(r, "hours_to_even", None), 0),
         "no_estimate_reason": _text(getattr(r, "no_estimate_reason", None))}
        for r in v.itertuples()
    ]
    return {"available": True, "as_of_hour": hour, "count": len(items), "port": _display(s, key) if key else None,
            "items": items, "freshness": _freshness(s)}


def _region(s: snap.Snapshot, region: str) -> str:
    """The region as the ports table writes it, whatever the case it was typed in."""
    known = sorted(s.ports["region"].dropna().unique())
    for name in known:
        if name.lower() == region.strip().lower():
            return name
    raise InvalidInput(f"region must be one of: {', '.join(known)}")


def _day(value: object) -> date | None:
    return value if isinstance(value, date) and pd.notna(value) else None


def anomalies(port: str | None = None, since: date | None = None, limit: int = 50,
              region: str | None = None, offset: int = 0) -> dict:
    """Flagged periods (runs of consecutive flagged days), newest first by first day.

    Each has its first and last day (`date`, `end_date`), its length in `days`, and the peak day
    (`peak_date`) that `observed` and `expected` describe; `peak_date` is null when a snapshot
    does not record it for a run of several days. `since` keeps the periods still under way on or
    after it, including those that began earlier. Nothing that begins after the data date is shown.
    `port` is the display name of the port asked about (null when none was). `region` keeps one
    region's ports. `total` counts every period that fits, `count` those in this answer: at most
    `limit` of them, after the first `offset`.
    """
    s = _current()
    _check_day("since", since)
    _check_count("limit", limit)
    if offset < 0:
        raise InvalidInput("offset must be at least 0")
    area = _region(s, region) if region else None
    row = _port_row(s, port) if port else None
    shown = row["display_name"] if row is not None else None
    a = s.anomalies
    if a.empty:
        return {"count": 0, "total": 0, "items": [], "available": False, "port": shown, "region": area,
                "freshness": _freshness(s)}
    a = a[a["date"] <= s.as_of]
    if area:
        a = a[a["port"].isin(s.ports.loc[s.ports["region"] == area, "name"])]
    if row is not None:
        a = a[a["port"] == row["name"]]
    if since:
        ends = a["end_date"].where(a["end_date"].notna(), a["date"]) if "end_date" in a.columns else a["date"]
        a = a[ends >= since]
    total = len(a)
    # the port and the kind settle ties, so that pages neither repeat nor skip a period
    a = a.sort_values(["date", "score", "port", "kind"], ascending=[False, False, True, True])
    a = a.iloc[offset:offset + min(limit, MAX_ANOMALIES)]
    items = []
    for r in a.to_dict("records"):
        start, end = r["date"], _day(r.get("end_date")) or r["date"]
        days = int(r["days"]) if pd.notna(r.get("days")) else (end - start).days + 1
        peak = _day(r.get("peak_date")) or (start if days == 1 else None)
        items.append({
            "port": _display(s, r["port"]), "key": r["port"], "date": start.isoformat(),
            "end_date": end.isoformat(), "peak_date": peak.isoformat() if peak else None, "days": days,
            "kind": r["kind"], "score": _num(r.get("score"), 1), "observed": _num(r.get("observed")),
            "expected": _num(r.get("expected")),
            "explanation": r["explanation"] if isinstance(r.get("explanation"), str) else "",
            "event": r.get("event") if isinstance(r.get("event"), str) else None,
        })
    return {"count": len(items), "total": total, "items": items, "available": True, "port": shown, "region": area,
            "freshness": _freshness(s)}


def compare(ports: list[str]) -> dict:
    s = _current()
    rows, missing = [], []
    for p in ports:
        try:
            row = _port_row(s, p)
        except PortNotFound as exc:
            missing.append({"query": p, "candidates": list(exc.candidates)})
            continue
        item = _summary(s, row)
        fc = forecast(row["name"])
        item["forecast_7d_p50"] = fc.get("summary", {}).get("p50")
        item["forecast_direction"] = fc.get("summary", {}).get("direction")
        item["forecast_horizon_days"] = fc.get("summary", {}).get("horizon_days")
        wait = wait_estimate(row["name"])
        item["wait_hours_p50"] = wait.get("wait_hours_p50")
        item["probability_of_waiting"] = wait.get("probability_of_waiting")
        rows.append(item)
    best = min((r for r in rows if r["waiting"] is not None), key=lambda r: r["waiting"], default=None)
    return {"as_of": s.as_of.isoformat(), "ports": rows, "least_waiting": best["port"] if best else None,
            "not_found": missing, "freshness": _freshness(s)}


def rank(region: str | None = None, metric: str = "waiting", n: int = 10, ascending: bool = False) -> dict:
    """Monitored ports ordered by a current metric: waiting, at_berth, vs_normal_pct or change_vs_prior_7d."""
    listed = list_ports(monitored_only=True, region=region)["ports"]
    if metric not in {"waiting", "at_berth", "vs_normal_pct", "change_vs_prior_7d"}:
        metric = "waiting"
    usable = [p for p in listed if p.get(metric) is not None]
    usable.sort(key=lambda p: p[metric], reverse=not ascending)
    s = _current()
    top = [{"port": p["port"], metric: p[metric], "waiting": p["waiting"], "status": p["status"]}
           for p in usable[: max(1, min(n, 50))]]
    return {"metric": metric, "region": region, "as_of": s.as_of.isoformat(), "count": len(top), "ports": top,
            "freshness": _freshness(s)}


def models() -> dict:
    return _current().models


def validation() -> dict:
    s = _current()
    v = s.validation
    if v.empty:
        return {"available": False, "series": [], "freshness": _freshness(s)}
    cols = [c for c in v.columns if c in {"date", "port", "segment", "bts_awaiting_berth", "waiting_cargo_mean",
                                          "waiting_large_cargo_mean", "waiting_container_mean"}]
    out = v[cols].sort_values(["port", "date"])
    series = [{k: (val.isoformat() if isinstance(val, date) else _num(val) if isinstance(val, float) else val)
               for k, val in rec.items()} for rec in out.to_dict("records")]
    card = s.models.get("labels", {})
    return {"available": True, "series": series, "agreement": card.get("agreement", []),
            "freshness": _freshness(s)}


def explain(topic: str) -> dict:
    return {"topic": topic, "matches": glossary_search(topic)}
