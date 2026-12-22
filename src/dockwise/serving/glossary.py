"""Definitions and method notes the advisor can cite when asked "what does X mean" or "how is X measured".

A deliberately small retrieval index: about twenty hand-written entries searched
with TF-IDF cosine similarity. Each entry points at the document that holds the
full detail, so an answer can say where to read more. The entries are written to
be quoted; numbers in them are fixed facts about the method (thresholds, radii),
not data, so the advisor's grounding check treats them as citable.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import linear_kernel


@dataclass(frozen=True)
class Entry:
    key: str
    title: str
    aliases: str
    text: str
    source: str


ENTRIES: tuple[Entry, ...] = (
    Entry("waiting", "Ships waiting", "queue backlog anchor anchored waiting count congestion decide "
          "classify detect rule criteria",
          "A ship counts as waiting in an hour when it is stationary (median speed 0.5 knots or less) inside "
          "a NOAA charted anchorage, or loitering under 3 knots within a small area for at least 2 hours, "
          "within 60 nautical miles of a port, and is not at a berth. The daily figure is the average number "
          "of ships waiting across the 24 hours of the day, so 3.5 means three or four ships on average. "
          "Vessels shorter than 100 metres are left out, and so is a ship that has waited for more than 30 "
          "days: it is idle, not queueing.",
          "docs/ARCHITECTURE.md#labels"),
    Entry("at_berth", "Ships at berth", "berth dock docked moored alongside terminal",
          "A ship is at berth when it is stationary within 500 metres of a USACE dock point, or reports "
          "'moored' while stationary outside an anchorage. It is counted at the nearest port. The daily "
          "figure is the average number at berth, vessels shorter than 100 metres left out.",
          "docs/ARCHITECTURE.md#labels"),
    Entry("wait_hours", "Waiting time", "wait time how long delay hours days waited",
          "Waiting time is measured per ship: the hours between the start of a waiting spell and the start "
          "of the berth call that follows it within 24 hours. Ships that berth without waiting have a wait of "
          "zero hours. Port-day figures average the ships that reached a berth that day.",
          "docs/ARCHITECTURE.md#episodes"),
    Entry("status", "Status levels", "normal elevated high status level congested",
          "Status compares today's number of ships waiting with the port's own last 365 days: 'high' at "
          "or above that year's 90th percentile (and at least 2 ships), 'elevated' at or above the 75th "
          "percentile (and at least 1 ship), otherwise 'normal'. It depends on no model. Ports that are not "
          "monitored have no status.",
          "docs/ARCHITECTURE.md#serving"),
    Entry("normal", "Normal level", "usual typical baseline median percentile normal level",
          "The normal level of a port is the distribution of its daily ships-waiting count over the 365 days "
          "up to and including the data date: median, 75th and 90th percentiles and mean.",
          "docs/ARCHITECTURE.md#serving"),
    Entry("sources", "Data sources", "data source where data come from noaa ais portwatch bts usace",
          "Ship positions come from the NOAA MarineCadastre nationwide AIS archive (terrestrial receivers, "
          "about one position per ship per minute). The port list comes from the IMF PortWatch ports "
          "database, anchorages from NOAA charts, berths from USACE port facility records, and the official "
          "check from the US DOT Bureau of Transportation Statistics.",
          "docs/PLAN.md#6-data-sources"),
    Entry("freshness", "How current the data is", "update updated how often latest stale old live delay quarterly",
          "NOAA publishes its AIS archive quarterly, so archive-based figures describe a date months in the "
          "past; every answer states that date. A live AIS feed would make the same figures current within "
          "the hour; until it is connected, nothing here describes today.",
          "docs/PLAN.md#7-where-to-run-it"),
    Entry("ais", "AIS", "ais automatic identification system transponder position report",
          "AIS (Automatic Identification System) is the radio transponder large ships must carry. It "
          "broadcasts identity, position, speed, course and navigational status every few seconds to minutes.",
          "docs/PLAN.md#6-data-sources"),
    Entry("bts", "BTS awaiting-berth series", "bts dot official containerships awaiting berths validation",
          "The US DOT Bureau of Transportation Statistics publishes, mostly weekly, the number of "
          "containerships awaiting berths at Los Angeles-Long Beach, Savannah and other ports. It is used "
          "only to check the AIS-derived counts, never as a model input.",
          "docs/experiments/EXP-01-label-validation.md"),
    Entry("portwatch", "IMF PortWatch", "portwatch imf port calls",
          "IMF PortWatch publishes daily port calls estimated from satellite AIS for ports worldwide. Here it "
          "supplies the port registry and, with a publication lag, an arrivals signal.",
          "docs/PLAN.md#6-data-sources"),
    Entry("attribution", "Which port a waiting ship belongs to", "attribution assign which port gravity nearest",
          "A waiting ship is assigned to the port that maximises (calls by ships of its class + 1) divided by "
          "the squared distance, among ports within 60 nautical miles. Ports of neighbouring countries "
          "compete too, and a ship assigned to one of them, or lying in foreign waters, is counted at no US "
          "port. A ship at berth is simply at the nearest port.",
          "docs/ARCHITECTURE.md#labels"),
    Entry("forecast_method", "How forecasts are made", "forecast method model predict interval quantile gradient "
          "baseline ar1",
          "Forecasts of ships waiting, 1 to 14 days ahead, come from whichever method won the backtest at that "
          "horizon: a gradient-boosted quantile model trained on the port's recent queue, berth activity, "
          "arrivals and calendar, or a simple rule such as AR(1), which shrinks today's gap to the 28-day "
          "average by a fixed factor each day. The model is used at a horizon only if its backtest beats the "
          "best simple rule with 95% confidence, and every forecast says which method produced each day. "
          "Intervals are calibrated on past errors.",
          "docs/experiments/EXP-03-queue-forecast.md"),
    Entry("wait_method", "How waiting-time estimates are made", "wait estimate model probability quantile",
          "Waiting-time estimates combine the probability that a ship has to wait at all with quantiles of "
          "the wait, learned from past berth calls at the port given the queue at arrival, the ship's class "
          "and length, and the season. They are estimates for a ship arriving the day after the data date, "
          "and are made only for monitored ports that the model was trained on.",
          "docs/experiments/EXP-04-wait-time.md"),
    Entry("remaining_wait", "How long a ship already waiting may still wait", "remaining wait already waiting "
          "still how much longer berth soon queue position survival hazard",
          "For a ship already waiting, a survival model estimates the chance of reaching a berth, or of "
          "leaving without one, in each 6-hour step. It uses how long the ship has waited, how many ships of "
          "its class were waiting before it, the port's recent queue and berth activity, the ship's class and "
          "length, and the time of day and week. It is checked against each port's own record of past waits. "
          "A ship is listed under the port its anchorage belongs to; its wait ends when it berths, at that "
          "port or a neighbouring one. The model covers the wait before the first berth of a visit, for its "
          "first 14 days; other waiting ships are listed without a chance, and the list says why.",
          "docs/experiments/EXP-08-remaining-wait.md"),
    Entry("anomaly_method", "How unusual events are flagged", "anomaly surge alert unusual detection flag "
          "strike closure disruption threshold percentile",
          "A day is flagged when ships waiting are above the port's 95th percentile of the previous 365 days, "
          "and at least 2 ships: a simple threshold. Four purpose-built detectors are also computed: sudden "
          "queue surges, queues that build over several days, and drops or slow declines in ships at berth. "
          "In a test on port disruptions in 2025 and 2026, dated from Coast Guard notices, pilot logs and port "
          "statements rather than from ship positions, the detectors caught fewer of them than the threshold, "
          "so the threshold is what is shown. Either way, many short closures (fog, wind) leave no mark in a "
          "day's average, and a flag can have a cause that no list records.",
          "docs/experiments/EXP-05-anomalies.md"),
    Entry("validation", "How well the counts match official data", "accuracy validation correlation trust error",
          "The AIS count of ships tagged as container ships is compared with the BTS series. On the "
          "dates whose official counts set no rule (from 2024), it is off by less than one ship on average at "
          "Savannah and at Los Angeles-Long Beach, and by about two ships in the national total. In "
          "2021-22 the Los Angeles-Long Beach queue was held far offshore, beyond the shore receivers, and "
          "the AIS count falls well short there. The count of all cargo ships, which includes bulk carriers "
          "and car carriers, is far above the official container count at most ports.",
          "docs/experiments/EXP-01-label-validation.md"),
    Entry("limitations", "Known limitations", "limitation weakness blind spot undercount bias caveat",
          "Ships waiting beyond terrestrial AIS range (roughly 40-60 nautical miles) are missed; the "
          "headline count covers all cargo ships, of which container ships are only a part; the "
          "container-ship tag misses ships that have never berthed in the data; small ports have too few "
          "ships for stable statistics; and the archive is months old.",
          "docs/PLAN.md#5-the-new-approach"),
    Entry("monitored", "Monitored ports", "monitored coverage which ports covered list",
          "A port is monitored when, over the last year, at least one ship was at berth or waiting there on "
          "an average day, and its recorded location is in US waters. Others are listed without a status.",
          "docs/ARCHITECTURE.md#serving"),
    Entry("anchorage", "Anchorage areas", "anchorage polygon area charted",
          "Anchorages are areas charted by NOAA where ships may anchor while waiting. Stationary ships inside "
          "them, and not at a berth, are counted as waiting.",
          "docs/ARCHITECTURE.md#labels"),
    Entry("vessel_class", "Cargo ships, container ships and tankers", "cargo tanker class container bulk vessel "
          "type tag register",
          "Ships are split by their AIS type: 70-79 cargo (container ships, bulk carriers, general cargo, car "
          "carriers) and 80-89 tankers. Vessels known to be shorter than 100 metres, mostly offshore supply "
          "and harbour craft that report the same types, are left out. AIS does not say which cargo ships "
          "carry containers, so a register tags them from where they berth: a dock is a container dock when "
          "ships named for container lines account for a large enough share of its cargo berth hours, and a "
          "ship is a container ship when enough of its berth hours next to a dock are at container docks. "
          "Both shares are set each time the register is built, on ships whose names give their type. "
          "'Large cargo' (at least 200 metres) is the older, cruder proxy.",
          "docs/experiments/EXP-01-label-validation.md"),
)


@lru_cache(maxsize=1)
def _index():
    docs = [f"{e.title} {e.title} {e.aliases} {e.aliases} {e.text}" for e in ENTRIES]
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, stop_words="english")
    return vectorizer, vectorizer.fit_transform(docs)


# Question words carry no topic; "mean" in "what does X mean" otherwise matches every
# entry that mentions an average.
QUERY_NOISE = re.compile(
    r"\b(what|whats|does|do|did|is|are|was|were|mean|means|meaning|define|definition|explain|"
    r"how|you|your|the|a|an|of|by|term|word|please|tell|me|about|here|this|that)\b", re.IGNORECASE)


def search(query: str, k: int = 3, min_score: float = 0.05) -> list[dict]:
    vectorizer, matrix = _index()
    cleaned = QUERY_NOISE.sub(" ", query).strip() or query
    scores = linear_kernel(vectorizer.transform([cleaned]), matrix).ravel()
    order = scores.argsort()[::-1][:k]
    return [
        {"key": ENTRIES[i].key, "title": ENTRIES[i].title, "text": ENTRIES[i].text,
         "source": ENTRIES[i].source, "score": round(float(scores[i]), 3)}
        for i in order if scores[i] >= min_score
    ]
