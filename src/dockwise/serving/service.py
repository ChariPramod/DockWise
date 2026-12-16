"""Read-side queries over the current snapshot. The API and the advisor's tools both call these.

Every function returns plain JSON-ready values (dicts, lists, ISO dates, rounded
floats), names the data date it describes, and precomputes the comparisons users
ask for (change over 7 days, distance from normal) so that a language model never
has to do arithmetic: the advisor's grounding check accepts a number only if it
appears in some tool output.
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


class PortNotFound(LookupError):
    def __init__(self, query: str, candidates: tuple[str, ...] = ()):
        self.query, self.candidates = query, candidates
        hint = f"; did you mean one of: {', '.join(candidates)}" if candidates else ""
        super().__init__(f"no single port matches {query!r}{hint}")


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


def _summary(s: snap.Snapshot, row: pd.Series) -> dict:
    normal_mean = row.get("normal_waiting_mean")
    waiting = row.get("waiting_now")
    vs_normal = None
    if pd.notna(waiting) and pd.notna(normal_mean) and normal_mean >= 0.5:
        vs_normal = _num(100.0 * (waiting - normal_mean) / normal_mean, 0)
    return {
        "port": row["display_name"],
        "key": row["name"],
        "slug": row["slug"],
        "locode": row["locode"] if isinstance(row["locode"], str) else None,
        "region": row["region"],
        "lat": _num(row["lat"], 4),
        "lon": _num(row["lon"], 4),
        "monitored": bool(row["monitored"]),
        "date": s.as_of.isoformat(),
        "waiting": _num(waiting),
        "at_berth": _num(row.get("at_berth_now")),
        "status": row.get("status"),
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
    out["recent_anomalies"] = anomalies(port=row["name"], since=s.as_of - timedelta(days=30), limit=5)["items"]
    if not row["monitored"]:
        out["note"] = (
            f"{row['display_name']} averages fewer than {snap.MONITOR_MIN_PRESENT:g} ships present a day, "
            "so it is not monitored; figures are shown but no status, forecast or wait estimate."
        )
    return out


def queue_history(port: str, start: date | None = None, end: date | None = None,
                  days: int | None = None) -> dict:
    s = _current()
    row = _port_row(s, port)
    end = min(end or s.as_of, s.as_of)
    if start is None:
        start = end - timedelta(days=min(days or DEFAULT_HISTORY_DAYS, MAX_HISTORY_DAYS) - 1)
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
    if len(q):
        peak = q.loc[q["waiting_mean"].idxmax()]
        stats = {
            "days": len(q),
            "waiting_avg": _num(q["waiting_mean"].mean()),
            "waiting_peak": _num(peak["waiting_mean"]),
            "waiting_peak_date": peak["date"].isoformat(),
            "at_berth_avg": _num(q["at_berth_mean"].mean()),
            "days_with_queue": int((q["waiting_mean"] >= 1).sum()),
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
    s = _current()
    row = _port_row(s, port)
    out = {"port": row["display_name"], "key": row["name"], "origin": s.as_of.isoformat(),
           "available": False, "horizons": [], "freshness": _freshness(s)}
    f = s.forecasts
    if f.empty or not row["monitored"]:
        out["reason"] = "no forecast is published for this port" if row["monitored"] else "port not monitored"
        return out
    f = f[f["port"] == row["name"]].sort_values("horizon")
    if f.empty:
        out["reason"] = "no forecast is published for this port"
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
        # the gate decides per port-size group; show the backtest of the group this port is in
        accuracy = card.get("serving_accuracy", {})
        group = str(f["size_group"].iloc[0]) if "size_group" in f.columns else None
        out["accuracy"] = accuracy.get(group, accuracy) if group else accuracy
        if group:
            out["size_group"] = group
    return out


REMAINING_HORIZON_HOURS = 24


def _waiting_now(s: snap.Snapshot, key: str, vessel_class: str) -> dict | None:
    """Ships of the class waiting at the port in the last observed hour, with the remaining-wait
    estimate: how long they have waited, and how many are expected to reach a berth within a day."""
    v = s.vessels
    if v.empty or "p_berth_24h" not in v.columns:
        return None
    here = v[(v["port"] == key) & (v["state"] == "waiting") & (v["vessel_class"] == vessel_class)
             & v["p_berth_24h"].notna()]
    if here.empty:
        return None
    return {"ships": len(here), "median_hours_waited": _num(here["waited_hours"].median(), 0),
            "expected_to_berth": _num(here["p_berth_24h"].sum(), 1),
            "share_expected_to_berth": _num(here["p_berth_24h"].mean(), 2),
            "horizon_hours": REMAINING_HORIZON_HOURS}


def wait_estimate(port: str, vessel_class: str = "cargo", length_m: float | None = None) -> dict:
    s = _current()
    row = _port_row(s, port)
    vessel_class = vessel_class.lower()
    if vessel_class not in {"cargo", "tanker"}:
        vessel_class = "tanker" if vessel_class in {"lng", "lpg", "chemical", "oil", "product"} else "cargo"
    out = {"port": row["display_name"], "key": row["name"], "vessel_class": vessel_class,
           "length_m": _num(length_m, 0), "as_of": s.as_of.isoformat(), "available": False,
           "freshness": _freshness(s)}
    now = _waiting_now(s, row["name"], vessel_class)
    if now:
        out["waiting_now"] = now
    g = s.wait_grid
    if g.empty:
        out["reason"] = "waiting-time model not published yet"
        return out
    g = g[(g["port"] == row["name"]) & (g["vessel_class"] == vessel_class)]
    if g.empty:
        out["reason"] = f"too few {vessel_class} calls at this port to estimate a wait"
        return out
    if length_m is not None and g["length_m"].notna().any():
        g = g.iloc[[int((g["length_m"] - float(length_m)).abs().argmin())]]
    else:
        g = g.iloc[[len(g) // 2]]
    r = g.iloc[0]
    out.update(
        available=True,
        basis=str(r.get("basis", "model")),
        length_m=_num(r.get("length_m"), 0),
        probability_of_waiting=_num(r["p_wait"], 2),
        wait_hours_p50=_num(r["wait_hours_p50"], HOUR_DECIMALS),
        wait_hours_p90=_num(r["wait_hours_p90"], HOUR_DECIMALS),
        typical_wait_if_waiting_hours=_num(r.get("wait_hours_if_wait_p50"), HOUR_DECIMALS),
        n_history=int(r.get("n_history", 0) or 0),
        queue_now=_num(row.get("waiting_now")),
    )
    return out


def vessels(port: str | None = None, state: str | None = None) -> dict:
    s = _current()
    v = s.vessels
    key = None
    if port:
        key = _port_row(s, port)["name"]
        v = v[v["port"] == key] if not v.empty else v
    if state and not v.empty:
        v = v[v["state"] == state]
    hour = str(v["hour"].max()) if not v.empty else None
    items = [] if v.empty else [
        {"mmsi": int(r.mmsi), "name": r.vessel_name if isinstance(r.vessel_name, str) else None,
         "class": r.vessel_class, "length_m": _num(r.length_m, 0), "state": r.state,
         "port": _display(s, r.port), "lat": _num(r.lat, 4), "lon": _num(r.lon, 4),
         # remaining-wait estimate, for waiting ships when the model describes this data date
         "waited_hours": _num(getattr(r, "waited_hours", None), 0),
         "p_berth_24h": _num(getattr(r, "p_berth_24h", None), 2),
         "hours_to_even": _num(getattr(r, "hours_to_even", None), 0)}
        for r in v.itertuples()
    ]
    return {"as_of_hour": hour, "count": len(items), "port": _display(s, key) if key else None,
            "items": items, "freshness": _freshness(s)}


def anomalies(port: str | None = None, since: date | None = None, limit: int = 50) -> dict:
    s = _current()
    a = s.anomalies
    if a.empty:
        return {"count": 0, "items": [], "available": False, "freshness": _freshness(s)}
    if port:
        a = a[a["port"] == _port_row(s, port)["name"]]
    if since:
        a = a[a["date"] >= since]
    a = a.sort_values(["date", "score"], ascending=[False, False]).head(limit)
    items = [
        {"port": _display(s, r.port), "key": r.port, "date": r.date.isoformat(), "kind": r.kind,
         "score": _num(r.score, 1), "observed": _num(r.observed), "expected": _num(r.expected),
         "explanation": r.explanation, "event": r.event if isinstance(r.event, str) else None}
        for r in a.itertuples()
    ]
    return {"count": len(items), "items": items, "available": True, "freshness": _freshness(s)}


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
    return {"metric": metric, "region": region, "as_of": s.as_of.isoformat(),
            "ports": [{"port": p["port"], metric: p[metric], "waiting": p["waiting"], "status": p["status"]}
                      for p in usable[: max(1, min(n, 50))]],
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
