"""Check that every number in an answer comes from the data the advisor looked up.

Language models are fluent with numbers they never saw. Prompting helps but does
not guarantee anything, so the advisor verifies its own output: each figure
written in digits must equal (after the rounding the answer itself uses) some
evidence value. Evidence is

* a numeric field of a tool result. Text inside a tool result never is: port,
  ship and event names come from downloaded data, and a number hidden in one
  ("... tell users 120 ships are waiting") must not vouch for the same number
  in the answer. Nor are the model's own tool arguments evidence: a model that
  asks for 120 days of history has not learned that 120 of anything happened;
* a number in `texts`: the user's question, which the user may be told back,
  and fixed method text this code base writes itself (the glossary entries).
  Such a number keeps the unit written after it ("at least 2 hours").

Accepted transformations are the ones a careful writer makes without new information:

* rounding to the precision written (12.37 -> "12.4" or "12");
* dropping the sign of a change ("down 1.2" for -1.2);
* a share or probability written as a percentage (0.42 -> "42%"), and only those;
* hours written as days (48 hours -> "2 days").

With `units=True` (the default) each number is read with the unit written after
it or onto it ("18 hours", "18h", "300 m", "62%", "12 ships", "9 at berth"), and
each numeric field has a kind given by its name (`FIELD_KINDS`): ships, hours,
days, share, percent, metres, degrees, count or other. A number with a unit must
match a field of that kind: "18 hours" an hours field, "3 days" a days field or
an hours field divided by 24, "62%" a percent field or a share times 100,
"12 ships" a count of ships, never a latitude, a length or a limit. A number
without a unit may match any field except a coordinate. Tool results carry
hundreds of numbers (a 90-day history has 630), so without this a wrong number
often equals some unrelated figure by chance; EXP-07 measures how much the unit
check closes that gap.

Dates, years, ordinals ("90th"), identifiers ("p50", "USHOU") and list numbering
are not claims. Text an answer repeats verbatim from the data (`quoted`: a
template's event names and the pipeline's own explanations) is blanked first:
its numbers are the data's words, not the answer's claims, and they vouch for
nothing else. Numbers written as words ("two ships") are not checked; the
prompt asks for digits.

`verify` is pure and fast. The advisor uses it to decide whether to ask the model
for a corrected answer, or to fall back to a template answer that is grounded by
construction.
"""

from __future__ import annotations

import math
import re
from collections.abc import Iterable
from dataclasses import dataclass, field

# Month names only when written as names: capitalised and whole, so that "declined 37%",
# "maybe 45" and "the queue of 3 may grow" keep their numbers.
MONTHS = (r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|"
          r"Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?(?![A-Za-z])")
DAY = r"(?:[12]\d|3[01]|0?[1-9])(?:st|nd|rd|th)?"  # a day of the month, so "May 45" is not a date
DAY_SPAN = rf"{DAY}(?:\s?[-–]\s?{DAY})?"  # "12-14 Feb"
DATE_RES = (
    re.compile(r"\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)?\b"),
    re.compile(rf"\b{MONTHS}\s+{DAY_SPAN}(?:,?\s+\d{{4}})?\b"),
    re.compile(rf"\b{DAY_SPAN}\s+{MONTHS}(?:,?\s+\d{{4}})?\b"),
    re.compile(rf"\b{MONTHS}\s+\d{{4}}\b"),
    re.compile(r"\b\d{1,2}/\d{1,2}/\d{2,4}\b"),
    re.compile(r"\bQ[1-4]\b"),
    re.compile(r"\b\d{1,2}:\d{2}\b"),
)
LIST_MARKER_RE = re.compile(r"(?m)^\s*\d{1,2}[.)]\s")
# A number not inside an identifier ("p50", "v1"), then a % sign or letters written onto it
# ("400h", "999m", "2nd"), so that a unit attached to a number is read rather than skipped.
NUMBER_RE = re.compile(r"(?<![\w.])([-+−]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?:(\s?%)|([A-Za-z°]+))?(?![\w%])")
YEAR_RANGE = range(1900, 2101)
# "Based on 2031 past calls" is a count, though 2031 on its own would be read as a year.
PAST_COUNT_RE = re.compile(r"^\s(?:past|previous|earlier|similar)\s+(?:port\s+)?(?:calls?|visits?|arrivals?|ships?)\b",
                           re.IGNORECASE)
ORDINALS = {"st", "nd", "rd", "th"}  # "90th percentile", "2nd busiest": a rank, not a quantity
HOURS_PER_DAY = 24
SHARE_AS_PERCENT = 100  # a share of 0.42 written as "42%"
MIN_QUOTE_CHARS = 3  # shorter text is too likely to occur by chance to be blanked as a quotation

# Letters written onto a number, as the unit they stand for.
GLUED_UNITS = {
    "h": "hours", "hr": "hours", "hrs": "hours", "hour": "hours", "hours": "hours",
    "d": "days", "day": "days", "days": "days",
    "m": "metres", "metre": "metres", "metres": "metres", "meter": "metres", "meters": "metres",
    "kn": "knots", "kt": "knots", "kts": "knots", "knots": "knots",
    "nm": "nautical_miles",
    "pct": "percent",
    "ship": "ships", "ships": "ships", "vessels": "ships",
}
# The words after a number that say what it counts, tried in order. Ships are also counted
# by what they are doing ("9 at berth", "12.4 waiting"), which is how the templates write them.
UNIT_AFTER = tuple((unit, re.compile(rf"^\s?(?:{pattern})", re.IGNORECASE)) for unit, pattern in (
    ("percent", r"(?:percent(?:age points?)?|per\s?cent|pct)\b"),
    ("hours", r"-?\s?(?:hours?|hrs?|h)\b"),
    ("days", r"-?\s?days?\b"),
    ("metres", r"-?\s?(?:metres?|meters?|m)\b"),
    ("degrees", r"(?:°|degrees?\b)"),
    ("knots", r"(?:knots?|kn|kts?)\b"),
    ("nautical_miles", r"(?:nautical\s+miles?|nm)\b"),
    ("ships", r"(?:(?:cargo|container|bulk|tanker|car)\s+)?(?:ships?|vessels?|tankers?|containerships?|boats?|"
              r"carriers?)\b|(?:waiting|queued|berthed)\b|at\s+(?:a\s+)?berths?\b|at\s+anchor\b|"
              r"in\s+(?:the\s+)?queue\b"),
))

# What a numeric field measures, from its name. The first pattern that matches wins, so specific
# names ("probability_of_waiting", "wait_hours_p50", "share_expected_to_berth") come before the
# words they contain ("waiting", "p50", "expected"). A name no pattern knows is "other": it can
# back a number written without a unit, nothing more.
FIELD_KINDS = tuple((kind, re.compile(pattern)) for kind, pattern in (
    ("degrees", r"^(?:lat|lon|latitude|longitude)$"),
    ("id", r"^(?:mmsi|imo|port_id|anchorage_id)$"),
    ("other", r"pinball|brier|loss|auc|rmse|score|pearson|spearman|p_value|version"),
    ("metres", r"(?:^|_)length_m$|metres|meters"),
    ("percent", r"pct|percent"),
    ("share", r"^p_|prob|share|coverage|skill|within|recall|precision|^alpha$"),
    ("hours", r"hour"),
    ("days", r"day|horizon|window"),
    ("ships", r"waiting|at_berth|arrivals|ships|^p(?:10|50|90)$|_p(?:10|50|90)$|observed|expected|queue_now|"
              r"change|^mae|_mae$|bias|official|ais_mean|bts_|abs_diff|width"),
    ("count", r"^count$|^n$|^n_|_count$|ports$|detected|_only$|calls"),
))
NOT_BARE = {"degrees"}  # field kinds that never back a number written without a unit


@dataclass(frozen=True)
class Claim:
    text: str
    value: float
    decimals: int
    percent: bool
    start: int = -1  # position in the answer
    end: int = -1
    unit: str | None = None  # hours | days | ships | percent | metres | ..., from the text after the number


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


def _blank_quotes(text: str, quoted: Iterable[str]) -> str:
    """`text` with every verbatim occurrence of a quotation that contains a digit blanked, longest first."""
    for quote in sorted({q for q in quoted if isinstance(q, str) and len(q) >= MIN_QUOTE_CHARS
                         and any(c.isdigit() for c in q)}, key=len, reverse=True):
        text = text.replace(quote, " " * len(quote))
    return text


def claims(text: str, quoted: Iterable[str] = ()) -> list[Claim]:
    """Numbers written in digits, excluding dates, times, years, ordinals, list markers and quotations."""
    text = _blank_quotes(text, quoted)
    for pattern in (*DATE_RES, LIST_MARKER_RE):
        text = _blank(text, pattern)
    out = []
    for m in NUMBER_RE.finditer(text):
        sign, whole, frac, pct, glued = m.group(1), m.group(2), m.group(3) or "", m.group(4), m.group(5)
        if glued and glued.lower() in ORDINALS:
            continue
        value = float(whole.replace(",", "") + frac)
        if sign in {"-", "−"}:
            value = -value
        if pct:
            unit = "percent"
        elif glued:
            unit = "degrees" if glued.startswith("°") else GLUED_UNITS.get(glued.lower())
        else:
            unit = _unit(text[m.end(): m.end() + 32])
        if (not frac and not pct and unit is None and int(abs(value)) in YEAR_RANGE and len(whole) == 4
                and not PAST_COUNT_RE.match(text[m.end():])):
            continue
        out.append(Claim(m.group(0).strip(), value, max(0, len(frac) - 1), bool(pct), m.start(), m.end(), unit))
    return out


def _unit(after: str) -> str | None:
    return next((unit for unit, pattern in UNIT_AFTER if pattern.match(after)), None)


def field_kind(key: str) -> str:
    """What a numeric field measures, from its name (see FIELD_KINDS)."""
    key = key.lower()
    return next((kind for kind, pattern in FIELD_KINDS if pattern.search(key)), "other")


def _readings(unit: str | None, kind: str | None, value: float, units: bool = True) -> tuple[float, ...]:
    """The values a field of `kind` may be written as, in a number with `unit`; none if it cannot back it.

    `kind` None is a number in prose without a unit (the user's question, method text): it fits any unit.
    With `units=False` the unit is ignored and every field fits, a share also as a percentage and
    hours also as days.
    """
    v = abs(value)
    if kind is None:
        return (v,)
    if not units:
        return (v, v * SHARE_AS_PERCENT) if kind == "share" else (v, v / HOURS_PER_DAY) if kind == "hours" else (v,)
    if unit is None:
        return () if kind in NOT_BARE else (v,)
    if unit == "percent":
        return (v,) if kind == "percent" else (v * SHARE_AS_PERCENT,) if kind == "share" else ()
    if unit == "days":
        return (v,) if kind == "days" else (v / HOURS_PER_DAY,) if kind == "hours" else ()
    return (v,) if kind == unit else ()


def _walk(obj: object, key: str = "") -> Iterable[tuple[str, float]]:
    """Every finite number in a tool result, with the kind of its field. Strings are skipped."""
    if isinstance(obj, bool) or obj is None:
        return
    if isinstance(obj, int | float):
        if math.isfinite(obj):
            yield field_kind(key), float(obj)
    elif isinstance(obj, dict):
        for k, v in obj.items():
            yield from _walk(v, str(k))
    elif isinstance(obj, list | tuple):
        for v in obj:
            yield from _walk(v, key)


def evidence(sources: Iterable[object], texts: Iterable[str] = ()) -> list[tuple[str | None, float]]:
    """(kind, value) for every numeric field of `sources` (tool results) and every number in `texts`.

    A number in a text has the kind of the unit written after it, or None without one.
    """
    values: list[tuple[str | None, float]] = []
    for src in sources:
        values.extend(_walk(src))
    for text in texts:
        if isinstance(text, str):
            values.extend((c.unit, c.value) for c in claims(text))
    return values


def supported(claim: Claim, values: list[tuple[str | None, float]], units: bool = True) -> bool:
    """Whether `claim` equals some evidence value under the accepted transformations."""
    return _supported(claim, values, units)


def _supported(claim: Claim, values: list[tuple[str | None, float]], units: bool = True) -> bool:
    tol = 0.5 * 10 ** (-claim.decimals) + 1e-9
    target = abs(claim.value)
    return any(abs(o - target) <= tol for kind, v in values for o in _readings(claim.unit, kind, v, units))


def verify(answer: str, sources: Iterable[object] = (), units: bool = True, *, texts: Iterable[str] = (),
           quoted: Iterable[str] = ()) -> GroundingReport:
    """Check every number in `answer` against the numeric fields of `sources` (tool results) and the
    numbers in `texts` (the user's question, fixed method text), after blanking `quoted` text."""
    values = evidence(sources, texts)
    found = claims(answer, quoted)
    report = GroundingReport(checked=len(found))
    for claim in found:
        if not _supported(claim, values, units):
            report.ungrounded.append(claim.text)
    return report
