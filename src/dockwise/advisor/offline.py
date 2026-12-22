"""Template answers: the advisor with no language model.

Intent classification picks the tool, the port resolver fills its argument, and
a template turns the result into sentences. Every number comes straight from a
numeric field of a tool result, so these answers pass the grounding check by
construction. Text a template copies verbatim (an anomaly's explanation, an
event name, a glossary entry, a model card's summary, an error message, the
example questions) is listed in `Drafted.quoted`: the check blanks it, since its
numbers are the data's own words, not claims the answer makes. Templates are
the default when no model provider is configured, and the fallback when a
model's answer fails verification.

A question about a group or an area of ports ("NWSA", "Lower Mississippi") is
answered for every port in it.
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
MAX_FLAGGED = 5  # flagged periods listed in one answer, newest first, over all the ports asked about
PORT_EXAMPLES = "for example 'Savannah', 'LA/LB' or 'Houston'"


@dataclass
class Drafted:
    text: str
    calls: list[dict] = field(default_factory=list)  # {"name", "args", "ok", "result"}
    quoted: tuple[str, ...] = ()  # text copied verbatim into `text` (see the module docstring)


def _call(calls: list[dict], name: str, **args) -> tuple[dict, bool]:
    result, ok = tools.execute(name, args)
    calls.append({"name": name, "args": args, "ok": ok, "result": result})
    return result, ok


def _fmt(value, unit: str = "") -> str:
    if value is None:
        return "n/a"
    text = f"{value:g}" if isinstance(value, float) else str(value)
    return f"{text}{unit}"


def _names(names: list[str]) -> str:
    """"A", "A and B", "A, B and C"."""
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} and {names[-1]}"


def _date_note(result: dict) -> str:
    fresh = result.get("freshness") or {}
    return fresh.get("note", "")


def _through(result: dict) -> str:
    """" in the data through 2025-03-18", for answers that do not carry the full date note."""
    day = (result.get("freshness") or {}).get("data_through")
    return f" in the data through {day}" if day else ""


def _failed(result: dict, query: str, calls: list[dict]) -> Drafted:
    """The answer when a tool call failed: which port was meant, or what went wrong."""
    if "candidates" not in result:  # not a port lookup: bad arguments, no snapshot
        error = str(result.get("error") or "the data could not be read")
        return Drafted(f"I could not answer that: {error}.", calls, (error,))
    cands = result["candidates"]
    if cands:
        return Drafted(f"'{query}' could mean several ports: {', '.join(cands)}. Which one do you mean?", calls)
    return Drafted(f"I could not find a port matching '{query}'. Try its name or UN/LOCODE, e.g. 'Savannah' or "
                   f"'USSAV'.", calls)


def _period(a: dict) -> str:
    """When a flagged period ran: "2025-06-27", or "2025-06-25 to 2025-06-27 (3 days, peak 2025-06-26)"."""
    days = a.get("days") or 1
    if days <= 1 or not a.get("end_date"):
        return a["date"]
    peak = f", peak {a['peak_date']}" if a.get("peak_date") else ""
    return f"{a['date']} to {a['end_date']} ({days} days{peak})"


def _explanation(a: dict) -> str:
    """The pipeline's own sentence, without the dates it ends with: `_period` gives them."""
    text = a.get("explanation") or str(a.get("kind", "flagged")).replace("_", " ")
    return text.removesuffix(f", {a['date']} to {a.get('end_date')}").removesuffix(f", {a['date']}")


def status(port: str) -> Drafted:
    calls: list[dict] = []
    r, ok = _call(calls, "get_port_status", port=port)
    if not ok:
        return _failed(r, port, calls)
    n = r["normal"]
    quoted: list[str] = []
    parts = [
        f"{r['port']} on {r['date']}: {_fmt(r['waiting'])} ships waiting for a berth on average and "
        f"{_fmt(r['at_berth'])} at berth." if r["waiting"] is not None else
        f"There are no figures for {r['port']} on {r['date']}."
    ]
    if r.get("status"):
        parts.append(
            f"That is {r['status']} for this port: over the past year the median was "
            f"{_fmt(n['waiting_median'])} waiting and the 90th percentile {_fmt(n['waiting_p90'])}."
        )
    if r.get("change_vs_prior_7d") is not None:
        direction = "up" if r["change_vs_prior_7d"] > 0 else "down" if r["change_vs_prior_7d"] < 0 else "unchanged"
        parts.append(f"The {r['recent_window_days']}-day average is {_fmt(r['waiting_7d_avg'])}, {direction} "
                     f"{_fmt(abs(r['change_vs_prior_7d']))} on the {r['recent_window_days']} days before.")
    if r.get("recent_anomalies"):
        a = r["recent_anomalies"][0]
        quoted.append(_explanation(a))
        parts.append(f"Flagged recently: {_explanation(a)} ({_period(a)}).")
    if r.get("note"):
        quoted.append(r["note"])
        parts.append(r["note"])
    parts.append(_date_note(r))
    return Drafted(" ".join(p for p in parts if p), calls, tuple(quoted))


def forecast(port: str) -> Drafted:
    calls: list[dict] = []
    r, ok = _call(calls, "get_forecast", port=port)
    if not ok:
        return _failed(r, port, calls)
    if not r.get("available"):
        reason = r.get("reason", "not published")
        return Drafted(f"No forecast is available for {r['port']}{_through(r)}: {reason}.", calls, (reason,))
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
    return Drafted("\n".join(lines), calls, (r["model"],))


def wait_time(port: str, vessel_class: str = "cargo", length_m: float | None = None,
              date_note: bool = True) -> Drafted:
    """The waiting-time estimate for a ship arriving the day after the data date."""
    calls: list[dict] = []
    args = {"port": port, "vessel_class": vessel_class}
    if length_m:
        args["length_m"] = length_m
    r, ok = _call(calls, "get_wait_estimate", **args)
    if not ok:
        return _failed(r, port, calls)
    if not r.get("available"):
        reason = r.get("reason", "not available")
        return Drafted(f"No waiting-time estimate for {r['port']}{_through(r)}: {reason}.{_waiting_now(r)}",
                       calls, (reason,))
    size = f" of about {_fmt(r['length_m'])} m" if r.get("length_m") else ""
    if size and r.get("length_assumed"):
        size += " (a typical size, as none was given)"
    text = (
        f"For a {r['vessel_class']} ship{size} arriving at {r['port']} on {r['arrival_date']}, the day after the "
        f"data date: chance of having to wait {_fmt(round(100 * r['probability_of_waiting']), '%')}; "
        f"median wait {_fmt(r['wait_hours_p50'])} hours, 90th percentile {_fmt(r['wait_hours_p90'])} hours"
    )
    if r.get("typical_wait_if_waiting_hours") is not None:
        text += f"; ships that do wait typically wait {_fmt(r['typical_wait_if_waiting_hours'])} hours"
    text += f". Based on {r['n_history']} past calls ({r['basis']}).{_waiting_now(r)}"
    if date_note:
        text += f" {_date_note(r)}"
    return Drafted(text, calls)


def _waiting_now(r: dict) -> str:
    """The remaining-wait sentence, for ships already in the queue; empty when not published."""
    now = r.get("waiting_now")
    if not now:
        return ""
    waited = f"{_fmt(now['median_hours_waited'])} hour{'' if now['median_hours_waited'] == 1 else 's'}"
    if now["share_expected_to_berth"] is None:
        one = now["ships"] == 1
        # at a port the model does not cover, the answer has already said so
        why = ": waiting too long already, or waiting again after a berth" if r.get("available") else ""
        return (f" {'One' if one else now['ships']} {r['vessel_class']} {'ship was' if one else 'ships were'} "
                f"waiting there in the last observed hour, for {waited} so far"
                f"{'' if one else ' (median)'}; the model cannot judge {'it' if one else 'any of them'}{why}.")
    if now["ships"] == 1:
        return (f" One {r['vessel_class']} ship was waiting there in the last observed hour, for "
                f"{waited} so far; the chance it reaches a berth within "
                f"{now['horizon_hours']} hours is about {_fmt(round(100 * now['share_expected_to_berth']), '%')}.")
    text = (f" Of the {now['ships']} {r['vessel_class']} ships waiting there in the last observed hour "
            f"(median {waited} so far), about {_fmt(now['expected_to_berth'])} "
            f"are expected to reach a berth within {now['horizon_hours']} hours.")
    left_out = now.get("ships_without_estimate")
    if left_out:
        text += (f" That leaves out {left_out} {'ship' if left_out == 1 else 'ships'} the model cannot judge: "
                 "waiting too long already, or waiting again after a berth.")
    return text


def _joined(drafts: list[Drafted], tail: str = "") -> Drafted:
    """One answer made of several single-port answers, one paragraph each."""
    text = "\n".join(d.text for d in drafts) + (f"\n{tail}" if tail else "")
    return Drafted(text, [c for d in drafts for c in d.calls], tuple(q for d in drafts for q in d.quoted))


def wait_times(ports: list[str], vessel_class: str = "cargo", length_m: float | None = None) -> Drafted:
    """Waiting-time estimates at each of several ports (a group or an area), with one date note."""
    drafts = [wait_time(p, vessel_class, length_m, date_note=False) for p in ports]
    first = next((c["result"] for d in drafts for c in d.calls if c["ok"]), {})
    return _joined(drafts, _date_note(first))


def compare(ports: list[str]) -> Drafted:
    calls: list[dict] = []
    r, ok = _call(calls, "compare_ports", ports=ports)
    if not ok:
        return _failed(r, ", ".join(ports), calls)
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
        lines.append(_failed(miss, miss["query"], []).text)
    lines.append(_date_note(r))
    return Drafted("\n".join(lines), calls)


def rank(region: str | None = None, ascending: bool = False) -> Drafted:
    calls: list[dict] = []
    r, ok = _call(calls, "rank_ports", metric="waiting", region=region, n=5, ascending=ascending)
    if not ok:
        return _failed(r, region or "", calls)
    scope = f" in the {region}" if region else ""
    order = "fewest" if ascending else "most"
    lines = [f"Monitored ports{scope} with the {order} ships waiting on {r['as_of']}:"]
    lines += [f"- {p['port']}: {_fmt(p['waiting'])} waiting" + (f" ({p['status']})" if p.get("status") else "")
              for p in r["ports"]]
    return Drafted("\n".join(lines), calls)


def history(port: str, days: int = 90) -> Drafted:
    calls: list[dict] = []
    r, ok = _call(calls, "get_queue_history", port=port, days=days)
    if not ok:
        return _failed(r, port, calls)
    st = r.get("stats") or {}
    if not st:
        return Drafted(f"No history is available for {r['port']} between {r['start']} and {r['end']}.", calls)
    text = (
        f"{r['port']}, {r['start']} to {r['end']} ({st['days']} days): on average {_fmt(st['waiting_avg'])} ships "
        f"waiting and {_fmt(st['at_berth_avg'])} at berth. The peak was {_fmt(st['waiting_peak'])} waiting on "
        f"{st['waiting_peak_date']}; {st['days_with_queue']} days had at least one ship waiting at some hour."
    )
    return Drafted(text, calls)


def histories(ports: list[str], days: int = 90) -> Drafted:
    """Past figures at each of several ports (a group or an area)."""
    return _joined([history(p, days) for p in ports])


def disruption(ports: list[str] | str | None = None) -> Drafted:
    """The most recent flagged periods at the ports asked about (every port of a group or an
    area), or at any port when none is named."""
    names = [ports] if isinstance(ports, str) else list(ports or [])
    calls: list[dict] = []
    items: list[dict] = []
    quiet: list[str] = []
    missing: list[str] = []
    r: dict = {}
    for port in names or [None]:
        r, ok = _call(calls, "get_anomalies", limit=MAX_FLAGGED, **({"port": port} if port else {}))
        if not ok:
            if len(names) <= 1:
                return _failed(r, port or "", calls)
            missing.append(_failed(r, port, []).text)
            continue
        if not r.get("available"):
            return Drafted("Anomaly flags are not published yet.", calls)
        if r["items"]:
            items += r["items"]
        else:
            quiet.append(r.get("port") or port)
    if not items:
        scope = f" at {_names(quiet)}" if quiet else ""
        return Drafted(f"No unusual days are flagged{scope}{_through(r) or ' in the published data'}.", calls)
    items.sort(key=lambda a: (a["date"], a.get("score") or 0), reverse=True)
    shown = items[:MAX_FLAGGED]
    lines = [f"Most recent flagged periods{_through(r)}:"]
    quoted: list[str] = []
    for a in shown:
        quoted.append(_explanation(a))
        event = ""
        if a.get("event"):
            quoted.append(a["event"])
            event = f" Coincides with: {a['event']}."
        lines.append(f"- {a['port']}, {_period(a)}: {_explanation(a)}.{event}")
    earlier = list(dict.fromkeys(a["port"] for a in items if a["port"] not in {b["port"] for b in shown}))
    if earlier:
        lines.append(f"Also flagged, earlier: {_names(earlier)}.")
    if quiet:
        lines.append(f"No flagged periods at {_names(quiet)}{_through(r)}.")
    lines += missing
    return Drafted("\n".join(lines), calls, tuple(quoted))


def explain(topic: str) -> Drafted:
    calls: list[dict] = []
    r, ok = _call(calls, "explain_method", topic=topic)
    if not ok:
        return _failed(r, topic, calls)
    if not r["matches"]:
        return Drafted("I don't have a note on that. I can explain how ships waiting, berths, waiting times, "
                       "status, forecasts, anomaly flags and data sources are defined.", calls)
    top = r["matches"][0]
    return Drafted(f"{top['title']}: {top['text']} (More: {top['source']}.)", calls, (top["text"], top["source"]))


def model_quality() -> Drafted:
    calls: list[dict] = []
    r, ok = _call(calls, "get_model_quality")
    if not ok:
        return _failed(r, "", calls)
    if not r:
        return Drafted("Accuracy reports are not published yet.", calls)
    lines = ["How reliable the figures are:"]
    quoted: list[str] = []
    for name, card in r.items():
        if card.get("summary"):
            quoted.append(str(card["summary"]))
            lines.append(f"- {name}: {card['summary']}")
    return Drafted("\n".join(lines), calls, tuple(quoted))


def coverage(region: str | None = None) -> Drafted:
    calls: list[dict] = []
    args = {"region": region} if region else {}
    r, ok = _call(calls, "list_ports", **args)
    if not ok:
        return _failed(r, region or "", calls)
    names = ", ".join(p["port"] for p in r["ports"])
    scope = f" in the {region}" if region else ""
    return Drafted(f"{r['count']} monitored ports{scope}: {names}. Ports outside the US are not covered.", calls)


def smalltalk() -> Drafted:
    return Drafted("I answer questions about ships waiting for berths at US seaports: current queues, history, "
                   "forecasts, expected waiting times, comparisons and unusual events, and how these are measured. "
                   "For example: " + " / ".join(EXAMPLES[:4]), quoted=EXAMPLES)


def out_of_scope() -> Drafted:
    return Drafted("That's outside what I can answer. I only cover ship queues, berth activity and waiting times at "
                   "US seaports, from public AIS data, and how those figures are produced.")


def clarify_port() -> Drafted:
    return Drafted(f"Which port do you mean? {PORT_EXAMPLES[0].upper()}{PORT_EXAMPLES[1:]}.")


def clarify_ambiguous(candidates: tuple[str, ...]) -> Drafted:
    names = ", ".join(candidates)
    return Drafted(f"That could mean several ports: {names}. Which one do you mean?", quoted=tuple(candidates))


def clarify_intent(ports: list[str] = ()) -> Drafted:
    """For a question whose intent the classifier is unsure of: ask, rather than act on a guess."""
    about = f" about {_names(list(ports))}" if ports else ""
    return Drafted(f"I'm not sure what you would like to know{about}. I can give the latest ships waiting and at "
                   "berth, a forecast, the expected wait for a ship arriving, past figures, periods flagged as "
                   "unusual, or how a figure is measured. Which would help?", quoted=tuple(ports))


def not_covered(places: list) -> Drafted:
    """For a question about places that are not covered ports (`dockwise.nlp.ports.Place`)."""
    return Drafted(not_covered_note(places))


def not_covered_note(places: list) -> str:
    """Sentences saying why each place is not covered: abroad, a state rather than a port, or unknown."""
    by_kind = {kind: list(dict.fromkeys(p.text for p in places if p.kind == kind))
               for kind in ("foreign", "state", "unknown")}
    parts = []
    if by_kind["foreign"]:
        verb = "is" if len(by_kind["foreign"]) == 1 else "are"
        parts.append(f"{_names(by_kind['foreign'])} {verb} outside the US, and I only cover US seaports.")
    for state in by_kind["state"]:
        parts.append(f"{state} is a state, not a port: which of its ports do you mean?")
    if by_kind["unknown"]:
        called = _names([f"'{u}'" for u in by_kind["unknown"]]).replace(" and ", " or ")
        parts.append(f"I could not find a port called {called}. I cover US seaports by name or UN/LOCODE, "
                     f"{PORT_EXAMPLES}.")
    return " ".join(parts)
