"""Find and resolve port names in free text.

Users write "LA/LB", "NOLA", "port of savanah", "USHOU" or "Long Beach"; tools need
a registry row. v2 matched with three hand-kept alias lists that disagreed with
each other. This resolver builds one alias index from the registry plus a short
curated list, and matches in three passes:

1. UN/LOCODE tokens ("USHOU", "US SAV"), which are unambiguous.
2. Exact alias n-grams, longest first, so "new orleans" beats "orleans".
3. Fuzzy n-gram matching (rapidfuzz) for typos, with a high threshold and a
   minimum length so short words never match by accident.

Aliases that are also ordinary English words ("mobile", "salem", "chester")
match only when capitalised in the original text or when the whole query is the
alias, so "is there a mobile app" finds no port.

An alias shared by several ports ("portland", "wilmington") is reported as
ambiguous with every candidate, rather than silently picking one.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from functools import lru_cache

from rapidfuzz import fuzz, process

# PortWatch name -> extra ways people refer to it (lower case).
CURATED: dict[str, tuple[str, ...]] = {
    "Los Angeles-Long Beach": (
        "los angeles", "long beach", "la long beach", "la/lb", "la-lb", "lalb", "la lb",
        "san pedro", "san pedro bay", "port of la", "port of los angeles", "port of long beach",
        "la/long beach", "socal ports", "southern california", "uslgb",
    ),
    "New York-New Jersey": (
        "new york", "new jersey", "ny/nj", "nynj", "ny nj", "ny-nj", "nyc", "newark",
        "port newark", "elizabeth", "port elizabeth", "bayonne", "staten island", "usnyc", "usewr",
        "panynj",
    ),
    "Houston (US-TX)": ("houston", "houston ship channel", "barbours cut", "bayport", "port houston"),
    "New Orleans": ("nola", "new orleans", "port nola", "usnol"),
    "South Louisiana": ("port of south louisiana", "south louisiana", "laplace", "reserve la"),
    "Savannah": ("savannah", "garden city", "port of savannah", "gpa savannah"),
    "Charleston": ("charleston", "wando welch", "north charleston"),
    "Port of Virginia": ("port of virginia", "virginia", "hampton roads", "norfolk international terminals"),
    "Norfolk": ("norfolk",),
    "Newport News": ("newport news",),
    "Oakland": ("oakland", "port of oakland"),
    "Seattle": ("seattle",),
    "Tacoma": ("tacoma",),
    "Miami": ("miami", "portmiami", "port miami"),
    "Port Everglades": ("port everglades", "everglades", "fort lauderdale", "ft lauderdale", "ft. lauderdale"),
    "Tampa Port": ("tampa", "tampa bay", "port tampa bay"),
    "Corpus Christi": ("corpus christi", "corpus"),
    "Baltimore": ("baltimore", "seagirt", "dundalk"),
    "Jacksonville": ("jacksonville", "jax", "jaxport", "blount island"),
    "Philadelphia": ("philadelphia", "philly"),
    "Boston": ("boston", "conley terminal"),
    "Mobile": ("mobile", "port of mobile", "mobile al"),
    "Freeport (US-FL)": ("freeport", "port freeport", "freeport tx", "freeport texas"),
    "Brownsville (US-PA)": ("brownsville", "port of brownsville"),
    "Beaumont": ("beaumont",),
    "Port Arthur": ("port arthur",),
    "Lake Charles": ("lake charles",),
    "Texas City": ("texas city",),
    "Galveston": ("galveston",),
    "Sabine Pass": ("sabine pass", "sabine"),
    "Gulfport": ("gulfport",),
    "Pascagoula": ("pascagoula",),
    "Baton Rouge": ("baton rouge",),
    "Plaquemines": ("plaquemines",),
    "Port Manatee": ("port manatee", "manatee"),
    "Palm Beach": ("palm beach", "port of palm beach", "west palm beach"),
    "Canaveral Harbor": ("port canaveral", "canaveral", "cape canaveral"),
    "San Diego": ("san diego",),
    "San Francisco": ("san francisco",),
    "Richmond, CA": ("richmond ca", "richmond california"),
    "Portland, OR": ("portland or", "portland oregon"),
    "Portland, ME": ("portland me", "portland maine"),
    "Wilmington, DE": ("wilmington de", "wilmington delaware"),
    "Wilmington, NC": ("wilmington nc", "wilmington north carolina"),
    "Port Hueneme": ("port hueneme", "hueneme", "oxnard"),
    "Anchorage": ("anchorage", "port of alaska"),
    "Honolulu": ("honolulu",),
    "Duluth": ("duluth", "duluth superior", "duluth-superior"),
    "EL Segundo": ("el segundo",),
    "Cherry Point": ("cherry point",),
    "Marcus Hook": ("marcus hook",),
    "Brunswick": ("brunswick",),
    "Port Aransas": ("port aransas", "ingleside"),
    "Portmouth": ("portsmouth nh", "portsmouth new hampshire"),
    "Barbor's Point": ("barbers point", "kalaeloa"),
    "United States - Offshore Oil Terminal 1": ("loop", "louisiana offshore oil port"),
    "Swanport": ("valdez",),
    "Calcasieu Pass LNG Terminal": ("calcasieu pass",),
    "Dominion Cove Point": ("cove point",),
}

# Several ports answer to these. Resolution returns all candidates.
SHARED: dict[str, tuple[str, ...]] = {
    "portland": ("Portland, OR", "Portland, ME"),
    "wilmington": ("Wilmington, DE", "Wilmington, NC"),
    "richmond": ("Richmond, CA",),  # Richmond, VA has no PortWatch entry
    "bay area": ("Oakland", "San Francisco", "Richmond, CA"),
    "sf bay": ("Oakland", "San Francisco", "Richmond, CA"),
    "san francisco bay": ("Oakland", "San Francisco", "Richmond, CA"),
    "puget sound": ("Seattle", "Tacoma", "Everett (US-WA)"),
    "northwest seaport alliance": ("Seattle", "Tacoma"),
    "nwsa": ("Seattle", "Tacoma"),
    "columbia river": ("Portland, OR", "Vancouver", "Longview", "Kalama"),
    "delaware river": ("Philadelphia", "Wilmington, DE", "Marcus Hook", "Chester"),
    "sabine neches": ("Beaumont", "Port Arthur", "Sabine Pass"),
    "lower mississippi": ("New Orleans", "South Louisiana", "Baton Rouge", "Plaquemines"),
    "chicago area": ("Chicago", "Calumet Harbor", "Indiana Harbor", "Burns Harbour", "Gary", "Buffington"),
    "vancouver": ("Vancouver",),  # Vancouver, WA; Vancouver BC is not a US port
}

# Aliases that are also common words: only matched when capitalised or standing alone.
COMMON_WORDS = {
    "mobile", "salem", "chester", "empire", "monroe", "gary", "delaware", "fairport", "erie",
    "sydney", "manchester", "reserve", "elizabeth", "loop", "virginia", "everglades", "corpus",
    "jax", "manatee", "sabine", "albany", "kalama", "conneaut", "presque isle", "green bay",
    "bay city", "newark", "toledo", "detroit", "fourchon", "two harbors", "sandusky",
    "longview", "aberdeen", "kodiak", "hilo", "searsport", "providence", "new haven", "benicia", "rodeo", "stockton", "bellingham", "everett", "anacortes", "menominee",
    "anchorage", "freeport", "reserve la", "delaware river",
}

STRIP_PREFIXES = ("the port of ", "port of ", "the ")
LOCODE_RE = re.compile(r"\bUS\s?([A-Z]{3})\b")
WORD_RE = re.compile(r"[a-z0-9][a-z0-9.'/-]*")
MAX_NGRAM = 5
FUZZY_MIN_SCORE = 90.0
FUZZY_MIN_LEN = 6


def normalize(text: str) -> str:
    """Lower case, ASCII, single spaces; keeps / and - inside tokens (la/lb, ny-nj)."""
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    text = text.lower().replace("&", " and ")
    text = re.sub(r"'s\b", "", text).replace("'", "")
    text = re.sub(r"[^a-z0-9/'.\- ]+", " ", text)
    text = re.sub(r"(?<![a-z])\.|\.(?![a-z])", " ", text)  # sentence dots, not "ft."
    return re.sub(r"\s+", " ", text).strip()


@dataclass(frozen=True)
class Mention:
    """A port found in text. `ports` has one entry unless the mention is ambiguous."""

    text: str
    ports: tuple[str, ...]
    method: str  # locode | alias | fuzzy
    score: float
    start: int = 0
    end: int = 0

    @property
    def ambiguous(self) -> bool:
        return len(self.ports) > 1


@dataclass
class Resolution:
    port: str | None
    candidates: tuple[str, ...] = ()
    method: str | None = None
    score: float = 0.0
    mentions: list[Mention] = field(default_factory=list)


class PortResolver:
    def __init__(self, ports: list[dict], curated: bool = True, fuzzy: bool = True):
        """`ports`: registry rows with at least name, display_name, slug, locode.

        `curated` (shipping nicknames, shared names) and `fuzzy` (typo matching) can be
        switched off to measure what each adds (docs/experiments/EXP-07-nlp.md).
        """
        self.names = {p["name"] for p in ports}
        self.fuzzy = fuzzy
        self.locodes: dict[str, str] = {}
        index: dict[str, set[str]] = {}

        def add(alias: str, name: str) -> None:
            alias = normalize(alias)
            if alias:
                index.setdefault(alias, set()).add(name)

        def text_or_none(value: object) -> str | None:
            return value if isinstance(value, str) and value else None

        for p in ports:
            name = p["name"]
            display = text_or_none(p.get("display_name")) or name
            slug = (text_or_none(p.get("slug")) or "").replace("-", " ")
            for alias in (name, display, slug):
                add(alias, name)
                # "Wilmington, DE" -> also "wilmington de"; "Houston (US-TX)" -> "houston"
                add(re.sub(r"\s*\(.*?\)", "", alias), name)
            locode = text_or_none(p.get("locode"))
            if locode:
                self.locodes[locode] = name
                add(locode, name)
        for name, aliases in CURATED.items() if curated else ():
            if name in self.names:
                for alias in aliases:
                    add(alias, name)
        for alias, names in SHARED.items() if curated else ():
            known = {n for n in names if n in self.names}
            if known:
                index[normalize(alias)] = known
        # A bare city name shared by several registry entries stays ambiguous.
        self.index = {alias: tuple(sorted(names)) for alias, names in index.items()}
        self.fuzzy_keys = [a for a in self.index if len(a) >= FUZZY_MIN_LEN and a not in COMMON_WORDS]

    # ── finding mentions ──────────────────────────────────────────────────────

    def extract(self, text: str) -> list[Mention]:
        """Every port mentioned in `text`, left to right, without overlaps."""
        mentions: list[Mention] = []
        taken: list[tuple[int, int]] = []

        def free(start: int, end: int) -> bool:
            return all(end <= a or start >= b for a, b in taken)

        for match in LOCODE_RE.finditer(text):
            code = "US" + match.group(1)
            if code in self.locodes:
                mentions.append(Mention(match.group(0), (self.locodes[code],), "locode", 100.0,
                                        match.start(), match.end()))
                taken.append((match.start(), match.end()))

        tokens = [(m.group(0), m.start(), m.end()) for m in WORD_RE.finditer(text.lower())]
        whole = normalize(text)
        for size in range(MAX_NGRAM, 0, -1):
            for i in range(len(tokens) - size + 1):
                start, end = tokens[i][1], tokens[i + size - 1][2]
                if not free(start, end):
                    continue
                phrase = normalize(text[start:end])
                for prefix in STRIP_PREFIXES:
                    if phrase.startswith(prefix) and phrase[len(prefix):] in self.index:
                        phrase = phrase[len(prefix):]
                if phrase not in self.index:
                    continue
                if phrase in COMMON_WORDS and phrase != whole and not text[start].isupper():
                    continue
                mentions.append(Mention(text[start:end], self.index[phrase], "alias", 100.0, start, end))
                taken.append((start, end))

        for size in range(min(3, MAX_NGRAM), 0, -1) if self.fuzzy else ():
            for i in range(len(tokens) - size + 1):
                start, end = tokens[i][1], tokens[i + size - 1][2]
                if not free(start, end):
                    continue
                phrase = normalize(text[start:end])
                for prefix in STRIP_PREFIXES:
                    if phrase.startswith(prefix):
                        phrase = phrase[len(prefix):]
                if len(phrase) < FUZZY_MIN_LEN:
                    continue
                hit = process.extractOne(phrase, self.fuzzy_keys, scorer=fuzz.ratio,
                                         score_cutoff=FUZZY_MIN_SCORE)
                if hit is None:
                    continue
                alias, score, _ = hit
                mentions.append(Mention(text[start:end], self.index[alias], "fuzzy", float(score), start, end))
                taken.append((start, end))

        return sorted(mentions, key=lambda m: m.start)

    # ── resolving one argument ───────────────────────────────────────────────

    def resolve(self, text: str) -> Resolution:
        """Resolve a value meant to name exactly one port (a tool argument, a URL slug)."""
        if text in self.names:
            return Resolution(text, (text,), "exact", 100.0)
        key = normalize(text).replace("-", " ")
        for prefix in STRIP_PREFIXES:
            if key.startswith(prefix):
                key = key[len(prefix):]
        if key in self.index:
            names = self.index[key]
            port = names[0] if len(names) == 1 else None
            return Resolution(port, names, "alias", 100.0)
        mentions = self.extract(text)
        if not mentions and self.fuzzy and len(key) >= 4:
            hit = process.extractOne(key, self.fuzzy_keys, scorer=fuzz.WRatio, score_cutoff=86.0)
            if hit:
                alias, score, _ = hit
                mentions = [Mention(text, self.index[alias], "fuzzy", float(score))]
        if not mentions:
            return Resolution(None)
        candidates = tuple(dict.fromkeys(p for m in mentions for p in m.ports))
        port = candidates[0] if len(candidates) == 1 else None
        best = max(mentions, key=lambda m: m.score)
        return Resolution(port, candidates, best.method, best.score, mentions)


@lru_cache(maxsize=1)
def default_resolver() -> PortResolver:
    from dockwise.ports import registry

    return PortResolver(registry.load().to_dict("records"))
