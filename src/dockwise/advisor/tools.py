"""The advisor's tools: JSON-schema specs plus one executor, shared by every model provider.

Each tool is a thin, token-conscious wrapper over `dockwise.serving.service`.
Long series are summarised (weekly means plus the last two weeks) so a 90-day
history costs a few hundred tokens instead of a few thousand.

Errors are returned as data ({"error": ..., "candidates": [...]}) rather than
raised, so a model can recover, for example by asking which Portland was meant.
Arguments are checked against the tool's own schema first (types, enums, bounds;
null counts as not given), and nothing a tool does with them can raise out of
`execute`: a failure is logged and reported to the model in a sentence that
names no file or path.
"""

from __future__ import annotations

import json
import logging
import math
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
                       "status against the port's past year (monitored ports only), 7-day average and "
                       f"change, and periods flagged as unusual in the last {service.RECENT_ANOMALY_DAYS} days.",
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
        "description": "Estimated waiting time for a ship arriving at a monitored port the day after the "
                       "data date (arrival_date): probability of waiting, median and 90th-percentile hours, by "
                       "vessel class and length; and, for ships of that class already waiting there, how long "
                       "they have waited and how many are expected to reach a berth within 24 hours.",
        "input_schema": {"type": "object", "properties": {
            "port": PORT_ARG,
            "vessel_class": {"type": "string", "enum": ["cargo", "tanker"],
                             "description": "cargo (container, bulk, general, car carrier) or tanker."},
            "length_m": {"type": "number", "minimum": service.SHIP_LENGTH_M[0],
                         "maximum": service.SHIP_LENGTH_M[1], "description": "Ship length in metres, if known."}},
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
        "description": "Periods flagged as unusual (runs of consecutive flagged days: queue surges, "
                       "berth-activity collapses), newest first. Each has its first and last day (date, "
                       "end_date), its length in days, its peak day (peak_date, which observed and expected "
                       "describe) and the documented event it coincides with when known.",
        "input_schema": {"type": "object", "properties": {
            "port": PORT_ARG,
            "since": {"type": "string",
                      "description": "Only periods still flagged on or after this date, YYYY-MM-DD."},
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
SCHEMAS = {spec["name"]: spec["input_schema"] for spec in SPECS}
# What the model is told when no snapshot can be read; the cause, with its path, goes to the log.
NO_DATA = "data not available: no serving snapshot is published"
JSON_TYPES = {"string": str, "boolean": bool, "object": dict}


def _parse_date(value: Any) -> date | None:
    if not value:
        return None
    return date.fromisoformat(str(value)[:10])


def _check_value(name: str, spec: dict, value: Any) -> tuple[Any, str | None]:
    """`value` as the schema `spec` of argument `name` allows it (an integral float becomes an
    int), or an error saying what is wrong."""
    kind = spec.get("type")
    if kind == "integer":
        if isinstance(value, float) and value.is_integer():
            value = int(value)
        if isinstance(value, bool) or not isinstance(value, int):
            return value, f"{name} must be a whole number"
    elif kind == "number":
        if isinstance(value, bool) or not isinstance(value, int | float) or not math.isfinite(value):
            return value, f"{name} must be a number"
    elif kind == "array":
        if not isinstance(value, list | tuple):
            return value, f"{name} must be a list"
        if len(value) < spec.get("minItems", 0) or len(value) > spec.get("maxItems", len(value)):
            return value, f"{name} must have {spec.get('minItems', 0)} to {spec.get('maxItems')} items"
        items = []
        for item in value:
            item, problem = _check_value(f"each item of {name}", spec.get("items", {}), item)
            if problem:
                return value, problem
            items.append(item)
        value = items
    elif kind in JSON_TYPES and not isinstance(value, JSON_TYPES[kind]):
        return value, f"{name} must be a {kind}"
    if "enum" in spec and value not in spec["enum"]:
        return value, f"{name} must be one of: {', '.join(map(str, spec['enum']))}"
    if "minimum" in spec and value < spec["minimum"]:
        return value, f"{name} must be at least {spec['minimum']}"
    if "maximum" in spec and value > spec["maximum"]:
        return value, f"{name} must be at most {spec['maximum']}"
    return value, None


def check_args(name: str, args: Any) -> tuple[dict, str | None]:
    """The arguments of a call to tool `name` as its schema allows them, or an error. A null
    value counts as not given, since models send one for an optional argument they leave out."""
    if not isinstance(args, dict):
        return {}, "arguments must be a JSON object"
    schema = SCHEMAS[name]
    props = schema.get("properties", {})
    given = {k: v for k, v in args.items() if v is not None}
    unknown = sorted(set(given) - set(props))
    if unknown:
        return given, f"unknown argument(s): {', '.join(unknown)}; this tool takes: {', '.join(props) or 'none'}"
    missing = [k for k in schema.get("required", []) if k not in given]
    if missing:
        return given, f"missing argument(s): {', '.join(missing)}"
    clean = {}
    for key, value in given.items():
        clean[key], problem = _check_value(key, props[key], value)
        if problem:
            return given, problem
    return clean, None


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


def accuracy_rows(accuracy: Any, group: str | None = None) -> Any:
    """Accuracy keyed by horizon ({"7": {...}}, possibly under a port-size group) as rows that
    carry the horizon as a number, `horizon_days`: a key is not a figure, so without this an
    answer's "7 days ahead" would have nothing to match. Any other shape is returned as it is."""
    if not isinstance(accuracy, dict) or not accuracy:
        return accuracy
    rows: list[dict] = []
    for key, value in accuracy.items():
        if not isinstance(value, dict):
            return accuracy
        if str(key).isdigit():
            rows.append({**({"size_group": group} if group else {}), "horizon_days": int(key), **value})
            continue
        nested = accuracy_rows(value, str(key))
        if not isinstance(nested, list):
            return accuracy
        rows.extend(nested)
    return rows


def _compact_forecast(out: dict) -> dict:
    if "accuracy" in out:
        out["accuracy"] = accuracy_rows(out["accuracy"], out.get("size_group"))
    return out


def _model_quality() -> dict:
    cards = service.models()
    keep = ("version", "trained_through", "summary", "serving_accuracy", "agreement", "gate", "limitations")
    out = {name: {k: v for k, v in card.items() if k in keep} for name, card in cards.items()}
    for card in out.values():
        if "serving_accuracy" in card:
            card["serving_accuracy"] = accuracy_rows(card["serving_accuracy"])
    return out


HANDLERS: dict[str, Callable[..., dict]] = {
    "get_port_status": lambda port: service.port_status(port),
    "get_queue_history": lambda port, days=None, start=None, end=None: _compact_history(
        service.queue_history(port, start=_parse_date(start), end=_parse_date(end), days=days)),
    "get_forecast": lambda port: _compact_forecast(service.forecast(port)),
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
    """Run one tool. Returns (result, ok). Never raises: bad input and failures come back as an error."""
    if name not in HANDLERS:
        return {"error": f"unknown tool {name!r}", "known_tools": list(NAMES)}, False
    args, problem = check_args(name, {} if args is None else args)
    if problem:
        return {"error": f"bad arguments for {name}: {problem}"}, False
    try:
        return HANDLERS[name](**args), True
    except PortNotFound as exc:
        return {"error": str(exc), "candidates": list(exc.candidates)}, False
    except FileNotFoundError as exc:
        logger.warning("tool %s: serving snapshot unavailable: %s", name, exc)
        return {"error": NO_DATA}, False
    except (TypeError, ValueError, OverflowError) as exc:
        return {"error": f"bad arguments for {name}: {exc}"}, False
    except Exception:  # a tool must not take the advisor down; the trace goes to the log only
        logger.exception("tool %s failed with arguments %s", name, args)
        return {"error": f"{name} failed"}, False


def to_json(result: dict) -> str:
    return json.dumps(result, default=str, separators=(",", ":"))
