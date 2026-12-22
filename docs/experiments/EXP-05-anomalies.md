# EXP-05: do the unusual-day flags catch real disruptions?

**Status:** done on the full build, and rerun after the December 2026 review.
Tested on port disruptions from 1 January 2025 to 30 September 2026, dated from
sources other than AIS. **The four detectors did not beat a plain
95th-percentile threshold, so the threshold is what is served** (section "The
gate").
**Code:** [`src/dockwise/models/anomaly.py`](../../src/dockwise/models/anomaly.py)
(`independent_events`, `evaluate`, `alert_episodes`, `gate`, `event_table`); the
event table is
[`src/dockwise/models/data/port_disruptions.json`](../../src/dockwise/models/data/port_disruptions.json);
supplement [`scripts/exp05_breakdown.py`](scripts/exp05_breakdown.py).
**Command:** `uv run dockwise models run anomaly`, then
`uv run python docs/experiments/scripts/exp05_breakdown.py`.
**Writes:** `data/processed/models/anomaly/`: `anomalies.parquet` (the served
flags), `runs.parquet` (every detector's flag runs), `events.parquet` (every
event-port pair, per detector and period), `report.md` and `card.json` (with
`gate`, `evaluation`, `evaluation_2024`, `evaluation_curated_and_portwatch` and
`by_event`).

## What

DockWise flags port-days that break from the port's own pattern, and lists them
on the Alerts page, on each port's page and in the advisor's answers. This
experiment asks whether those flags fire when a port is actually disrupted
(recall), how soon (delay), and how often they fire when nothing listed was
happening (the alert burden).

## Why

An alert list is only useful if its alerts mean something. Report 03 (R3) asks
for an event table built from independent sources, thresholds frozen on 2024
and a test on later events, a per-event table with exact binomial intervals,
and no single F1. Before this experiment the flags had been scored only on six
curated 2024 events and on IMF PortWatch's disruption list, which PortWatch
itself derives from AIS, as DockWise does. Both are weak tests: the first is
tiny, and the second shares the detectors' blind spots.

## How

### The events

A separate agent compiled [the table](../../src/dockwise/models/data/port_disruptions.json)
from public sources. It was told to cover 1 January 2024 to 30 September 2026,
to take dates only from sources that do not depend on AIS (no PortWatch,
MarineTraffic, Kpler or Global Fishing Watch), to cite at least one source it
had opened for every event, and not to invent anything. It was not given the
flags. Its sources are USCG bulletins and port-condition notices, NHC
advisories, pilot associations' closure logs (published by a ship agent),
port, union and company statements, and the trade press. Its
[notes](../../src/dockwise/models/data/port_disruptions_notes.md) record the
conventions, the searches that found nothing, the events rejected and why, and
the dates it could not pin down.

The table has 112 events: 53 in 2024, 27 in 2025 and 32 in 2026. 97 are weather
(storms, fog, wind, ice); 8 are closures (a stuck dredge, a vehicle in the
channel, a terminal fire, a collision, a capsizing, a tsunami warning, an
explosion and an allision); 3 are strikes, 2 the Key Bridge collapse, 1 a
software outage and 1 a demand shift (the spring 2025 tariff dip at Los
Angeles-Long Beach). Each lists its ports by registry name, a start and end day
(UTC, inclusive), a severity (56 full closures, 52 partial restrictions, 3 work
stoppages and the traffic drop) and a confidence in the dates (28 high, 72
medium, 12 low).

**The table was corrected after an audit.** The first version had 107 events.
The December 2026 review sampled 20 of them against their sources: 14 were
supported and 6 partly supported. Where several ports were bundled into one
event, some had taken the lead port's dates or severity. Each port now needs
its own sources, which split five events and removed ports from others. In
all, 46 of the 107 events changed in some field (section 7 of the notes). The
corrections were made after the first test results were known, but from the
sources, without looking at the flags.

The audit also added a **6-hour rule**. The first and last UTC day of an event
count only if the restriction covered at least 6 hours of that day. Otherwise
the event starts a day later or ends a day earlier. A closure that begins
minutes before the UTC day ends need not show in that day's average.

Coverage is uneven, and the notes say so. A fog or wind closure without a
named storm is listed only if it was long enough: about 18 hours without a
break, a series of at least 24 hours in all with one long suspension in it, or
at least five nights in a row. Complete pilot logs exist only for the
Sabine-Neches waterway (Port Arthur, Beaumont, Sabine Pass) and Lake Charles,
so every closure of that length is listed there. Elsewhere such closures are
probably under-listed. The Sabine log has a gap from May to November 2025.

### The detectors, frozen

Four detectors run on the daily port panel, each judging a day only against the
days before it ([ARCHITECTURE.md](../ARCHITECTURE.md#anomaly-flags)): a queue
surge (robust z-score of ships waiting), a sustained build-up (CUSUM of that
z-score), a berth-activity drop (ships at berth under half their 28-day
median) and a berth-activity decline (CUSUM on ships at berth). The baseline is
a dashboard threshold: ships waiting above the port's 95th percentile of the
previous 365 days, and at least 2 ships.

The thresholds were set on 1 January to 31 May 2024, the first days built, from
the alert rate outside known events. The module was committed on 14 December
2026, when the daily series the detectors run on covered only those five
months, and no threshold has changed since. They were not set again when the
queue counts were rebuilt. One thing in the code did change after the first
test: the z-score's spread (the MAD) now skips missing days, so the z-scores
start on 29 January 2024 instead of 26 February. That changes flags in early
2024, mostly by adding them, and none in the test period. The berth-activity
decline detector was added after looking at the Key Bridge collapse, so 2024 is
not a clean test of it.

### Scoring

Fixed before the first run, except the choice of ports, the delay and the alert
burden, whose rules the review changed:

* **Period.** Events starting from 1 January 2025 are the test. 2024 is
  reported separately as the development year.
* **Pairs.** Each (event, port) pair is scored once, at ports the panel models
  (73, chosen on their 2024 traffic) and with 56 days of history before the
  event. The table lists 249 pairs for disruptions. 28 are at ports that are
  not modelled: 17 at Calcasieu Pass LNG Terminal and the rest at Fernandina,
  Hilo, Key West, Green Bay, Gulfport and the Louisiana Offshore Oil Port. 11
  more start before 26 February 2024, too early to have the history. That
  leaves 210 pairs: 101 in 2024 and 109 in the test.
* **Events scored.** 45 of the 53 events of 2024: five start too early, and
  three are only at ports that are not modelled. 56 of the 59 of 2025-26: the
  others are the demand shift, Green Bay and Hilo.
* **Detected** if any flag of that detector is on at that port at any time from
  2 days before the event's start to 7 days after its end.
* **Delay** is the day the alert could first be raised minus the event's start,
  counted from the window's start at the earliest. A berth-activity drop needs
  two days running, so it is raised on its second day. The first run counted
  from the first flagged day.
* **Demand shifts** mark event windows but are not scored: a fall in demand is
  not a disruption.
* **Alert burden:** alert episodes per port-year that start in the period and
  overlap no listed event's window. An episode is a detector's flagged days at
  one port, with runs fewer than 7 quiet days apart merged. For the four
  detectors together, all their flagged days are pooled first. The first run
  counted single runs, and each detector's separately. The 7-day gap was chosen
  after the counts had been seen, and the comparison depends on it (see
  "Results"). Not all episodes outside events are false alarms, since the table
  misses many short closures. The share of episodes inside a window is a lower
  bound on precision.
* **Intervals:** exact (Clopper-Pearson) 95% intervals on recall.
* **Breakdowns:** by event kind, severity and confidence.

### The gate, written after the first run

The rule every model here follows ([experiments/README.md](README.md)) is that a
model ships only if it beats the best baseline with a 95% interval above zero,
and that otherwise the baseline is served and labelled as such. The flags had
never been given a gate in code. One was added after the first test run, in
the form the rule states: the four detectors are served only if they catch more
test event-port pairs than the threshold, by an exact paired (McNemar) test at
the 5% level. Otherwise the threshold's flags are served, as
`queue_above_95th_percentile`. The detectors are still computed and scored, so
that later data can test them again.

### Views chosen after the run

The supplement computes nine views, all chosen after seeing the first result,
so descriptive only:

* recall by how long the event lasted;
* recall at the ports with complete pilot logs, against the rest;
* the pairs lost because their port is not modelled;
* the detectors against the threshold on the same pairs (the gate's test);
* the threshold cut to its strongest episodes, to raise as many alerts as the
  detectors;
* a stricter match that counts a flag only if it starts inside the window;
* counts by event: an event is caught if any of its ports was flagged;
* the large events of 2024 that the detectors were built around;
* two rules that combine the threshold and the detectors.

## Results

### The test: 56 events from 2025-01-01, 109 event-port pairs

| Detector | Pairs caught | Recall (95% interval) | Median delay, days | Flag runs | Alert episodes | Episodes per port-year outside events | Episodes inside an event window |
|---|---|---|---|---|---|---|---|
| queue surge | 21 | 19.3% (12.3-27.9) | 2 | 165 | 137 | 0.93 | 13.1% |
| sustained build-up | 20 | 18.3% (11.6-26.9) | 3.5 | 260 | 201 | 1.44 | 8.5% |
| berth-activity drop | 11 | 10.1% (5.1-17.3) | 4 | 53 | 50 | 0.33 | 16.0% |
| berth-activity decline | 2 | 1.8% (0.2-6.5) | 2.5 | 25 | 23 | 0.16 | 8.7% |
| **the four together** | **34** | **31.2% (22.7-40.8)** | 2 | 385 | 297 | 2.12 | 9.1% |
| **95th-percentile threshold** | **48** | **44.0% (34.5-53.9)** | 2 | 775 | 505 | 3.65 | 7.7% |

Counted by event rather than by pair (an event counts if any of its ports was
flagged), the detectors caught 24 of the 56 events and the threshold 33.

### The gate

On the same 109 pairs, both caught 23, only the detectors 11, only the threshold
25, and neither 50. The exact paired test gives p = 0.029 **in the threshold's
favour**, so the gate serves the threshold.

That lead is not strong evidence. The p-value is close to the 5% level: with 23
pairs caught only by the threshold instead of 25, it would be 0.058. The test
also treats ports hit by the same storm as separate trials. But the decision
does not rest on it. The detectors must win to ship, and they caught fewer
pairs, so they do not ship whatever the p-value.

The threshold also raises more alerts. How many more depends on the gap used to
merge runs into episodes, so here is the count of test-period episodes at three
gaps, computed with `anomaly.alert_episodes`:

| Runs merged when fewer than | Detectors | Threshold | Threshold / detectors |
|---|---|---|---|
| 1 quiet day apart (single runs) | 385 | 775 | 2.0 |
| 7 quiet days apart (the rule used) | 297 | 505 | 1.7 |
| 28 quiet days apart | 248 | 289 | 1.2 |

The ratios are the same when only episodes outside listed events are counted.
The threshold raises more alerts at all three, but its flags bunch together
more, so a wide gap hides most of the difference.

Two of the views chosen after the run check that its lead is not just volume:

* **The same number of alerts.** Cut to its 297 strongest episodes in the test
  period (by robust z), as many as the detectors raise, the threshold catches
  38 pairs (34.9%, 26.0-44.6%) and 27 events, with 2.11 episodes per port-year
  outside events. On the same pairs, only the detectors caught 11 and only the
  cut threshold 15 (p = 0.56). At equal alert volume the two cannot be told
  apart. That holds at the other gaps too (p = 1.0 at 1 day, 0.26 at 28).
* **The flag must start inside the window**, so that a flag already on for
  weeks does not count. The detectors catch 33 pairs and the threshold 48
  (p = 0.017). Most runs are one day long (median 1 day for both).

So the test shows that the threshold catches more while alerting more. It does
not show that the threshold picks better days.

### Other rules that could be served

The gate picks between the threshold and the detectors. These are the other
choices, scored on the same 109 pairs:

| Rule | Pairs caught | Recall (95% interval) | Alert episodes | Episodes per port-year outside events |
|---|---|---|---|---|
| Either the threshold or a detector | 59 | 54.1% (44.3-63.7) | 620 | 4.49 |
| **The threshold (served)** | 48 | 44.0% (34.5-53.9) | 505 | 3.65 |
| The threshold's 297 strongest episodes | 38 | 34.9% (26.0-44.6) | 297 | 2.11 |
| The four detectors | 34 | 31.2% (22.7-40.8) | 297 | 2.12 |
| Both agree (the threshold's runs that touch a detector's) | 23 | 21.1% (13.9-30.0) | 151 | 1.04 |

They form one trade: more alerts, more events caught. None catches more with
fewer alerts, apart from the 4 pairs between the cut threshold and the
detectors, which are within noise. The two combined rules were added after the
test had been seen, so choosing one is a choice of alert volume, not a finding
that it is better.

### Where the flags fail

Breakdowns fixed before the run (the four detectors together):

| Group | Pairs | Caught | Recall (95% interval) |
|---|---|---|---|
| weather | 100 | 32 | 32.0% (23.0-42.1) |
| closure (a collision, a capsizing, a tsunami warning, an explosion, an allision) | 7 | 2 | 28.6% (3.7-71.0) |
| strike (ILWU sympathy walkout, July 2026) | 2 | 0 | 0% (0-84.2) |
| full closure | 52 | 15 | 28.8% (17.1-43.1) |
| partial restriction | 55 | 19 | 34.5% (22.2-48.6) |
| dates of high confidence | 27 | 9 | 33.3% (16.5-54.0) |
| dates of medium confidence | 76 | 24 | 31.6% (21.4-43.3) |
| dates of low confidence | 6 | 1 | 16.7% (0.4-64.1) |

Chosen after the run:

| Group | Pairs | Detectors | Threshold |
|---|---|---|---|
| events of 1-2 days | 49 | 9 (18.4%) | 18 (36.7%) |
| events of 3-6 days | 48 | 20 (41.7%) | 24 (50.0%) |
| events of 7 days or more | 12 | 5 (41.7%) | 6 (50.0%) |
| ports with complete pilot logs (Sabine-Neches, Lake Charles) | 61 | 20 (32.8%) | 26 (42.6%) |
| other ports | 48 | 14 (29.2%) | 22 (45.8%) |

The full per-event table is in `report.md`.

* **Caught by the detectors at every port,** among others: the W-Sapphire
  explosion at Baltimore (August 2025), the Brownsville channel closure after a
  capsizing (July 2025), and Winter Storm Enzo at New Orleans and Plaquemines
  and at Savannah and Charleston (January 2025). The threshold caught all of
  these but Brownsville.
* **Caught at some ports,** among others: the December 2025 fog closures, at
  Houston, Galveston, Port Arthur and Sabine Pass but not at Texas City,
  Beaumont or Lake Charles; and Tropical Storm Edouard (September 2026), at
  only one of its four ports, Port Arthur.
* **Missed by the detectors at every port,** among others: the other summer
  2026 storms (Tropical Storms Arthur, Bertha and Lala and Hurricane Lowell,
  each listed over 1-3 days; Arthur closed Houston and Galveston for under a
  day), Winter Storm Enzo at Houston, Galveston, Texas City and Freeport, the
  ILWU walkout and the Delaware River ice restrictions. Of these the threshold
  caught only Bertha, at three of its five ports, and the walkout, at Oakland.

During the tariff dip at Los Angeles-Long Beach (not scored) no detector fired.

### 2024, the development year, for contrast

| Events | Pairs | Detectors | Threshold | Episodes per port-year outside events (detectors, threshold) |
|---|---|---|---|---|
| independent table, all of 2024 | 101 | 37, 36.6% (27.3-46.8) | 30, 29.7% (21.0-39.6) | 1.98, 3.28 |
| of those, the five hurricanes (Beryl, Debby, Francine, Helene, Milton), the ILA strike and the Key Bridge | 69 | 28, 40.6% (28.9-53.1) | 22, 31.9% (21.2-44.2) | |
| curated list and PortWatch (events all in 2024, episodes over the whole period) | 65 | 32, 49.2% (36.6-61.9) | 23, 35.4% (23.9-48.2) | 2.25, 3.77 |

In 2024 the detectors were ahead, mostly on the large events they were designed
around (28 against 22 there, 9 against 8 elsewhere). But the lead is not
significant: the exact paired test gives p = 0.25 on all pairs and p = 0.24 on
the large events. Their thresholds were also set on January to May 2024, and the
decline detector was added after the Key Bridge, so this is not a clean test.

## What it means

* **The detectors do not beat a threshold on new events, so the threshold is
  served.** On disruptions nobody tuned on, the four detectors caught 31% of
  event-ports and the 95th-percentile rule 44%. The rule's lead is just inside
  the 5% level, and at the same number of alerts it is not significant (35%,
  p = 0.56). So this does not prove the threshold the better detector. It shows
  that the detectors do not beat it, and under the project's rule they must win
  to ship. v2's forecasting models did not beat a simple rule either
  ([EXP-02](EXP-02-v2-vs-baselines.md)).
* **2025-26 was a different kind of year.** 100 of the 109 test pairs are
  weather, and 88 of those are fog, storm or wind closures at Gulf Coast and
  lower Mississippi ports. A closure of a few hours barely moves a day's
  average, and when it does, the queue builds. A queue-height threshold is the
  natural detector for that. The berth detectors were built for very long or
  very wide events that empty the berths, such as the Key Bridge collapse and
  the 2024 strike (4 days at 19 ports). No scored event of 2025-26 is of that
  size: the longest full closure lasts 7 days, none covers more than five ports,
  and the only strike lasted 2 days at two ports. On the large events of 2024
  the detectors were ahead (41% against 32%), but the lead is not significant
  (p = 0.24) and 2024 is not a clean test.
* **Most short disruptions are invisible at daily resolution.** At 1-2 days the
  detectors catch 18% and the threshold 37%. At 3-6 days they catch 42% and
  50%, and no more at a week or longer, though that group has only 12 pairs.
  Catching fog closures would need hourly signals, such as arrivals stopping at
  the pilot station or ships slowing offshore, not a better daily rule.
* **Alerts are mostly unexplained.** Only 8-9% of alert episodes touch a listed
  event's window. That is a lower bound, because the table misses many short
  closures. But a reader should treat a flag as "look at this day", not as a
  detected disruption.
* **What comes next:** an hourly closure signal for the Gulf ports with pilot
  logs, whose closures are the best documented; and re-testing the detectors,
  through the same gate, on the next AIS release (October to December 2026,
  which NOAA publishes some months later). The test period has a fixed start, so
  every new event adds to it.

## What the December 2026 review changed

| | First run | Now |
|---|---|---|
| Events in the table | 107 | 112 |
| Ports modelled | 77 | 73 |
| Test events and pairs | 53, 115 | 56, 109 |
| Caught by the detectors | 31 (27.0%) | 34 (31.2%) |
| Caught by the threshold | 50 (43.5%) | 48 (44.0%) |
| Caught only by the detectors, only by the threshold | 8, 27 | 11, 25 |
| Gate: exact paired test | p = 0.002 | p = 0.029 |
| Threshold cut to the detectors' alert volume | 40 (34.8%), p = 0.11 | 38 (34.9%), p = 0.56 |
| Alerts per port-year outside events, detectors and threshold | 3.87, 6.45 (runs) | 2.12, 3.65 (episodes) |

The decision is the same. The evidence for the threshold is weaker.

* **Queue counts.** Berthed ships are charged to the nearest port, foreign
  waters and craft under 100 m are left out, and ships idle for 30 days leave
  the queue ([EXP-01](EXP-01-label-validation.md)). This moved the result most:
  with the old event table, the new counts and ports give 35 and 50 of 115
  (p = 0.020).
* **Event table.** The corrections alone, on the old counts and ports, give 30
  and 47 of 109 (p = 0.005).
* **Ports.** They are now chosen on 2024 alone, before the test starts.
* **Alert volume.** Episodes replace runs. Counted this way, the first run's
  alerts would have been 2.27 and 4.06 per port-year. Recall is not affected.
* **Delay.** It runs to the day the alert can be raised. The median for the
  berth-activity drop is now 4 days, from 2: one day is this rule, the other
  the new queue counts and events.
* **Missing days.** The z-score's spread skips them. This changes nothing in the
  test period.

## Caveats

* **The rules were revised after the test had been seen.** The changes above
  came from the review's findings on geography, ship size, event sources and
  counting, not from the scores. But the test has now been run more than
  once, so this is not a first look at unseen data. The gate and its 5% level
  did not change.
* **Small and correlated samples.** 109 pairs from 56 events. Ports hit by the
  same storm on the same days are not independent trials, so the pair-level
  intervals are somewhat too narrow and the p-values too small. Counted by
  event, only the detectors caught 3 and only the threshold 12 (p = 0.035),
  which points the same way with the same modest strength.
* **The gate and the nine views came after the first run.** The gate follows
  the project's written rule, and its outcome was already visible when it was
  written. The views, the comparison of gaps and the by-event test above are
  descriptive and decide nothing.
* **Uneven labels.** Only at Sabine-Neches and Lake Charles is every fog and
  wind closure above the length limit listed (with a gap from May to November
  2025 on the Sabine). Shorter ones are left out everywhere. So some flags
  outside listed events are real, unlisted closures.
  Dates from the ship agent's daily status lines can miss a closure that opened
  and shut between two updates.
* **The labels are an agent's compilation.** Every event cites at least one
  source. Three were checked before the first run and 20 sampled in the audit,
  and the faults it found were then corrected across the table. The events
  outside those checks were not verified one by one. 12 events are marked low
  confidence (6 of their pairs are in the test).
* **The threshold's flags overlap the port status.** A day above the 95th
  percentile of the previous 365 days is also above their 90th percentile,
  which is close to the rule for a "high" status. The Alerts page lists the
  flags as dated runs, with the queue and the threshold, so they add when and
  how far, not a new judgement.
