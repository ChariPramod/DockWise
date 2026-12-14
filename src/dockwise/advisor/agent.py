"""The advisor: understand the question, look the numbers up, answer, then check the answer.

    question
       |  intent classifier + port resolver (dockwise.nlp), dialogue state
       v
    template answer (always drafted; grounded by construction)
       |
       |-- no provider configured --------------------------------> answer
       v
    language model with tools (providers.py), given a note with the resolved
    ports, the data date and what the conversation was about
       |
       v
    grounding check: every number must come from a tool result
       |-- passes --------------------------------------------------> answer
       |-- fails: one retry telling the model which numbers were unsupported
       |-- fails again, refuses, or errors -> template answer, marked as fallback

The language model only ever adds wording, reasoning across tool results and the
ability to handle questions the templates do not cover. It cannot add numbers.
"""

from __future__ import annotations

import logging
import re
import threading
from collections import OrderedDict
from dataclasses import asdict, dataclass, field
from functools import lru_cache

from dockwise.advisor import grounding, offline, providers, tools
from dockwise.nlp import intent as intents
from dockwise.nlp.ports import PortResolver, default_resolver

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are the advisor of a public tool that measures ships waiting for berths at US seaports.
Answer questions using only the tools provided.

Rules:
- Take every number from a tool result in this conversation. Do not estimate, calculate new figures or use outside knowledge for numbers. Write numbers in digits. If no tool gives a number the user asked for, say you do not have it.
- Say which date the data describes (tools return it as data_through or date). The data comes from an archive and is not live unless a tool says the live feed is connected, so never describe it as today's or current conditions without that date.
- Use the port names the tools return. If a port is ambiguous or not found, ask which one the user means and list the candidates the tool returned.
- Forecasts: give the median (p50), the 80% interval (p10 to p90) and how many days ahead.
- Waiting times: give the probability of waiting and the median and 90th-percentile hours, and say it is an estimate for a ship arriving on the data date.
- Answer only questions about port congestion, ship queues, berth activity, waiting times, and this tool's methods and data. For anything else (freight rates, bookings, customs, unrelated topics) say briefly that it is outside what you can answer, without calling tools.
- Keep answers under 150 words unless asked for detail. Plain sentences; a short list is fine for comparisons."""

PORT_INTENTS = {"status", "forecast", "wait_time", "history"}
REGIONS = {
    "west coast": "West Coast", "pacific": "West Coast", "east coast": "East Coast", "atlantic": "East Coast",
    "gulf": "Gulf Coast", "great lakes": "Great Lakes", "alaska": "Alaska", "hawaii": "Hawaii",
}
TANKER_WORDS = re.compile(r"\b(tankers?|lng|lpg|crude|oil|chemical|product|vlcc|aframax|suezmax)\b", re.IGNORECASE)
LENGTH_RE = re.compile(r"\b(\d{2,3})\s?(?:m|meters?|metres?)\b", re.IGNORECASE)
DAYS_RE = re.compile(r"\b(?:last|past|previous)\s+(\d{1,4})\s+days?\b", re.IGNORECASE)
FEWEST_RE = re.compile(r"\b(least|fewest|shortest|lowest|less|quietest|smallest)\b", re.IGNORECASE)
# A follow-up that only names a port ("and Charleston?", "what about LA/LB") repeats the previous question.
BARE_PORT_RE = re.compile(r"^\s*(?:(?:and|so|ok(?:ay)?|now|then)\s+)?(?:(?:what|how)\s+about\s+|same\s+for\s+)?"
                          r"(?:(?:at|for|in)\s+)?PORTNAME(?:\s*(?:,|and|&)\s*PORTNAME)*"
                          r"(?:\s+(?:then|too|instead|please))?\s*[?.!]*\s*$", re.IGNORECASE)
CARRY_INTENTS = PORT_INTENTS | {"disruption"}
MAX_SESSIONS = 500


@dataclass
class DialogueState:
    ports: list[str] = field(default_factory=list)
    intent: str | None = None
    turns: int = 0


@dataclass
class AdvisorAnswer:
    answer: str
    intent: str
    intent_confidence: float
    ports: list[str]
    provider: str
    tool_calls: list[dict]
    grounding: dict
    fallback_used: bool = False
    fallback_reason: str | None = None
    as_of: str | None = None
    session_id: str | None = None
    usage: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)


def _region(text: str) -> str | None:
    low = text.lower()
    return next((region for key, region in REGIONS.items() if key in low), None)


def _carries_ports(intent: str, question: str, state: DialogueState) -> bool:
    """Whether a question that names no port is about the ports of the previous turn."""
    if intent in CARRY_INTENTS:
        return True
    # "which is better?" after two ports; a ranking over a region is not about them
    return intent == "compare" and len(state.ports) >= 2 and _region(question) is None


def _history_days(text: str) -> int:
    m = DAYS_RE.search(text)
    if m:
        return max(7, min(int(m.group(1)), 1100))
    low = text.lower()
    if "last week" in low or "past week" in low:
        return 7
    if "last month" in low or "past month" in low:
        return 30
    if "last year" in low or "past year" in low or "12 months" in low:
        return 365
    return 90


class Advisor:
    def __init__(self, provider: providers.Provider | None = None, resolver: PortResolver | None = None,
                 intent_model=None):
        self.provider = provider
        self.resolver = resolver or default_resolver()
        self.intent_model = intent_model or intents.default_model()
        self._sessions: OrderedDict[str, DialogueState] = OrderedDict()
        self._lock = threading.Lock()

    # ── dialogue state ────────────────────────────────────────────────────────

    def _state(self, session_id: str | None) -> DialogueState:
        if not session_id:
            return DialogueState()
        with self._lock:
            state = self._sessions.pop(session_id, None) or DialogueState()
            self._sessions[session_id] = state
            while len(self._sessions) > MAX_SESSIONS:
                self._sessions.popitem(last=False)
            return state

    # ── template route ────────────────────────────────────────────────────────

    def draft(self, question: str, intent: str, ports: list[str], ambiguous: list[tuple[str, ...]]) -> offline.Drafted:
        region = _region(question)
        if intent == "smalltalk":
            return offline.smalltalk()
        if intent == "out_of_scope":
            return offline.out_of_scope()
        if intent == "explain":
            return offline.explain(question)
        if intent == "model_quality":
            return offline.model_quality()
        if intent == "coverage":
            return offline.coverage(region)
        if intent == "disruption":
            return offline.disruption(ports[0] if ports else None)
        if intent == "compare" or (intent in PORT_INTENTS and len(ports) >= 2):
            if len(ports) >= 2:
                return offline.compare(ports)
            return offline.rank(region, ascending=bool(FEWEST_RE.search(question)))
        if not ports:
            if ambiguous:
                names = ", ".join(ambiguous[0])
                return offline.Drafted(f"That could mean several ports: {names}. Which one do you mean?")
            return offline.clarify_port()
        port = ports[0]
        if intent == "forecast":
            return offline.forecast(port)
        if intent == "wait_time":
            length = LENGTH_RE.search(question)
            vclass = "tanker" if TANKER_WORDS.search(question) else "cargo"
            return offline.wait_time(port, vclass, float(length.group(1)) if length else None)
        if intent == "history":
            return offline.history(port, _history_days(question))
        return offline.status(port)

    # ── main entry ────────────────────────────────────────────────────────────

    def answer(self, question: str, session_id: str | None = None) -> AdvisorAnswer:
        question = question.strip()
        state = self._state(session_id)
        guess = self.intent_model.predict_one(question)
        if state.intent in CARRY_INTENTS and BARE_PORT_RE.match(intents.mask(question, self.resolver)):
            guess = intents.IntentPrediction(state.intent, 1.0, "dialogue")
        mentions = self.resolver.extract(question)
        # A group ("NWSA") or an area ("Puget Sound") stands for all of its ports.
        ports = list(dict.fromkeys(p for m in mentions if not m.ambiguous for p in m.ports))
        ambiguous = [m.ports for m in mentions if m.ambiguous]
        several = [m for m in mentions if m.kind in ("group", "area")]
        carried = False
        if not ports and not ambiguous and state.ports and _carries_ports(guess.intent, question, state):
            ports, carried = list(state.ports), True  # "and next week?" after asking about Savannah

        draft = self.draft(question, guess.intent, ports, ambiguous)
        as_of = next((c["result"].get("freshness", {}).get("data_through") for c in draft.calls
                      if isinstance(c.get("result"), dict) and c["result"].get("freshness")), None)
        result = AdvisorAnswer(
            answer=draft.text, intent=guess.intent, intent_confidence=round(guess.confidence, 3),
            ports=ports, provider="offline", tool_calls=[_public(c) for c in draft.calls],
            grounding=grounding.verify(draft.text, [*_evidence(draft.calls, question), *draft.constants]).to_dict(),
            as_of=as_of, session_id=session_id,
        )

        if self.provider is not None:
            note = self._note(guess, ports, ambiguous, carried, state, several)
            self._with_model(result, question, note, draft)

        if ports:
            state.ports = ports
        state.intent, state.turns = guess.intent, state.turns + 1
        return result

    def _note(self, guess, ports, ambiguous, carried, state, several=()) -> str:
        lines = [f"Intent classifier guess: {guess.intent} (confidence {guess.confidence:.2f})."]
        if ports:
            label = "Ports carried over from the previous question" if carried else "Ports resolved in the question"
            lines.append(f"{label}: {', '.join(ports)}.")
        for m in several:
            what = "an area that holds" if m.kind == "area" else "a name for"
            lines.append(f"'{m.text}' is {what} these ports: {', '.join(m.ports)}. Answer for them together.")
        for cands in ambiguous:
            lines.append(f"Ambiguous port mention; candidates: {', '.join(cands)}.")
        if state.turns and state.intent:
            lines.append(f"Previous question in this conversation was about: {state.intent}.")
        return "\n".join(lines)

    def _with_model(self, result: AdvisorAnswer, question: str, note: str, draft: offline.Drafted) -> None:
        provider = self.provider
        label = f"{provider.name}:{getattr(provider, 'model', '')}"
        reason = None
        try:
            run = provider.run(SYSTEM_PROMPT, question, note, tools.execute)
            usage = dict(run.usage)
            if run.text:
                report = grounding.verify(run.text, _evidence(run.calls, question))
                if not report.grounded:
                    retry_note = (note + "\nA previous draft used numbers that no tool returned: "
                                  + ", ".join(report.ungrounded)
                                  + ". Use only numbers that appear in tool results.")
                    run = provider.run(SYSTEM_PROMPT, question, retry_note, tools.execute)
                    for k, v in run.usage.items():
                        usage[k] = usage.get(k, 0) + v
                    report = grounding.verify(run.text or "", _evidence(run.calls, question))
                if run.text and report.grounded:
                    result.answer, result.provider = run.text, label
                    result.tool_calls = [_public(c) for c in run.calls]
                    result.grounding, result.usage = report.to_dict(), usage
                    return
                reason = f"unsupported numbers: {', '.join(report.ungrounded)}" if run.text else run.stop
            else:
                reason = run.stop
            result.usage = usage
        except Exception as exc:  # a provider outage must not take the advisor down
            logger.warning("advisor provider %s failed: %s", label, exc)
            reason = f"provider error: {type(exc).__name__}"
        result.fallback_used, result.fallback_reason = True, reason
        result.provider = f"offline (fallback from {label})"


def _evidence(calls: list[dict], question: str) -> list[object]:
    return [c.get("result") for c in calls] + [c.get("args") for c in calls] + [question]


def _public(call: dict) -> dict:
    return {"name": call.get("name"), "args": call.get("args"), "ok": call.get("ok")}


@lru_cache(maxsize=1)
def default_advisor() -> Advisor:
    return Advisor(providers.from_env())
