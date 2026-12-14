"""Template answers: the advisor with no language model.

Intent classification picks the tool, the port resolver fills its argument, and
a template turns the result into sentences. Every number comes straight from a
tool result, so these answers pass the grounding check by construction. They
are the default when no model provider is configured, and the fallback when a
model's answer fails verification.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from dockwise.advisor import tools

EXAMPLES = (
    "How many ships are waiting at Savannah?",
    "Will the queue at Houston grow next week?",
    "How long would a 300 m container ship wait at LA/LB?",
    "Compare Charleston and Savannah.",
    "Which Gulf Coast ports are busiest?",
    "Any unusual events at New York-New Jersey?",
    "How do you decide a ship is waiting?",
)


@dataclass
class Drafted:
    text: str
    calls: list[dict] = field(default_factory=list)  # {"name", "args", "ok", "result"}
    constants: tuple[str, ...] = ()  # fixed template text that may contain digits (example questions)


def _call(calls: list[dict], name: str, **args) -> tuple[dict, bool]:
    result, ok = tools.execute(name, args)
    calls.append({"name": name, "args": args, "ok": ok, "result": result})
    return result, ok


def _fmt(value, unit: str = "") -> str:
    if value is None:
        return "n/a"
    text = f"{value:g}" if isinstance(value, float) else str(value)
    return f"{text}{unit}"


def _date_note(result: dict) -> str:
    fresh = result.get("freshness") or {}
    return fresh.get("note", "")


def _through(result: dict) -> str:
    """" in the data through 2025-03-18", for answers that do not carry the full date note."""
    day = (result.get("freshness") or {}).get("data_through")
    return f" in the data through {day}" if day else ""


def _not_found(result: dict, query: str) -> str:
    cands = result.get("candidates") or []
    if cands:
        return f"'{query}' could mean several ports: {', '.join(cands)}. Which one do you mean?"
    return f"I could not find a port matching '{query}'. Try its name or UN/LOCODE, e.g. 'Savannah' or 'USSAV'."


def status(port: str) -> Drafted:
    calls: list[dict] = []
    r, ok = _call(calls, "get_port_status", port=port)
    if not ok:
        return Drafted(_not_found(r, port), calls)
    n = r["normal"]
    parts = [
        f"{r['port']} on {r['date']}: {_fmt(r['waiting'])} ships waiting for a berth on average and "
        f"{_fmt(r['at_berth'])} at berth."
    ]
    if r.get("status"):
        parts.append(
            f"That is {r['status']} for this port: over the previous year the median was "
            f"{_fmt(n['waiting_median'])} waiting and the 90th percentile {_fmt(n['waiting_p90'])}."
        )
    if r.get("change_vs_prior_7d") is not None:
        direction = "up" if r["change_vs_prior_7d"] > 0 else "down" if r["change_vs_prior_7d"] < 0 else "unchanged"
        parts.append(f"The {r['recent_window_days']}-day average is {_fmt(r['waiting_7d_avg'])}, {direction} "
                     f"{_fmt(abs(r['change_vs_prior_7d']))} on the {r['recent_window_days']} days before.")
    if r.get("recent_anomalies"):
        a = r["recent_anomalies"][0]
        parts.append(f"Flagged recently: {a['explanation']} ({a['date']}).")
    if r.get("note"):
        parts.append(r["note"])
    parts.append(_date_note(r))
    return Drafted(" ".join(p for p in parts if p), calls)


def forecast(port: str) -> Drafted:
    calls: list[dict] = []
    r, ok = _call(calls, "get_forecast", port=port)
    if not ok:
        return Drafted(_not_found(r, port), calls)
    if not r.get("available"):
        return Drafted(f"No forecast is available for {r['port']}{_through(r)}: "
                       f"{r.get('reason', 'not published')}.", calls)
    h = {row["horizon_days"]: row for row in r["horizons"]}
    cover = r["interval"]["coverage_pct"]
    lines = [f"Forecast of ships waiting at {r['port']}, from {r['origin']} ({r['model']}):"]
    for day in (1, 3, 7, 14):
        if day in h:
            row = h[day]
            lines.append(f"- {day} day{'s' if day > 1 else ''} ahead ({row['date']}): {_fmt(row['p50'])} "
                         f"({cover}% interval {_fmt(row['p10'])} to {_fmt(row['p90'])})")
    s = r.get("summary")
    if s:
        lines.append(f"Over {s['horizon_days']} days the queue is expected to be {s['direction']}: "
                     f"{_fmt(s['p50'])} ships waiting against {_fmt(s['waiting_on_origin'])} on {r['origin']}.")
    lines.append(_date_note(r))
    return Drafted("\n".join(lines), calls)


def wait_time(port: str, vessel_class: str = "cargo", length_m: float | None = None) -> Drafted:
    calls: list[dict] = []
    args = {"port": port, "vessel_class": vessel_class}
    if length_m:
        args["length_m"] = length_m
    r, ok = _call(calls, "get_wait_estimate", **args)
    if not ok:
        return Drafted(_not_found(r, port), calls)
    if not r.get("available"):
        return Drafted(f"No waiting-time estimate for {r['port']}{_through(r)}: "
                       f"{r.get('reason', 'not available')}.{_waiting_now(r)}", calls)
    size = f" of about {_fmt(r['length_m'])} m" if r.get("length_m") else ""
    text = (
        f"For a {r['vessel_class']} ship{size} arriving at {r['port']} on {r['as_of']}: "
        f"chance of having to wait {_fmt(round(100 * r['probability_of_waiting']), '%')}; "
        f"median wait {_fmt(r['wait_hours_p50'])} hours, 90th percentile {_fmt(r['wait_hours_p90'])} hours"
    )
    if r.get("typical_wait_if_waiting_hours") is not None:
        text += f"; ships that do wait typically wait {_fmt(r['typical_wait_if_waiting_hours'])} hours"
    text += f". Based on {r['n_history']} past calls ({r['basis']}).{_waiting_now(r)} {_date_note(r)}"
    return Drafted(text, calls)


def _waiting_now(r: dict) -> str:
    """The remaining-wait sentence, for ships already in the queue; empty when not published."""
    now = r.get("waiting_now")
    if not now:
        return ""
    if now["ships"] == 1:
        return (f" One {r['vessel_class']} ship was waiting there in the last observed hour, for "
                f"{_fmt(now['median_hours_waited'])} hours so far; the chance it reaches a berth within "
                f"{now['horizon_hours']} hours is about {_fmt(round(100 * now['share_expected_to_berth']), '%')}.")
    return (f" Of the {now['ships']} {r['vessel_class']} ships waiting there in the last observed hour "
            f"(median {_fmt(now['median_hours_waited'])} hours so far), about {_fmt(now['expected_to_berth'])} "
            f"are expected to reach a berth within {now['horizon_hours']} hours.")


def compare(ports: list[str]) -> Drafted:
    calls: list[dict] = []
    r, _ = _call(calls, "compare_ports", ports=ports)
    lines = [f"Comparison on {r['as_of']}:"]
    for p in r["ports"]:
        bits = [f"{_fmt(p['waiting'])} waiting", f"{_fmt(p['at_berth'])} at berth"]
        if p.get("status"):
            bits.append(p["status"])
        if p.get("forecast_7d_p50") is not None:
            bits.append(f"{p['forecast_horizon_days']}-day forecast {_fmt(p['forecast_7d_p50'])} "
                        f"({p['forecast_direction']})")
        if p.get("wait_hours_p50") is not None:
            bits.append(f"median wait {_fmt(p['wait_hours_p50'])} h")
        lines.append(f"- {p['port']}: " + ", ".join(bits))
    if r.get("least_waiting"):
        lines.append(f"Fewest ships waiting: {r['least_waiting']}.")
    for miss in r.get("not_found", []):
        lines.append(_not_found(miss, miss["query"]))
    lines.append(_date_note(r))
    return Drafted("\n".join(lines), calls)


def rank(region: str | None = None, ascending: bool = False) -> Drafted:
    calls: list[dict] = []
    r, _ = _call(calls, "rank_ports", metric="waiting", region=region, n=5, ascending=ascending)
    scope = f" in the {region}" if region else ""
    order = "fewest" if ascending else "most"
    lines = [f"Monitored ports{scope} with the {order} ships waiting on {r['as_of']}:"]
    lines += [f"- {p['port']}: {_fmt(p['waiting'])} waiting ({p['status']})" for p in r["ports"]]
    return Drafted("\n".join(lines), calls)


def history(port: str, days: int = 90) -> Drafted:
    calls: list[dict] = []
    r, ok = _call(calls, "get_queue_history", port=port, days=days)
    if not ok:
        return Drafted(_not_found(r, port), calls)
    st = r.get("stats") or {}
    if not st:
        return Drafted(f"No history is available for {r['port']} between {r['start']} and {r['end']}.", calls)
    text = (
        f"{r['port']}, {r['start']} to {r['end']} ({st['days']} days): on average {_fmt(st['waiting_avg'])} ships "
        f"waiting and {_fmt(st['at_berth_avg'])} at berth. The peak was {_fmt(st['waiting_peak'])} waiting on "
        f"{st['waiting_peak_date']}; {st['days_with_queue']} days had at least one ship waiting."
    )
    return Drafted(text, calls)


def disruption(port: str | None = None) -> Drafted:
    calls: list[dict] = []
    args = {"port": port} if port else {}
    r, ok = _call(calls, "get_anomalies", limit=5, **args)
    if not ok:
        return Drafted(_not_found(r, port or ""), calls)
    if not r.get("available"):
        return Drafted("Anomaly flags are not published yet.", calls)
    if not r["items"]:
        scope = f" at {port}" if port else ""
        return Drafted(f"No unusual days are flagged{scope}{_through(r) or ' in the published data'}.", calls)
    lines = [f"Most recent flagged days{_through(r)}:"]
    for a in r["items"]:
        event = f" Coincides with: {a['event']}." if a.get("event") else ""
        lines.append(f"- {a['port']}, {a['date']}: {a['explanation']}.{event}")
    return Drafted("\n".join(lines), calls)


def explain(topic: str) -> Drafted:
    calls: list[dict] = []
    r, _ = _call(calls, "explain_method", topic=topic)
    if not r["matches"]:
        return Drafted("I don't have a note on that. I can explain how ships waiting, berths, waiting times, "
                       "status, forecasts, anomaly flags and data sources are defined.", calls)
    top = r["matches"][0]
    return Drafted(f"{top['title']}: {top['text']} (More: {top['source']}.)", calls)


def model_quality() -> Drafted:
    calls: list[dict] = []
    r, _ = _call(calls, "get_model_quality")
    if not r:
        return Drafted("Accuracy reports are not published yet.", calls)
    lines = ["How reliable the figures are:"]
    for name, card in r.items():
        if card.get("summary"):
            lines.append(f"- {name}: {card['summary']}")
    return Drafted("\n".join(lines), calls)


def coverage(region: str | None = None) -> Drafted:
    calls: list[dict] = []
    args = {"region": region} if region else {}
    r, _ = _call(calls, "list_ports", **args)
    names = ", ".join(p["port"] for p in r["ports"])
    scope = f" in the {region}" if region else ""
    return Drafted(f"{r['count']} monitored ports{scope}: {names}. Ports outside the US are not covered.", calls)


def smalltalk() -> Drafted:
    return Drafted("I answer questions about ships waiting for berths at US seaports: current queues, history, "
                   "forecasts, expected waiting times, comparisons and unusual events, and how these are measured. "
                   "For example: " + " / ".join(EXAMPLES[:4]), constants=EXAMPLES)


def out_of_scope() -> Drafted:
    return Drafted("That's outside what I can answer. I only cover ship queues, berth activity and waiting times at "
                   "US seaports, from public AIS data, and how those figures are produced.")


def clarify_port() -> Drafted:
    return Drafted("Which port do you mean? For example 'Savannah', 'LA/LB' or 'Houston'.")
