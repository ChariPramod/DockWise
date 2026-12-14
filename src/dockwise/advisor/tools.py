"""The advisor's tools: JSON-schema specs plus one executor, shared by every model provider.

Each tool is a thin, token-conscious wrapper over `dockwise.serving.service`.
Long series are summarised (weekly means plus the last two weeks) so a 90-day
history costs a few hundred tokens instead of a few thousand.

Errors are returned as data ({"error": ..., "candidates": [...]}) rather than
raised, so a model can recover, for example by asking which Portland was meant.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Callable
from datetime import date
from typing import Any

import pandas as pd

from dockwise.serving import service
from dockwise.serving.service import PortNotFound

logger = logging.getLogger(__name__)

PORT_ARG = {"type": "string", "description": "Port name, nickname, UN/LOCODE or slug, e.g. 'Savannah', 'LA/LB', 'USHOU'."}

SPECS: list[dict[str, Any]] = [
    {
        "name": "get_port_status",
        "description": "Latest daily figures for one port: ships waiting and at berth on the data date, "
                       "status against the port's previous year, 7-day average and change, recent anomalies.",
        "input_schema": {"type": "object", "properties": {"port": PORT_ARG}, "required": ["port"],
                         "additionalProperties": False},
    },
    {
        "name": "get_queue_history",
        "description": "Past daily ships-waiting and at-berth figures for one port, summarised: period stats, "
                       "peak and its date, weekly averages and the last 14 days. Use for trends and past periods.",
        "input_schema": {"type": "object", "properties": {
            "port": PORT_ARG,
            "days": {"type": "integer", "minimum": 7, "maximum": 1100,
                     "description": "Days back from the data date (default 90)."},
            "start": {"type": "string", "description": "Optional start date YYYY-MM-DD."},
            "end": {"type": "string", "description": "Optional end date YYYY-MM-DD."}},
            "required": ["port"], "additionalProperties": False},
    },
    {
        "name": "get_forecast",
        "description": "Forecast of ships waiting at one port for 1-14 days after the data date: median (p50) "
                       "and 80% interval (p10-p90) per day, a 7-day summary and the model's backtest accuracy.",
        "input_schema": {"type": "object", "properties": {"port": PORT_ARG}, "required": ["port"],
                         "additionalProperties": False},
    },
    {
        "name": "get_wait_estimate",
        "description": "Estimated waiting time for a ship arriving at a port on the data date: probability of "
                       "waiting, median and 90th-percentile hours, by vessel class and length; and, for ships "
                       "of that class already waiting there, how long they have waited and how many are "
                       "expected to reach a berth within 24 hours.",
        "input_schema": {"type": "object", "properties": {
            "port": PORT_ARG,
            "vessel_class": {"type": "string", "enum": ["cargo", "tanker"],
                             "description": "cargo (container, bulk, general, car carrier) or tanker."},
            "length_m": {"type": "number", "minimum": 20, "maximum": 450,
                         "description": "Ship length in metres, if known."}},
            "required": ["port"], "additionalProperties": False},
    },
    {
        "name": "compare_ports",
        "description": "Side-by-side current figures, 7-day forecast and typical wait for 2-8 ports.",
        "input_schema": {"type": "object", "properties": {
            "ports": {"type": "array", "items": PORT_ARG, "minItems": 2, "maxItems": 8}},
            "required": ["ports"], "additionalProperties": False},
    },
    {
        "name": "rank_ports",
        "description": "Monitored ports ordered by a current measure, optionally within a region.",
        "input_schema": {"type": "object", "properties": {
            "metric": {"type": "string", "enum": ["waiting", "at_berth", "vs_normal_pct", "change_vs_prior_7d"]},
            "region": {"type": "string", "enum": ["West Coast", "East Coast", "Gulf Coast", "Great Lakes",
                                                   "Alaska", "Hawaii"]},
            "n": {"type": "integer", "minimum": 1, "maximum": 20},
            "ascending": {"type": "boolean", "description": "true for the least congested first."}},
            "required": [], "additionalProperties": False},
    },
    {
        "name": "get_anomalies",
        "description": "Flagged unusual port-days (queue surges, berth-activity collapses), newest first, "
                       "with the documented event they coincide with when known.",
        "input_schema": {"type": "object", "properties": {
            "port": PORT_ARG,
            "since": {"type": "string", "description": "Only flags on or after this date, YYYY-MM-DD."},
            "limit": {"type": "integer", "minimum": 1, "maximum": 50}},
            "required": [], "additionalProperties": False},
    },
    {
        "name": "list_ports",
        "description": "Ports covered, with their region and current status. Monitored ports only by default.",
        "input_schema": {"type": "object", "properties": {
            "region": {"type": "string", "enum": ["West Coast", "East Coast", "Gulf Coast", "Great Lakes",
                                                   "Alaska", "Hawaii"]},
            "include_unmonitored": {"type": "boolean"}},
            "required": [], "additionalProperties": False},
    },
    {
        "name": "explain_method",
        "description": "Definitions and method notes: how waiting, berths, waiting time, status, forecasts, "
                       "anomalies and validation work, data sources, freshness and known limitations.",
        "input_schema": {"type": "object", "properties": {
            "topic": {"type": "string", "description": "What to explain, in a few words."}},
            "required": ["topic"], "additionalProperties": False},
    },
    {
        "name": "get_model_quality",
        "description": "How accurate the figures are: agreement of the counts with official BTS data, and "
                       "backtest accuracy of forecasts, waiting-time estimates and anomaly flags.",
        "input_schema": {"type": "object", "properties": {}, "required": [], "additionalProperties": False},
    },
]

NAMES = tuple(spec["name"] for spec in SPECS)


def _parse_date(value: Any) -> date | None:
    if not value:
        return None
    return date.fromisoformat(str(value)[:10])


def _compact_history(out: dict) -> dict:
    series = out.pop("series", [])
    if series:
        frame = pd.DataFrame(series)
        frame["date"] = pd.to_datetime(frame["date"])
        weekly = frame.set_index("date")[["waiting", "at_berth"]].resample("W-SUN").mean().round(1)
        out["weekly"] = [{"week_ending": d.date().isoformat(), "waiting": w, "at_berth": b}
                         for d, w, b in zip(weekly.index, weekly["waiting"], weekly["at_berth"], strict=True)]
        out["last_14_days"] = [{"date": r["date"], "waiting": r["waiting"], "at_berth": r["at_berth"]}
                               for r in series[-14:]]
    return out


def _compact_ports(out: dict) -> dict:
    out["ports"] = [{"port": p["port"], "region": p["region"], "status": p["status"], "waiting": p["waiting"],
                     "at_berth": p["at_berth"]} for p in out["ports"]]
    return out


def _model_quality() -> dict:
    cards = service.models()
    keep = ("version", "trained_through", "summary", "serving_accuracy", "agreement", "gate", "limitations")
    return {name: {k: v for k, v in card.items() if k in keep} for name, card in cards.items()}


HANDLERS: dict[str, Callable[..., dict]] = {
    "get_port_status": lambda port: service.port_status(port),
    "get_queue_history": lambda port, days=None, start=None, end=None: _compact_history(
        service.queue_history(port, start=_parse_date(start), end=_parse_date(end), days=days)),
    "get_forecast": lambda port: service.forecast(port),
    "get_wait_estimate": lambda port, vessel_class="cargo", length_m=None: service.wait_estimate(
        port, vessel_class=vessel_class, length_m=length_m),
    "compare_ports": lambda ports: service.compare(list(ports)),
    "rank_ports": lambda metric="waiting", region=None, n=10, ascending=False: service.rank(
        region=region, metric=metric, n=n, ascending=ascending),
    "get_anomalies": lambda port=None, since=None, limit=10: service.anomalies(
        port=port, since=_parse_date(since), limit=limit),
    "list_ports": lambda region=None, include_unmonitored=False: _compact_ports(
        service.list_ports(monitored_only=not include_unmonitored, region=region)),
    "explain_method": lambda topic: service.explain(topic),
    "get_model_quality": lambda: _model_quality(),
}


def execute(name: str, args: dict | None) -> tuple[dict, bool]:
    """Run one tool. Returns (result, ok). Never raises for bad input."""
    if name not in HANDLERS:
        return {"error": f"unknown tool {name!r}", "known_tools": list(NAMES)}, False
    try:
        return HANDLERS[name](**(args or {})), True
    except PortNotFound as exc:
        return {"error": str(exc), "candidates": list(exc.candidates)}, False
    except (TypeError, ValueError) as exc:
        return {"error": f"bad arguments for {name}: {exc}"}, False
    except FileNotFoundError as exc:
        return {"error": f"data not available: {exc}"}, False


def to_json(result: dict) -> str:
    return json.dumps(result, default=str, separators=(",", ":"))
