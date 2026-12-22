"""Find and resolve port names in free text.

Users write "LA/LB", "NOLA", "port of savanah", "USHOU" or "Long Beach"; tools need
a registry row. v2 matched with three hand-kept alias lists that disagreed with
each other. This resolver builds one alias index from the registry plus a short
curated list, and matches in passes:

1. UN/LOCODE tokens ("USHOU", "US SAV", "us-chs"), which are unambiguous.
2. Exact alias n-grams, longest first, so "new orleans" beats "orleans"; a token
   joined with a slash ("tacoma/seattle") is also tried part by part.
3. Typos: an n-gram within a small edit distance (optimal string alignment,
   so a swapped pair of letters is one edit) of an alias with the same number
   of words and the same first letter: one edit for words up to 7 letters,
   two for longer ones. Requiring the same word count stops "fair port" from
   becoming Fairport and "Gulf port" from becoming Gulfport.

Then every mention is checked against its context:

* Aliases that are also ordinary words ("mobile", "anchorage", "reserve") match
  only when capitalised or standing alone, so "is there a mobile app" finds no port.
* Phrases that contain a port name but mean something else ("Lake Erie",
  "West Virginia", "Delaware corporation") are blocked before matching.
* A place written right after the name overrides it: "Aberdeen, Scotland",
  "Vancouver BC" and "Salem in Oregon" are not the registry ports, and
  "Wilmington, North Carolina" settles which Wilmington.
* A name followed by "from our team", "says" or a company word ("Norfolk
  Southern", "Empire Wind") is a person or a company, not a port.

A name shared by several ports ("portland", "wilmington") is reported as
ambiguous with every candidate, rather than silently picking one, unless a state
named in the sentence settles it. Names for several ports at once come back as
a group ("NWSA", "the two Portlands") or an area ("Puget Sound", "Hampton Roads").

`resolve` reads a value meant to name one port (a tool argument, a URL slug) by
the same rules: an exact alias, else the mentions above, typos included. Nothing
looser: a value made only of words that name no particular port ("port",
"harbor", "north beach", "texas ports"), a state or a country is refused rather
than matched to the nearest name ("texas" is not Texas City).

`places` finds what a sentence names that is not a covered port: ports and
countries abroad ("Rotterdam", "China", "Aberdeen, Scotland") and, when the
sentence names no covered port at all, US states and capitalised names where a
place is expected ("what about Springfield?"), so the advisor can say a place is
not covered instead of answering for some other port.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field, replace
from functools import lru_cache

from rapidfuzz.distance import OSA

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
    "Port of Virginia": ("port of virginia", "virginia", "norfolk international terminals"),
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
    "San Diego": ("san diego",),
    "San Francisco": ("san francisco",),
    "Portland, ME": ("portland me", "portland maine"),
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
    "Dutch Harbor": ("dutch harbor", "unalaska", "usdut"),
    "Aberdeen": ("grays harbor", "port of grays harbor"),
    "Davisville Depot": ("davisville", "quonset", "quonset point"),
    "Fourchon": ("port fourchon",),
    "Fernandina": ("fernandina beach", "usfeb"),
    "Albany": ("port of albany", "usalb"),
    "Wilmington, NC": ("wilmington nc", "wilmington north carolina", "usilm"),
    "Wilmington, DE": ("wilmington de", "wilmington delaware", "usilg"),
    "Portland, OR": ("portland or", "portland oregon", "uspdx"),
    "Richmond, CA": ("richmond", "richmond ca", "richmond california", "usrch"),  # Richmond, VA is not in PortWatch
    "Vancouver": ("vancouver", "vancouver wa", "port of vancouver usa"),  # Vancouver, BC is not a US port
    "Canaveral Harbor": ("port canaveral", "canaveral", "cape canaveral", "uspcv"),
}

# Names that several ports answer to. The user means one of them, so the advisor asks which.
AMBIGUOUS: dict[str, tuple[str, ...]] = {
    "portland": ("Portland, OR", "Portland, ME"),
    "wilmington": ("Wilmington, DE", "Wilmington, NC"),
}
# Names for several ports at once: an alliance that runs them together. A plural of an
# ambiguous name ("the two Portlands") is read the same way.
GROUPS: dict[str, tuple[str, ...]] = {
    "northwest seaport alliance": ("Seattle", "Tacoma"),
    "nwsa": ("Seattle", "Tacoma"),
}
# Bodies of water and regions that hold several ports. They are not port names, so they come
# back as areas: the advisor answers across their ports, and the mention metric does not
# count them as ports (docs/experiments/EXP-07-nlp.md).
AREAS: dict[str, tuple[str, ...]] = {
    "bay area": ("Oakland", "San Francisco", "Richmond, CA"),
    "sf bay": ("Oakland", "San Francisco", "Richmond, CA"),
    "san francisco bay": ("Oakland", "San Francisco", "Richmond, CA"),
    "puget sound": ("Seattle", "Tacoma", "Everett (US-WA)"),
    "hampton roads": ("Port of Virginia", "Norfolk", "Newport News"),
    "columbia river": ("Portland, OR", "Vancouver", "Longview", "Kalama"),
    "delaware river": ("Philadelphia", "Wilmington, DE", "Marcus Hook", "Chester"),
    "sabine neches": ("Beaumont", "Port Arthur", "Sabine Pass"),
    "lower mississippi": ("New Orleans", "South Louisiana", "Baton Rouge", "Plaquemines"),
    "chicago area": ("Chicago", "Calumet Harbor", "Indiana Harbor", "Burns Harbour", "Gary", "Buffington"),
}

# Aliases that are also ordinary words, first names or states: matched only when capitalised,
# written as "port of ...", or standing alone. Proper names that mean nothing else ("kodiak",
# "toledo") are not listed: people type them in lower case and mean the port.
COMMON_WORDS = {
    "mobile", "anchorage", "reserve", "reserve la", "loop", "corpus", "empire", "manatee", "rodeo",
    "everglades", "freeport", "fall river", "sabine", "virginia", "delaware", "salem", "chester",
    "monroe", "gary", "elizabeth", "sydney", "manchester", "newark", "erie",
}
# A name that starts with one of these and is written "south Louisiana" (first word in lower
# case, a later one capitalised) is a description of a region, not the port's name.
DESCRIPTORS = {"south", "north", "east", "west", "lower", "upper", "southern", "northern", "eastern",
               "western", "central"}

# Phrases that contain a port name but mean something else. Blocked before matching.
NOT_PORTS = (
    "lake erie", "erie canal", "west virginia", "norfolk southern", "empire wind", "empire state",
    "delaware corporation", "delaware llc", "delaware inc", "delaware law", "delaware court",
    "mobile app", "mobile apps", "mobile phone", "mobile phones", "mobile device", "mobile site",
    "mobile version", "mobile data",
)
NOT_PORTS_RE = re.compile(r"\b(?:" + "|".join(re.escape(p) for p in NOT_PORTS) + r")\b", re.IGNORECASE)
# Words right after a name that make it a person ("Gary from our ops team", "Savannah says")
# or a company ("Norfolk Southern", "Empire Wind").
NOT_A_PLACE_AFTER = re.compile(
    r"\s+(?:from\s+(?:our|my|your|their)\b|from\s+the\s+\w+\s+(?:team|desk|office|department)\b|"
    r"says\b|said\b|asked\b|told\b|mentioned\b|wrote\b|thinks\b|wants\b|"
    r"southern\b|corporation\b|corp\b|inc\b|llc\b|wind\b|energy\b|airlines?\b)",
    re.IGNORECASE,
)

# The state (or province) of each registry port, to read qualifiers such as
# "Charleston, West Virginia" or "Wilmington, NC". Checked against the coordinates.
PORT_STATES: dict[str, tuple[str, ...]] = {
    "Aberdeen": ("WA",), "Albany": ("NY",), "Anacortes": ("WA",), "Anchorage": ("AK",), "Ashtabula": ("OH",),
    "Baltimore": ("MD",), "Barbor's Point": ("HI",), "Baton Rouge": ("LA",), "Bay City": ("MI",),
    "Beaumont": ("TX",), "Bellingham": ("WA",), "Benicia": ("CA",), "Boston": ("MA",),
    "Bridgeport (US-CT)": ("CT",), "Brownsville (US-PA)": ("TX",), "Brunswick": ("GA",), "Buffington": ("IN",),
    "Burns Harbour": ("IN",), "Calcasieu Pass LNG Terminal": ("LA",), "Calumet Harbor": ("IL",),
    "Canaveral Harbor": ("FL",), "Charleston": ("SC",), "Cherry Point": ("WA",), "Chester": ("PA",),
    "Chicago": ("IL",), "Cleveland": ("OH",), "Conneaut": ("OH",), "Corpus Christi": ("TX",),
    "Davisville Depot": ("RI",), "Delaware": ("DE",), "Detroit": ("MI",), "Dominion Cove Point": ("MD",),
    "Duluth": ("MN", "WI"), "Dutch Harbor": ("AK",), "EL Segundo": ("CA",), "Empire": ("OR",), "Erie": ("PA",),
    "Everett (US-WA)": ("WA",), "Fairless Hills": ("PA",), "Fairport": ("OH",), "Fall River": ("MA",),
    "Fernandina": ("FL",), "Fourchon": ("LA",), "Freeport (US-FL)": ("TX",), "Galveston": ("TX",),
    "Gary": ("IN",), "Grand Haven": ("MI",), "Green Bay": ("WI",), "Gulfport": ("MS",), "Hilo": ("HI",),
    "Honolulu": ("HI",), "Houston (US-TX)": ("TX",), "Indiana Harbor": ("IN",), "Jacksonville": ("FL",),
    "Kalama": ("WA",), "Key West": ("FL",), "Kodiak": ("AK",), "Lake Charles": ("LA",), "Longview": ("WA",),
    "Los Angeles-Long Beach": ("CA",), "Manchester": ("WA",), "Manitowoc": ("WI",), "Marcus Hook": ("PA",),
    "Menominee": ("MI", "WI"), "Miami": ("FL",), "Milwaukee": ("WI",), "Mobile": ("AL",), "Monroe": ("MI",),
    "Morehead City": ("NC",), "New Bedford": ("MA",), "New Haven": ("CT",), "New Orleans": ("LA",),
    "New York-New Jersey": ("NY", "NJ"), "Newport News": ("VA",), "Nikiski": ("AK",), "Norfolk": ("VA",),
    "Oakland": ("CA",), "Palm Beach": ("FL",), "Panama City": ("FL",), "Pascagoula": ("MS",),
    "Pensacola": ("FL",), "Philadelphia": ("PA",), "Plaquemines": ("LA",), "Port Aransas": ("TX",),
    "Port Arthur": ("TX",), "Port Everglades": ("FL",), "Port Hueneme": ("CA",), "Port Lavaca": ("TX",),
    "Port Manatee": ("FL",), "Port of Virginia": ("VA",), "Portland, ME": ("ME",), "Portland, OR": ("OR",),
    "Portmouth": ("NH",), "Presque Isle": ("MI",), "Providence": ("RI",), "Richmond, CA": ("CA",),
    "Rodeo": ("CA",), "Sabine Pass": ("TX",), "Salem": ("NJ",), "San Diego": ("CA",), "San Francisco": ("CA",),
    "Sandusky": ("OH",), "Savannah": ("GA",), "Searsport": ("ME",), "Seattle": ("WA",),
    "South Louisiana": ("LA",), "Stockton": ("CA",), "Swanport": ("AK",), "Sydney": ("NS",), "Tacoma": ("WA",),
    "Tampa Port": ("FL",), "Texas City": ("TX",), "Toledo": ("OH",), "Two Harbors": ("MN",),
    "United States - Offshore Oil Terminal 1": ("LA",), "Vancouver": ("WA",), "Wilmington, DE": ("DE",),
    "Wilmington, NC": ("NC",),
}
STATE_NAMES = {
    "alabama": "AL", "alaska": "AK", "arizona": "AZ", "arkansas": "AR", "california": "CA", "colorado": "CO",
    "connecticut": "CT", "delaware": "DE", "florida": "FL", "georgia": "GA", "hawaii": "HI", "idaho": "ID",
    "illinois": "IL", "indiana": "IN", "iowa": "IA", "kansas": "KS", "kentucky": "KY", "louisiana": "LA",
    "maine": "ME", "maryland": "MD", "massachusetts": "MA", "michigan": "MI", "minnesota": "MN",
    "mississippi": "MS", "missouri": "MO", "montana": "MT", "nebraska": "NE", "nevada": "NV",
    "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC",
    "north dakota": "ND", "ohio": "OH", "oklahoma": "OK", "oregon": "OR", "pennsylvania": "PA",
    "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", "tennessee": "TN", "texas": "TX",
    "utah": "UT", "vermont": "VT", "virginia": "VA", "washington": "WA", "west virginia": "WV",
    "wisconsin": "WI", "wyoming": "WY", "nova scotia": "NS",
}
STATE_CODES = set(STATE_NAMES.values())
FOREIGN = {
    "canada", "british columbia", "ontario", "quebec", "new brunswick", "newfoundland", "mexico", "panama",
    "bahamas", "the bahamas", "jamaica", "cuba", "scotland", "england", "britain", "great britain", "wales",
    "ireland", "united kingdom", "the uk", "australia", "new south wales", "new zealand", "spain", "portugal",
    "france", "germany", "netherlands", "belgium", "italy", "greece", "turkey", "china", "japan", "korea",
    "south korea", "taiwan", "india", "singapore", "philippines", "brazil", "chile", "peru", "colombia",
    "argentina", "south africa",
}
FOREIGN_CODES = {"BC", "UK", "U.K.", "NSW", "ON", "QC", "UAE"}
# A registry port outside the US: a foreign qualifier naming its own country is consistent.
FOREIGN_HOMES = {"Sydney": {"canada"}}
# Registry ports with a better-known namesake abroad. Naming that country anywhere in the
# sentence ("our UK office in Manchester") rules the port out, unless its state is named too.
FOREIGN_NAMESAKES: dict[str, tuple[str, ...]] = {
    "Aberdeen": ("scotland", "united kingdom", "britain", "great britain", "UK", "U.K."),
    "Manchester": ("england", "united kingdom", "britain", "great britain", "UK", "U.K."),
    "Sydney": ("australia", "new south wales", "NSW"),
    "Vancouver": ("canada", "british columbia", "BC"),
    "Freeport (US-FL)": ("bahamas", "grand bahama"),
}
# Places that settle an ambiguous name when they appear anywhere in the sentence.
STATE_HINTS = {"cape fear": "NC", "casco bay": "ME", "willamette": "OR"}
STATES_ANYWHERE_RE = re.compile(
    r"\b(" + "|".join(sorted(map(re.escape, {**STATE_NAMES, **STATE_HINTS}), key=len, reverse=True)) + r")\b"
)
QUALIFIER_SEP_RE = re.compile(r"\s*,\s*|\s*\(\s*|\s+in\s+(?:the\s+state\s+of\s+)?|\s+", re.IGNORECASE)
PLACE_RE = re.compile(r"[A-Za-z][A-Za-z.]*(?: [A-Za-z][A-Za-z.]*){0,2}")
LIST_GOES_ON_RE = re.compile(r"\s*(?:,|/|&|\band\b|\bor\b|\bvs\b|\bversus\b)", re.IGNORECASE)

# Words that name no particular port. A value to resolve made only of these, perhaps with a state,
# a country or a region ("port", "the harbor", "north beach", "texas ports"), is refused, not matched
# to the nearest registry name. Registry names made of them ("Bay City", "Green Bay") are aliases,
# which are looked up first.
GENERIC_WORDS = frozenset({
    "port", "ports", "seaport", "seaports", "harbor", "harbors", "harbour", "harbours", "terminal", "terminals",
    "beach", "bay", "city", "point", "island", "islands", "river", "lake", "lakes", "sound", "gulf", "coast",
    "coastal", "channel", "pass", "inlet", "cove", "creek", "head", "hook", "haven", "fort", "ft", "cape",
    "north", "south", "east", "west", "northern", "southern", "eastern", "western", "central", "upper",
    "lower", "great", "new", "san", "santa", "saint", "st", "the", "of", "and", "us", "usa", "u.s", "united",
    "states", "america", "american", "pacific", "atlantic", "area", "region", "county", "state",
})

# Major ports abroad, as people name them, so that a question about one is told it is not covered
# instead of being answered for some other port. Names a registry port shares (Sydney, Vancouver,
# Aberdeen, Manchester, Freeport, Portland, Richmond) are left to the context rules, and names a
# US town shares (Melbourne, Kingston, Halifax, Valencia, Hamburg, London) are left out.
WORLD_PORTS = frozenset({
    "rotterdam", "antwerp", "bremerhaven", "felixstowe", "southampton", "le havre", "algeciras", "barcelona",
    "piraeus", "genoa", "gioia tauro", "marseille", "gdansk", "gothenburg", "zeebrugge", "tanger med",
    "tangier", "port said", "jebel ali", "dubai", "abu dhabi", "jeddah", "salalah", "colombo", "mumbai",
    "nhava sheva", "mundra", "chennai", "karachi", "port klang", "tanjung pelepas", "jakarta", "tanjung priok",
    "laem chabang", "ho chi minh city", "cai mep", "haiphong", "manila", "hong kong", "shanghai", "ningbo",
    "shenzhen", "yantian", "guangzhou", "qingdao", "tianjin", "xiamen", "dalian", "busan", "pusan",
    "kaohsiung", "tokyo", "yokohama", "kobe", "nagoya", "osaka", "brisbane", "fremantle", "auckland", "durban",
    "cape town", "lagos", "mombasa", "santos", "buenos aires", "callao", "cartagena", "manzanillo",
    "lazaro cardenas", "veracruz", "balboa", "montreal", "prince rupert", "lisbon", "sines",
})
# STATE_NAMES also holds the province of the one registry port abroad (Sydney, Nova Scotia).
PROVINCES_ABROAD = {"nova scotia"}
# Phrases with a country or state inside that do not name that place.
NOT_PLACES = ("gulf of mexico", "gulf of america", "panama canal", "panama city", "new england", "jamaica bay",
              "turkey point")
NOT_PLACES_RE = re.compile(r"\b(?:" + "|".join(map(re.escape, NOT_PLACES)) + r")\b", re.IGNORECASE)
PLACE_NAMES_RE = re.compile(
    r"(?<![A-Za-z])(" + "|".join(sorted(map(re.escape, FOREIGN | WORLD_PORTS | set(STATE_NAMES)),
                                         key=len, reverse=True)) + r")(?![A-Za-z])", re.IGNORECASE)
# Country codes. Most are ordinary letters too ("ON", "BC"), so only right after a capitalised
# name ("Vancouver BC", "Toronto, ON"); these few also anywhere.
FOREIGN_CODES_ANYWHERE = {"UK", "U.K.", "UAE"}
FOREIGN_CODE_RE = re.compile(r"(?<![A-Za-z.])(" + "|".join(map(re.escape, sorted(FOREIGN_CODES, key=len,
                                                                                 reverse=True))) + r")(?![A-Za-z])")
AFTER_NAME_RE = re.compile(r"[A-Z][\w.'-]*,?\s+$")
NAME_BEFORE_RE = re.compile(r"(?:\b[Tt]he\s+)?([A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*){0,2})\s*,?\s*$")
# A capitalised name where a place is expected: after a preposition or list word ("at Springfield",
# "and Shelbyville", "how busy is Smallville"), or as the whole of a follow-up ("what about Ogden?").
TITLE_WORDS = r"[A-Z][a-zA-Z.'-]*(?:\s+[A-Z][a-zA-Z.'-]*){0,2}"
SLOT_PLACE_RE = re.compile(
    r"(?<![A-Za-z])(?i:at|in|for|about|near|of|to|from|and|or|vs\.?|versus|than|off|outside|into|around|is|"
    r"are|compare|between|with)\s+(?:(?i:the)\s+)?(" + TITLE_WORDS + r")")
BARE_PLACE_RE = re.compile(
    r"^\s*(?:(?i:and|so|ok(?:ay)?|now|then)\s+)?(?:(?i:what|how)\s+(?i:about)\s+|(?i:same)\s+(?i:for)\s+)?"
    r"(" + TITLE_WORDS + r")(?:\s+(?i:then|too|instead|please))?\s*[?.!]*\s*$")
# Capitalised words that are not places: dates and seasons, greetings and question words, regions
# (answered as regions), ship types, and the data sources and terms the advisor itself uses.
NOT_PLACE_WORDS = frozenset({
    "january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
    "november", "december", "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "today", "tomorrow",
    "yesterday", "tonight", "now", "next", "last", "this", "week", "month", "year", "weekend", "christmas",
    "thanksgiving", "easter", "ramadan", "halloween", "spring", "summer", "autumn", "winter", "hurricane",
    "storm", "tropical", "hi", "hello", "hey", "thanks", "thank", "ok", "okay", "yes", "no", "why", "how",
    "what", "when", "where", "who", "which", "please", "sure", "great", "cool", "nice", "really", "help", "bye",
    "i", "me", "my", "you", "your", "we", "our", "it", "they", "them", "the", "a", "an", "gulf", "coast",
    "east", "west", "north", "south", "pacific", "atlantic", "caribbean", "port", "ports", "harbor",
    "ship", "ships", "vessel", "vessels", "tanker", "tankers", "container", "containers", "containership",
    "containerships", "cargo", "bulk", "bulker", "bulkers", "car", "lng", "lpg", "teu", "feu", "ais", "noaa",
    "portwatch", "bts", "usace", "imf", "uscg", "marinecadastre", "dockwise", "un", "locode", "mmsi", "imo",
    "eta", "us", "usa", "u.s.", "america", "american", "status", "forecast", "queue",
})

STRIP_PREFIXES = ("the port of ", "port of ", "the ")
# "USHOU", "US HOU", "US-HOU" or "us-hou"; not "us hou", which is more likely two words.
LOCODE_RE = re.compile(r"\b(US)([\s-]?)([A-Z0-9]{3})\b", re.IGNORECASE)
WORD_RE = re.compile(r"[a-z0-9][a-z0-9.'/-]*", re.IGNORECASE)
PART_RE = re.compile(r"[a-z0-9][a-z0-9.'-]*", re.IGNORECASE)
MAX_NGRAM = 5
FUZZY_MIN_LEN = 6
FUZZY_STOPWORDS = {"settle", "settles", "savanna", "savannas"}  # English words one edit from a port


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
    """A port found in text.

    `kind` says how to read `ports`: "port" (one port), "ambiguous" (one of these, ask
    which), "group" (all of these: "NWSA", "the two Portlands") or "area" (a body of water
    or region holding these ports: "Puget Sound").
    """

    text: str
    ports: tuple[str, ...]
    method: str  # locode | alias | fuzzy
    score: float
    start: int = 0
    end: int = 0
    kind: str = "port"

    @property
    def ambiguous(self) -> bool:
        return len(self.ports) > 1 and self.kind not in ("group", "area")


@dataclass(frozen=True)
class Place:
    """A place named in text that is not a port the resolver covers.

    `kind`: "foreign" (a port, country or province abroad), "state" (a US state) or "unknown"
    (a capitalised name where a place was expected, that matches nothing).
    """

    text: str
    kind: str
    start: int
    end: int


@dataclass
class Resolution:
    port: str | None
    candidates: tuple[str, ...] = ()
    method: str | None = None
    score: float = 0.0
    mentions: list[Mention] = field(default_factory=list)


@dataclass(frozen=True)
class Qualifier:
    """A place written right after a name: "Wilmington, NC", "Aberdeen, Scotland", "Salem in Oregon"."""

    place: str
    state: str | None  # two-letter state or province code; None for a foreign country
    named: bool  # spelled out ("West Virginia") rather than a code ("WV")
    strong: bool  # "in Oregon", or not followed by more list items: safe to rule a port out
    start: int
    end: int

    @property
    def foreign(self) -> bool:
        return self.state is None


def qualifier(text: str, end: int) -> Qualifier | None:
    sep = QUALIFIER_SEP_RE.match(text, end)
    place = PLACE_RE.match(text, sep.end()) if sep else None
    if place is None:
        return None
    words = place.group(0).split(" ")
    found: tuple[str, str | None, bool, int] | None = None
    for n in range(len(words), 0, -1):
        phrase = " ".join(words[:n])
        key = phrase.lower().rstrip(".")
        if key in FOREIGN:
            found = (key, None, True, len(phrase))
        elif key in STATE_NAMES:
            found = (key, STATE_NAMES[key], True, len(phrase))
        if found:
            break
    first = words[0]
    if found is None and (first in FOREIGN_CODES or first.rstrip(".") in FOREIGN_CODES):
        found = (first, None, False, len(first))
    elif found is None and len(first.rstrip(".")) == 2 and first.isupper() and first.rstrip(".") in STATE_CODES:
        found = (first.rstrip("."), first.rstrip("."), False, len(first))
    if found is None:
        return None
    key, state, named, length = found
    q_end = place.start() + length
    strong = " in " in f" {sep.group(0).lower()} " or not LIST_GOES_ON_RE.match(text, q_end)
    return Qualifier(key, state, named, strong, place.start(), q_end)


def states_named(text: str) -> set[str]:
    """States written anywhere in `text` ("on the Cape Fear River" counts as North Carolina)."""
    hints = {**STATE_NAMES, **STATE_HINTS}
    return {hints[m.group(1)] for m in STATES_ANYWHERE_RE.finditer(normalize(text))}


class PortResolver:
    def __init__(self, ports: list[dict], curated: bool = True, fuzzy: bool = True, context: bool = True):
        """`ports`: registry rows with at least name, display_name, slug, locode.

        `curated` (shipping nicknames, shared names), `fuzzy` (typo matching) and `context`
        (the checks on the words around a name) can be switched off to measure what each
        adds (docs/experiments/EXP-07-nlp.md).
        """
        self.names = {p["name"] for p in ports}
        # how each port is shown to users ("Everett, WA" for "Everett (US-WA)")
        self.display = {p["name"]: p.get("display_name") if isinstance(p.get("display_name"), str) and
                        p.get("display_name") else p["name"] for p in ports}
        self.fuzzy = fuzzy
        self.context = context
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
        # A bare city name shared by several registry entries stays ambiguous.
        self.index = {alias: tuple(sorted(names)) for alias, names in index.items()}
        self.kinds = {alias: "ambiguous" if len(names) > 1 else "port" for alias, names in self.index.items()}
        for table, kind in ((AMBIGUOUS, "ambiguous"), (GROUPS, "group"), (AREAS, "area")) if curated else ():
            for alias, names in table.items():
                known = tuple(sorted(n for n in names if n in self.names))
                if known:
                    self.index[normalize(alias)] = known
                    self.kinds[normalize(alias)] = kind if len(known) > 1 else "port"
        # Typo candidates, keyed by word count and first letter (see _near).
        self.near: dict[tuple[int, str], list[str]] = {}
        for alias in self.index:
            if len(alias) >= FUZZY_MIN_LEN and alias not in COMMON_WORDS:
                self.near.setdefault((len(alias.split()), alias[0]), []).append(alias)

    # ── finding mentions ──────────────────────────────────────────────────────

    def extract(self, text: str) -> list[Mention]:
        """Every port mentioned in `text`, left to right, without overlaps."""
        mentions: list[Mention] = []
        taken = [m.span() for m in NOT_PORTS_RE.finditer(text)] if self.context else []

        def free(start: int, end: int) -> bool:
            return all(end <= a or start >= b for a, b in taken)

        def keep(mention: Mention) -> None:
            mentions.append(mention)
            taken.append((mention.start, mention.end))

        for match in LOCODE_RE.finditer(text):
            us, sep, code = match.groups()
            name = self.locodes.get("US" + code.upper())
            if name and (sep == "-" or (us == "US" and code.isupper())) and free(*match.span()):
                keep(Mention(match.group(0), (name,), "locode", 100.0, *match.span()))

        tokens = self._tokens(text)
        whole = normalize(text)
        for size in range(MAX_NGRAM, 0, -1):
            for i in range(len(tokens) - size + 1):
                start, end = tokens[i][0], tokens[i + size - 1][1]
                if not free(start, end):
                    continue
                alias, explicit, plural = self._lookup(text[start:end])
                if alias is None or not (explicit or self._written_as_name(text, start, end, alias, whole)):
                    continue
                kind = "group" if plural else self.kinds[alias]
                keep(Mention(text[start:end], self.index[alias], "alias", 100.0, start, end, kind))

        for size in range(min(3, MAX_NGRAM), 0, -1) if self.fuzzy else ():
            for i in range(len(tokens) - size + 1):
                start, end = tokens[i][0], tokens[i + size - 1][1]
                if not free(start, end):
                    continue
                phrase = normalize(text[start:end])
                for prefix in STRIP_PREFIXES:
                    if phrase.startswith(prefix):
                        phrase = phrase[len(prefix):]
                        break
                hit = self._near(phrase)
                if hit is not None:
                    alias, distance = hit
                    keep(Mention(text[start:end], self.index[alias], "fuzzy", 100.0 - 10.0 * distance,
                                 start, end, self.kinds[alias]))

        mentions.sort(key=lambda m: m.start)
        return self._in_context(text, mentions) if self.context else mentions

    def _tokens(self, text: str) -> list[tuple[int, int]]:
        """Word spans. "Tacoma/Seattle" becomes two words unless the whole thing is an alias ("LA/LB")."""
        spans: list[tuple[int, int]] = []
        for m in WORD_RE.finditer(text):
            if "/" in m.group(0) and normalize(m.group(0)) not in self.index:
                spans += [(m.start() + p.start(), m.start() + p.end()) for p in PART_RE.finditer(m.group(0))]
            else:
                spans.append(m.span())
        return spans

    def _lookup(self, span: str) -> tuple[str | None, bool, bool]:
        """The alias `span` names, whether it was written "port of ...", and whether it was a
        plural of an ambiguous name ("Portlands")."""
        phrase = normalize(span)
        keys = [(phrase, False)] + [(phrase[len(p):], "port" in p) for p in STRIP_PREFIXES if phrase.startswith(p)]
        for key, explicit in keys:
            for variant in dict.fromkeys((key, key.replace("-", " "))):
                if variant in self.index:
                    return variant, explicit, False
                if variant.endswith("s") and self.kinds.get(variant[:-1]) == "ambiguous":
                    return variant[:-1], explicit, True
        return None, False, False

    def _written_as_name(self, text: str, start: int, end: int, alias: str, whole: str) -> bool:
        """Whether the casing says this is the name: "Mobile" not "mobile app", "South Louisiana"
        not "south Louisiana". All-lower-case text, and a question that is only the name, pass."""
        if not self.context:
            return alias not in COMMON_WORDS or alias == whole or text[start].isupper()
        span = text[start:end]
        if alias in COMMON_WORDS and alias != whole and not text[start].isupper():
            return False
        words = alias.split()
        return not (len(words) > 1 and words[0] in DESCRIPTORS and span[0].islower()
                    and any(c.isupper() for c in span))

    def _near(self, phrase: str) -> tuple[str, int] | None:
        """The alias a typo was meant to be: optimal-string-alignment distance (a swapped pair
        of letters counts as one edit) of at most 1 for names up to 7 letters and 2 for longer
        ones, with the same number of words and the same first letter. None if two ports tie."""
        if len(phrase) < FUZZY_MIN_LEN or phrase in FUZZY_STOPWORDS or phrase in self.index:
            return None  # an exact alias was already accepted or turned down by the alias pass
        hits = []
        for alias in self.near.get((len(phrase.split()), phrase[0]), ()):
            limit = 1 if len(alias) <= 7 else 2
            distance = OSA.distance(phrase, alias, score_cutoff=limit)
            if distance <= limit:
                hits.append((distance, alias))
        if not hits:
            return None
        hits.sort()
        best_distance, best = hits[0]
        if any(d == best_distance and self.index[a] != self.index[best] for d, a in hits[1:]):
            return None
        return best, best_distance

    def _in_context(self, text: str, mentions: list[Mention]) -> list[Mention]:
        """Drop or narrow mentions using the words around them (see the module docstring)."""
        named = states_named(text)
        dropped: set[int] = set()
        kept: list[Mention] = []
        for i, m in enumerate(mentions):
            if i in dropped or (m.kind not in ("group", "area") and NOT_A_PLACE_AFTER.match(text, m.end)):
                continue
            if m.kind in ("group", "area"):
                kept.append(m)
                continue
            q = qualifier(text, m.end)
            inside = []
            if q is not None:
                overlapping = [j for j, o in enumerate(mentions) if j != i and o.start < q.end and o.end > q.start]
                if any(mentions[j].end > q.end for j in overlapping):
                    q = None  # "Houston, Texas City": the next words are a port, not a place
                else:
                    inside = overlapping
            settled = False
            if q is not None and q.foreign:
                if not any(q.place in FOREIGN_HOMES.get(p, ()) for p in m.ports):
                    continue  # "Aberdeen, Scotland", "Vancouver BC"
                dropped.update(inside)
                settled = True
            elif q is not None:
                here = tuple(p for p in m.ports if q.state in PORT_STATES.get(p, ()))
                if here:
                    m = _narrow(m, here)
                    dropped.update(inside)  # "Albany, New York" is one port, not two
                    settled = True
                elif q.named and q.strong and not inside:
                    continue  # "Charleston, West Virginia", "Salem in Oregon"
            at_home = settled or any(set(PORT_STATES.get(p, ())) & named for p in m.ports)
            if not at_home and any(_named_abroad(text, p) for p in m.ports):
                continue  # "our UK office in Manchester"
            if m.ambiguous and named:
                here = tuple(p for p in m.ports if set(PORT_STATES.get(p, ())) & named)
                if here:
                    m = _narrow(m, here)  # "Wilmington on the Cape Fear River"
            kept.append(m)
        return kept

    # ── places that are not covered ports ───────────────────────────────────

    def places(self, text: str, mentions: list[Mention] | None = None) -> list[Place]:
        """Places named in `text` that are not covered ports, left to right (see the module docstring).

        `mentions`: the ports `extract` found in `text`, if already known. Ports abroad and countries
        are always reported; states and unknown names only when `text` names no covered port, since
        next to one they are mostly qualifiers ("Wilmington, North Carolina") or cargo origins.
        """
        mentions = self.extract(text) if mentions is None else mentions
        blocked = [(m.start, m.end) for m in mentions] + [m.span() for m in NOT_PLACES_RE.finditer(text)]
        for m in mentions:
            q = qualifier(text, m.end)
            if q is not None:
                blocked.append((q.start, q.end))  # "Sydney, Nova Scotia": the port's own province
        capitals = any(c.isupper() for c in text)
        found: list[Place] = []

        def free(start: int, end: int) -> bool:
            return all(end <= a or start >= b for a, b in blocked)

        def add(start: int, end: int, kind: str) -> None:
            before = NAME_BEFORE_RE.search(text[:start])
            if before and self._lookup(before.group(1))[0] is not None and free(before.start(1), start):
                # "Aberdeen, Scotland", "Charleston, West Virginia": the name the context rules turned
                # down, with its place; a town in a state is not the state
                start, kind = before.start(1), "unknown" if kind == "state" else kind
            found.append(Place(text[start:end], kind, start, end))
            blocked.append((start, end))

        for match in PLACE_NAMES_RE.finditer(text):
            key = match.group(1).lower()
            if not free(*match.span()) or (capitals and not match.group(1)[0].isupper()):
                continue  # "china plates", "turkey": in a sentence with capitals, places have them too
            if key in STATE_NAMES and key not in PROVINCES_ABROAD:
                if not mentions and normalize(key) not in self.index:  # "virginia" is also a port alias
                    add(*match.span(), "state")
            else:
                add(*match.span(), "foreign")
        for match in FOREIGN_CODE_RE.finditer(text):
            code = match.group(1)
            if free(*match.span()) and (code in FOREIGN_CODES_ANYWHERE or AFTER_NAME_RE.search(text[:match.start()])):
                add(*match.span(), "foreign")
        if not mentions:
            bare = BARE_PLACE_RE.match(text)
            for match in [bare] if bare else SLOT_PLACE_RE.finditer(text):
                name = match.group(1).rstrip(".")
                start, end = match.start(1), match.start(1) + len(name)
                if (free(start, end) and name.split()[0].lower() not in NOT_PLACE_WORDS
                        and self._lookup(name)[0] is None):
                    add(start, end, "unknown")
        return sorted(found, key=lambda p: p.start)

    # ── resolving one argument ───────────────────────────────────────────────

    def resolve(self, text: str) -> Resolution:
        """Resolve a value meant to name exactly one port (a tool argument, a URL slug).

        An exact name or alias, else the ports `extract` finds in it (typos by its rules). A value
        that names no particular port (`GENERIC_WORDS`, a state, a country) resolves to nothing.
        """
        if text in self.names:
            return Resolution(text, (text,), "exact", 100.0)
        phrase = normalize(text).replace("-", " ")
        key = phrase
        for prefix in STRIP_PREFIXES:
            if key.startswith(prefix):
                key = key[len(prefix):]
        for alias in dict.fromkeys((phrase, key)):  # "port of alaska" is an alias, "alaska" is not
            if alias in self.index:
                names = self.index[alias]
                port = names[0] if len(names) == 1 else None
                return Resolution(port, names, "alias", 100.0)
        if _names_no_port(key):
            return Resolution(None)
        mentions = self.extract(text)
        if not mentions:
            return Resolution(None)
        candidates = tuple(dict.fromkeys(p for m in mentions for p in m.ports))
        port = candidates[0] if len(candidates) == 1 else None
        best = max(mentions, key=lambda m: m.score)
        return Resolution(port, candidates, best.method, best.score, mentions)


def _names_no_port(key: str) -> bool:
    """Whether a normalised value is only generic words, around at most a state, country or region."""
    rest = " ".join(w for w in key.split() if w not in GENERIC_WORDS)
    return not rest or rest in STATE_NAMES or rest in FOREIGN or key in STATE_NAMES or key in FOREIGN


def _narrow(m: Mention, ports: tuple[str, ...]) -> Mention:
    return replace(m, ports=ports, kind="port" if len(ports) == 1 else m.kind)


def _named_abroad(text: str, port: str) -> bool:
    """Whether the country of `port`'s foreign namesake is named in `text`."""
    lower = normalize(text)
    for place in FOREIGN_NAMESAKES.get(port, ()):
        haystack, needle = (text, place) if place.isupper() else (lower, place)
        if re.search(rf"(?<![A-Za-z]){re.escape(needle)}(?![A-Za-z])", haystack):
            return True
    return False


@lru_cache(maxsize=1)
def default_resolver() -> PortResolver:
    """From the published serving snapshot's port table, so the API needs nothing but the
    snapshot; from the registry file when nothing is published yet (pipeline runs)."""
    from dockwise.serving import snapshot

    try:
        ports = snapshot.load().ports
    except FileNotFoundError:
        from dockwise.ports import registry

        ports = registry.load()
    return PortResolver(ports.to_dict("records"))
