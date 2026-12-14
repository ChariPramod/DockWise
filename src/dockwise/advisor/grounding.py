"""Check that every number in an answer comes from the data the advisor looked up.

Language models are fluent with numbers they never saw. Prompting helps but does
not guarantee anything, so the advisor verifies its own output: each figure
written in digits must equal (after the rounding the answer itself uses) some
number in a tool result, a tool argument or the user's question. Accepted
transformations are the ones a careful writer makes without new information:

* rounding to the precision written (12.37 -> "12.4" or "12");
* dropping the sign of a change ("down 1.2" for -1.2);
* a fraction written as a percentage (0.42 -> "42%");
* hours written as days, for values whose field name says they are hours.

With `units=True` (the default) a number followed by a unit must also match a
field of that kind: "18 hours" an hours field, "3 days" a day or hours field,
"62%" a percentage, probability or share, "12 ships" a field that is none of
those. Tool results carry hundreds of numbers (a 90-day history has 630), so
without this a wrong number often equals some unrelated figure by chance;
EXP-07 measures how much the unit check closes that gap.

Dates, years and list numbering are ignored. Numbers written as words ("two
ships") are not checked; the prompt asks for digits.

`verify` is pure and fast. The advisor uses it to decide whether to ask the model
for a corrected answer, or to fall back to a template answer that is grounded by
construction.
"""

from __future__ import annotations

import re
from collections.abc import Iterable
from dataclasses import dataclass, field

MONTHS = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?"
DATE_RES = (
    re.compile(r"\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)?\b"),
    re.compile(rf"\b{MONTHS}\s+\d{{1,2}}(?:st|nd|rd|th)?(?:,?\s+\d{{4}})?\b", re.IGNORECASE),
    re.compile(rf"\b\d{{1,2}}(?:st|nd|rd|th)?\s+{MONTHS}(?:,?\s+\d{{4}})?\b", re.IGNORECASE),
    re.compile(rf"\b{MONTHS}\s+\d{{4}}\b", re.IGNORECASE),
    re.compile(r"\b\d{1,2}/\d{1,2}/\d{2,4}\b"),
    re.compile(r"\bQ[1-4]\b"),
    re.compile(r"\b\d{1,2}:\d{2}\b"),
)
LIST_MARKER_RE = re.compile(r"(?m)^\s*\d{1,2}[.)]\s")
NUMBER_RE = re.compile(r"(?<![\w.])([-+−]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(\s?%)?(?![\w])")
YEAR_RANGE = range(1900, 2101)


UNIT_RE = {
    "hours": re.compile(r"^\s?-?(hours?|hrs?|h)\b", re.IGNORECASE),
    "days": re.compile(r"^\s?-?(days?)\b", re.IGNORECASE),
    "ships": re.compile(r"^\s?(ships?|vessels?|tankers?|containerships?)\b", re.IGNORECASE),
}
UNIT_KEYS = {
    "hours": ("hour",),
    "days": ("day", "horizon", "hour"),
    "percent": ("pct", "prob", "share", "coverage", "percent", "skill"),
}


@dataclass(frozen=True)
class Claim:
    text: str
    value: float
    decimals: int
    percent: bool
    start: int = -1  # position in the answer
    end: int = -1
    unit: str | None = None  # hours | days | ships | percent, from the words after the number


@dataclass
class GroundingReport:
    checked: int = 0
    ungrounded: list[str] = field(default_factory=list)

    @property
    def grounded(self) -> bool:
        return not self.ungrounded

    def to_dict(self) -> dict:
        return {"numbers_checked": self.checked, "ungrounded": self.ungrounded, "grounded": self.grounded}


def _blank(text: str, pattern: re.Pattern) -> str:
    return pattern.sub(lambda m: " " * len(m.group(0)), text)


def claims(text: str) -> list[Claim]:
    """Numbers written in digits, excluding dates, times, years and list markers."""
    for pattern in (*DATE_RES, LIST_MARKER_RE):
        text = _blank(text, pattern)
    out = []
    for m in NUMBER_RE.finditer(text):
        sign, whole, frac, pct = m.group(1), m.group(2), m.group(3) or "", m.group(4)
        value = float(whole.replace(",", "") + frac)
        if sign in {"-", "−"}:
            value = -value
        if not frac and not pct and int(abs(value)) in YEAR_RANGE and len(whole) == 4:
            continue
        out.append(Claim(m.group(0).strip(), value, max(0, len(frac) - 1), bool(pct), m.start(), m.end(),
                         "percent" if pct else _unit(text[m.end(): m.end() + 16])))
    return out


def _unit(after: str) -> str | None:
    return next((unit for unit, pattern in UNIT_RE.items() if pattern.match(after)), None)


def _key_fits(unit: str | None, key: str, value: float) -> bool:
    """Unkeyed evidence (the user's own question, fixed template text) fits any unit."""
    key = key.lower()
    if unit is None or not key:
        return True
    if unit == "ships":
        return not any(k in key for k in ("hour", "pct", "prob", "share", "coverage", "day", "horizon"))
    if unit == "percent" and abs(value) <= 1.0:
        return True
    return any(k in key for k in UNIT_KEYS[unit])


def _walk(obj: object, key: str = "") -> Iterable[tuple[str, float]]:
    if isinstance(obj, bool) or obj is None:
        return
    if isinstance(obj, int | float):
        yield key, float(obj)
    elif isinstance(obj, str):
        # Prose ("at least 2 hours") states its own unit; a bare number keeps the field's name.
        for c in claims(obj):
            yield c.unit or key, c.value
    elif isinstance(obj, dict):
        for k, v in obj.items():
            yield from _walk(v, str(k))
    elif isinstance(obj, list | tuple):
        for v in obj:
            yield from _walk(v, key)


def evidence(sources: Iterable[object]) -> list[tuple[str, float]]:
    values: list[tuple[str, float]] = []
    for src in sources:
        values.extend(_walk(src))
    return values


def supported(claim: Claim, values: list[tuple[str, float]], units: bool = True) -> bool:
    """Whether `claim` equals some evidence value under the accepted transformations."""
    return _supported(claim, values, units)


def _supported(claim: Claim, values: list[tuple[str, float]], units: bool = True) -> bool:
    tol = 0.5 * 10 ** (-claim.decimals) + 1e-9
    target = abs(claim.value)
    for key, v in values:
        if units and not _key_fits(claim.unit, key, v):
            continue
        options = [abs(v)]
        if claim.percent or abs(v) <= 1.0:
            options.append(abs(v) * 100.0)
        if "hour" in key:
            options.append(abs(v) / 24.0)
        if any(abs(o - target) <= tol for o in options):
            return True
    return False


def verify(answer: str, sources: Iterable[object], units: bool = True) -> GroundingReport:
    values = evidence(sources)
    found = claims(answer)
    report = GroundingReport(checked=len(found))
    for claim in found:
        if not _supported(claim, values, units):
            report.ungrounded.append(claim.text)
    return report
