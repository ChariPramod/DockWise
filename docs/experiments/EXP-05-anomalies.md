# EXP-05: do the unusual-day flags catch real disruptions?

**Status:** done on the full build. Tested on port disruptions from 1 January
2025 to 30 September 2026, dated from sources other than AIS. **The four
detectors did not beat a plain 95th-percentile threshold, so the threshold is
what is served** (section "The gate").
**Code:** [`src/dockwise/models/anomaly.py`](../../src/dockwise/models/anomaly.py)
(`independent_events`, `evaluate`, `gate`, `event_table`); the event table is
[`src/dockwise/models/data/port_disruptions.json`](../../src/dockwise/models/data/port_disruptions.json);
supplement [`scripts/exp05_breakdown.py`](scripts/exp05_breakdown.py).
**Command:** `uv run dockwise models run anomaly`, then
`uv run python docs/experiments/scripts/exp05_breakdown.py`.
**Writes:** `data/processed/models/anomaly/`: `anomalies.parquet` (the served
flags), `events.parquet` (every event-port pair, per detector and period),
`report.md` and `card.json` (with `gate`, `evaluation`, `evaluation_2024` and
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
and no single F1. Until now the flags had been scored only on six curated 2024
events and on IMF PortWatch's disruption list, which PortWatch itself derives
from AIS, as DockWise does. Both are weak tests: the first is tiny, and the
second shares the detectors' blind spots.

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
the dates it could not pin down. Three events were checked against their
sources before use: the W-Sapphire explosion at Baltimore, the Brownsville
channel closure and Tropical Storm Lala in Hawaii. The sources support all
three; the Hawaii notice announces the port conditions as scheduled for that
morning.

The table has 107 events: 51 in 2024, 26 in 2025 and 30 in 2026. 92 are weather
(storms, fog, wind, ice); 8 are closures (a stuck dredge, a vehicle in the
channel, a terminal fire, a collision, a capsizing, a tsunami warning, an
explosion and an allision); 3 are strikes, 2 the Key Bridge collapse, 1 a
software outage and 1 a demand shift (the spring 2025 tariff dip at Los
Angeles-Long Beach). Each lists its ports by
registry name, a start and end day (UTC, inclusive), a severity (full closure,
partial restriction or work stoppage) and a confidence in the dates.

Coverage is uneven, and the notes say so. Complete pilot logs exist only for
the Sabine-Neches waterway (Port Arthur, Beaumont, Sabine Pass) and Lake
Charles, so their short fog and wind closures are all listed. Elsewhere such
closures are probably under-listed. The Sabine log has a gap from May to
November 2025.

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
months, and its detectors and thresholds have not changed since. One thing was
seen in between: the full build's report of the old scoring (34 of 67 curated
and PortWatch event-ports caught, 4.1 flag runs per port-year). Nothing was
changed after it. The berth-activity decline detector was added after looking
at the Key Bridge collapse, so 2024 is not a clean test of it.

### Scoring, fixed before the run

* **Period.** Events starting from 1 January 2025 are the test. 2024 is
  reported separately as the development year.
* **Pairs.** Each (event, port) pair is scored once, at ports the panel models
  (77 with real traffic). Of the 257 event-port pairs the table lists for
  disruptions, 28 are at ports that are not modelled: Calcasieu Pass LNG
  Terminal, Fernandina, Green Bay, Hilo and Key West.
* **Detected** if any flag of that detector is on at that port at any time from
  2 days before the event's start to 7 days after its end. Delay is the first
  flagged day minus the start, counted from the window's start at the earliest.
* **Demand shifts** mark event windows but are not scored: a fall in demand is
  not a disruption.
* **Alert burden:** flag runs per port-year that start in the period and overlap
  no listed event's window. Not all of them are false alarms, since the table
  misses many short closures. The share of runs inside a window is a lower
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

Also chosen after seeing the main result, so descriptive only:

* recall by how long the event lasted;
* recall at the ports with complete pilot logs, against the rest;
* the threshold cut to its strongest runs, to raise as many alerts as the
  detectors;
* a stricter match that counts a flag only if it starts inside the window.

## Results

### The test: 53 events from 2025-01-01, 115 event-port pairs

| Detector | Pairs caught | Recall (95% interval) | Median delay, days | Flag runs | Runs per port-year outside events | Runs inside an event window |
|---|---|---|---|---|---|---|
| queue surge | 21 | 18.3% (11.7-26.5) | 2 | 208 | 1.37 | 11.5% |
| sustained build-up | 20 | 17.4% (11.0-25.6) | 4.5 | 298 | 2.02 | 8.7% |
| berth-activity drop | 7 | 6.1% (2.5-12.1) | 2 | 38 | 0.25 | 13.2% |
| berth-activity decline | 2 | 1.7% (0.2-6.1) | 5.5 | 33 | 0.23 | 6.1% |
| **the four together** | **31** | **27.0% (19.1-36.0)** | 2 | 577 | 3.87 | 9.9% |
| **95th-percentile threshold** | **50** | **43.5% (34.3-53.0)** | 2 | 928 | 6.45 | 6.5% |

Counted by event rather than by pair (an event counts if any of its ports was
flagged), the detectors caught 23 of the 53 events and the threshold 32.

### The gate

On the same 115 pairs, both caught 23, only the detectors 8, only the threshold
27, and neither 57. The exact paired test gives p = 0.002 **in the threshold's
favour**, so the gate serves the threshold.

The threshold also raises 1.6 times as many alerts, so the two views chosen
after the run check that its lead is not just volume:

* **The same number of alerts.** Cut to its 577 strongest runs in the test
  period (by robust z), as many as the detectors raise, the threshold still
  catches 40 pairs (34.8%, 26.1-44.2%), with 3.97 runs per port-year outside
  events. On the same pairs, only the detectors caught 8 and only the cut
  threshold 17 (p = 0.11). At equal alert volume the threshold is ahead, but
  not significantly.
* **The flag must start inside the window**, so that a flag already on for
  weeks does not count. The detectors catch 30 pairs and the threshold 50
  (p < 0.001). Most runs are one day long (median 1 day for both).

### Where the flags fail

Pre-registered breakdowns (the four detectors together):

| Group | Pairs | Caught | Recall (95% interval) |
|---|---|---|---|
| weather | 106 | 28 | 26.4% (18.3-35.9) |
| closure (a collision, a capsizing, a tsunami warning, an explosion, an allision) | 7 | 3 | 42.9% (9.9-81.6) |
| strike (ILWU sympathy walkout, July 2026) | 2 | 0 | 0% (0-84.2) |
| full closure | 56 | 15 | 26.8% (15.8-40.3) |
| partial restriction | 57 | 16 | 28.1% (17.0-41.5) |
| dates of high confidence | 27 | 9 | 33.3% (16.5-54.0) |
| dates of medium confidence | 81 | 21 | 25.9% (16.8-36.9) |
| dates of low confidence | 7 | 1 | 14.3% (0.4-57.9) |

Chosen after the run:

| Group | Pairs | Detectors | Threshold |
|---|---|---|---|
| events of 1-2 days | 48 | 8 (16.7%) | 19 (39.6%) |
| events of 3-6 days | 50 | 15 (30.0%) | 23 (46.0%) |
| events of 7 days or more | 17 | 8 (47.1%) | 8 (47.1%) |
| ports with complete pilot logs (Sabine-Neches, Lake Charles) | 63 | 15 (23.8%) | 25 (39.7%) |
| other ports | 52 | 16 (30.8%) | 25 (48.1%) |

The full per-event table is in `report.md`. Among the events caught: the
W-Sapphire explosion at Baltimore (August 2025), the Brownsville channel
closure after a capsizing (July 2025), Winter Storm Enzo on the Lower
Mississippi and at Savannah and Charleston (January 2025), and the December
2025 fog closures at Houston and the Sabine-Neches waterway. The detectors
missed, at every port, the summer 2026 storms (Tropical Storms Arthur, Bertha,
Lala and Edouard and Hurricane Lowell, each listed over 2-4 days; Arthur closed
Houston and Galveston for under a day), the ILWU walkout and the Delaware River
ice restrictions. The threshold caught Bertha and Edouard at
some of their ports and the walkout at one. During the tariff dip at Los
Angeles-Long Beach (not scored) no detector fired.

### 2024, the development year, for contrast

| Events | Pairs | Detectors | Threshold | Runs per port-year outside events (detectors, threshold) |
|---|---|---|---|---|
| independent table, all of 2024 | 103 | 34, 33.0% (24.1-43.0) | 31, 30.1% (21.5-39.9) | 3.50, 6.07 |
| of those, the five hurricanes (Beryl, Debby, Francine, Helene, Milton), the ILA strike and the Key Bridge | 71 | 29, 41% | 22, 31% | |
| curated list and PortWatch (all in 2024) | 67 | 34, 50.7% (38.2-63.2) | 23, 34.3% (23.2-46.9) | 4.08, 6.69 |

In 2024 the detectors were ahead, most clearly on the large events they were
designed around. But their thresholds were set on January to May 2024, and the
decline detector was added after the Key Bridge, so this is not a test.

## What it means

* **The detectors do not beat a threshold on new events, so the threshold is
  served.** On disruptions nobody tuned on, the four detectors caught 27% of
  event-ports and the 95th-percentile rule 43%. At the same number of alerts
  the rule is still ahead (35%), though not significantly. Under the project's
  rule the detectors do not ship. This is the same outcome as for v2's
  forecasting models ([EXP-02](EXP-02-v2-vs-baselines.md)) and for the queue
  model at large ports ([EXP-03](EXP-03-queue-forecast.md)).
* **2025-26 was a different kind of year.** 106 of the 115 test pairs are
  weather, mostly fog and short storm closures at Gulf ports. A closure of a few
  hours barely moves a day's average, and when it does, the queue builds. A
  queue-height threshold is the natural detector for that. The berth
  detectors were built for long events that empty the berths, such as the 2024
  strike and the Key Bridge collapse, and 2025-26 had none. On the 2024 events
  of that kind the detectors were ahead (41% against 31%), but not in a clean
  test.
* **Most short disruptions are invisible at daily resolution.** Recall rises
  with the length of the event, from 17% for the detectors (40% for the
  threshold) at 1-2 days to 47% for both at a week or more. Catching fog
  closures would need hourly signals, such as arrivals stopping at the pilot
  station or ships slowing offshore, not a better daily rule.
* **Alerts are mostly unexplained.** Only 6.5-10% of flag runs fall inside a
  listed event's window. That is a lower bound, because the table misses many
  short closures. But a reader should treat a flag as "look at this day", not
  as a detected disruption.
* **What comes next:** an hourly closure signal for the Gulf ports with pilot
  logs, which have complete labels; and re-testing the detectors, through the
  same gate, on the next AIS release (October to December 2026, which NOAA
  publishes some months later). The test period starts on the same date, so
  every new event adds to it.

## Caveats

* **Small and correlated samples.** 115 pairs from 53 events. Ports hit by the
  same storm on the same days are not independent trials, so the pair-level
  intervals are somewhat too narrow. The event-level counts (23 and 32 of 53)
  point the same way.
* **The gate and four of the views came after the first run.** The gate
  follows the project's written rule, and its outcome was already visible when
  it was written. The views chosen afterwards are descriptive and decide
  nothing.
* **Uneven labels.** Short closures are listed in full only for Sabine-Neches
  and Lake Charles (with a gap from May to November 2025 on the Sabine). At
  other ports some flags outside listed events are real, unlisted closures.
  Dates from the ship agent's daily status lines can miss a closure that opened
  and shut between two updates.
* **The labels are an agent's compilation.** Three events were checked against
  their sources, and every event cites at least one; the rest were not checked
  one by one. 14 events are marked low confidence (7 of their pairs are in the
  test).
* **The threshold's flags overlap the port status.** A day above the 95th
  percentile of the previous 365 days is also above their 90th percentile,
  which is close to the rule for a "high" status. The Alerts page lists the
  flags as dated runs, with the queue and the threshold, so they add when and
  how far, not a new judgement.
