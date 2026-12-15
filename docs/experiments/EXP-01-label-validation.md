# EXP-01: do the AIS-derived queue counts measure the official queue?

**Status:** done on the development build (226 classified days: July 2021 to
March 2025, of which 1 January to 31 May 2024 is continuous). To be rerun
unchanged on the full build (1 January 2024 to 30 September 2026).
**Code:** `src/dockwise/labels/` (`states.py`, `reference.py`, `vessels.py`,
`port_day.py`, `validate.py`), `src/dockwise/ingest/bts.py`.
**Command:** `uv run dockwise labels rebuild && uv run dockwise labels validate`.
**Where:** reads `data/interim/vessel_hours/`, `data/raw/bts/freight_indicators.parquet`
and `data/raw/geofences/docks.parquet`; writes `data/processed/labels/vessels.parquet`,
`vessels_check.json`, `port_day.parquet`, `validation_bts.parquet` and
`validation_bts.md`.

## What

Every model in DockWise is trained and scored on a count it derives itself from
AIS positions: the number of ships waiting for a berth at each port each day.
Does that count agree with the only independent measurement of the same thing,
the BTS counts of container ships waiting and anchored?

## Why

If the labels do not measure the queue, nothing downstream means anything: a
forecast of a wrong count is a wrong forecast however well it scores. This is
the acceptance test for the label rules, and the number the advisor quotes
when asked how far the data can be trusted.

## How

**The count.** Each ship-hour is classified as `berth`, `waiting` or `moving`
(rules and constants in [ARCHITECTURE.md](../ARCHITECTURE.md#labels)), and a
waiting ship is charged to the port it is most plausibly waiting for (calls by
its class over distance squared). The port-day count is the mean of the hourly
counts.

**Which ships.** BTS counts container ships only, and AIS cannot say which
cargo ships carry containers. Three AIS counts are compared, from loosest to
strictest:

1. all cargo ships (AIS types 70-79);
2. cargo ships of 200 m and over, the proxy used until now;
3. ships the new register in `vessels.py` tags as container ships.

**The container-ship tag.** The USACE dock list says what each dock handles,
but the text is a poor guide. Some of it is stale (a Tacoma container terminal
is listed for lumber; container berths in Los Angeles for crude oil or for
mooring floating equipment), and many container terminals have no purpose text
at all. So the docks are scored from the ships that use them:

* every cargo-ship berth hour is assigned to the nearest dock point within 1 km;
* ships whose names carry a container-line brand (MSC, MAERSK, CMA CGM, COSCO,
  EVER, ONE and 16 others) are weak labels, never the answer: most container
  ships are chartered and carry other names;
* a dock is a container dock when liner-named ships account for at least 20%
  of its berth hours (with 24 hours added to the denominator, so a dock seen
  once cannot score 1.0);
* a ship is a container ship when at least half its berth hours near a dock
  are at container docks.

The rule is graded without using a ship's own label: the liner-named ships are
split into five folds, docks are scored without one fold, and that fold's
ships are tagged from the rest (`vessels.check()`). False tags are counted on
ships whose names mark them as car carriers or bulkers ("... LEADER",
"... HIGHWAY", HOEGH, GLOVIS, "... ACE", BULK, GENCO, SBI, STAR). **The two
thresholds were chosen on this check alone; the BTS series played no part.**

**The official series.** BTS publishes two counts from 27 July 2021, weekly or
more often:

| Series | Source, as BTS describes it | AIS count compared |
|---|---|---|
| awaiting berth: LA-LB | Marine Exchange of Southern California, drift and holding areas included | Los Angeles-Long Beach |
| awaiting berth: Savannah | MARAD | Savannah |
| awaiting berth: all other ports | MARAD | every monitored US port except those two |
| awaiting berth: all U.S. container ports | MARAD | every monitored US port |
| anchored: East, Gulf, West coast | MARAD, live AIS on Tuesday afternoons: inbound container ships inside port limits with status "anchored" | the monitored ports of that coast |

**Periods.** The label rules were set and tuned on 2021-2023. Dates from
1 January 2024 were never looked at while choosing any state or attribution
threshold, so they are reported separately as held out. LA-LB before 2024 is
split at 16 November 2021, when ships began queuing far offshore.

**Metrics.** For each series, period and AIS count: dates compared, both means,
bias (AIS minus official), mean absolute difference, the share of dates within
2 ships, and Pearson and Spearman correlation.

## Results

### The tag, cross-fitted

9,780 cargo ships berthed near a dock point in the development build; 1,227 are
liner-named and 557 car-carrier- or bulker-named.

| Container dock if liner share at least | Container ship if share of hours at least | Held-out liner ships found | Car carriers and bulkers tagged | Ships tagged |
|---|---|---|---|---|
| 0.15 | 0.5 | 95.6% | 1.1% | 2,046 |
| **0.2** | **0.5** | **93.7%** | **0.7%** | **2,036** |
| 0.3 | 0.5 | 91.5% | 0.5% | 1,876 |
| 0.4 | 0.5 | 86.2% | 0.0% | 1,773 |
| 0.5 | 0.5 | 77.0% | 0.0% | 1,504 |
| 0.2 | 0.3 | 94.7% | 2.0% | 2,121 |
| 0.2 | 0.7 | 91.6% | 0.5% | 1,966 |

For comparison, the USACE purpose text (a dock is a container dock if its
purpose says "containerized"), graded on the same names, finds 68% of
liner-named ships while tagging 9.7% of car carriers and bulkers; restricted
to docks that are neither "conventional" nor "barge", 53% and 2.5%. The
learned rule uses 114 container docks, the text rule 327.

The chosen setting tags 2,036 ships, 859 of them without a brand name: the
chartered ships the names alone would miss.

### Agreement on the held-out dates (2024-01-01 to 2025-03-18, 33 dates)

Mean ships, bias in brackets, and correlation with the official count:

| Series | Official | All cargo | Cargo 200 m+ | **Container ships** | within 2 ships |
|---|---|---|---|---|---|
| LA-LB awaiting berth | 0.7 | 4.0 (+3.3), r 0.48 | 1.6 (+1.0), r 0.50 | **0.7 (0.0), r 0.75** | 100% |
| Savannah awaiting berth | 5.6 | 7.8 (+2.1), r 0.97 | 5.5 (-0.1), r 0.98 | **5.6 (0.0), r 0.98** | 97% |
| Other ports awaiting berth | 12.4 | 161.9 (+149.6), r 0.41 | 68.9 (+56.5), r 0.41 | **14.7 (+2.3), r 0.91** | 33% |
| All U.S. ports awaiting berth | 18.7 | 173.7 (+155.0), r 0.56 | 76.0 (+57.3), r 0.67 | **20.9 (+2.3), r 0.96** | 42% |
| East Coast anchored | 13.1 | 58.7 (+45.6), r 0.76 | 34.1 (+21.0), r 0.84 | **14.4 (+1.3), r 0.95** | 48% |
| Gulf Coast anchored | 3.0 | 74.9 (+71.9), r 0.51 | 21.8 (+18.8), r 0.54 | **3.3 (+0.3), r 0.93** | 97% |
| West Coast anchored | 2.6 | 36.6 (+34.0), r 0.30 | 18.3 (+15.8), r 0.43 | **3.3 (+0.7), r 0.84** | 88% |

### Agreement on the tuning period (2021-07-27 to 2023-12-31)

| Series | Dates | Official | Cargo 200 m+ | **Container ships** | within 2 ships |
|---|---|---|---|---|---|
| LA-LB, queue near shore (to 15 Nov 2021) | 20 | 57.7 | 47.9 (-9.8), r 0.94 | **46.7 (-11.0), r 0.94** | 10% |
| LA-LB, queue held offshore (from 16 Nov 2021) | 36 | 30.8 | 8.3 (-22.4), r 0.58 | **6.2 (-24.5), r 0.57** | 28% |
| Savannah | 56 | 17.0 | 16.2 (-0.8), r 0.99 | **16.6 (-0.4), r 0.99** | 77% |
| Other ports | 56 | 29.2 | 74.3 (+45.1), r 0.76 | **29.1 (-0.1), r 0.97** | 48% |
| All U.S. ports | 56 | 86.9 | 112.9 (+26.0), r 0.79 | **66.3 (-20.5), r 0.76** | 11% |
| East Coast anchored | 53 | 32.8 | 42.7 (+10.0), r 0.94 | **31.3 (-1.4), r 0.99** | 49% |
| Gulf Coast anchored | 53 | 9.6 | 29.2 (+19.6), r 0.66 | **9.2 (-0.4), r 0.97** | 77% |
| West Coast anchored | 53 | 18.7 | 36.5 (+17.8), r 0.91 | **23.4 (+4.7), r 0.96** | 53% |

**Why LA-LB is short in 2021.** On the 20 near-shore dates, splitting the
cargo ships counted as waiting at LA-LB by register status gives 46.7 tagged
container ships, 3.5 never seen at a berth in the built days (so never
taggable) and 10.6 seen at berths but not tagged (9.0 of them under 200 m).
The tag removes only 1.6 large ships, and the large-cargo count was already
9.8 short. The shortfall therefore comes from ships the AIS rules never count
as waiting at all, most likely the drift and holding areas BTS includes, not
from the tag. From 16 November 2021 the queue moved beyond shore-receiver range
and the gap opens to 24.5 ships, which also explains the national shortfall
(-20.5) in the tuning period.

## What it means

* **The container count is the label to compare with BTS.** Report 01's target
  of an LA-LB bias under 1 ship is met (0.0 on the held-out dates, against
  +1.0 for large cargo and +3.3 for all cargo), and every series improves:
  national correlation from 0.56 (all cargo) and 0.67 (large) to 0.96, and the
  coasts from 0.30-0.84 to 0.84-0.95.
* **All cargo ships remain the headline queue.** Car carriers and bulkers
  waiting are real congestion for the ports they use. The container count is
  the validated measurement and the like-for-like series; both are served
  (`waiting_container_mean` in the panel, the queue-history API and the methods
  page chart).
* **Savannah is measured almost exactly** (bias -0.4 and 0.0 ships, r 0.99,
  in both periods). The small over-count for other ports on held-out dates
  (+2.3 ships) has not been traced; candidates are monitored ports outside
  BTS's list, and feeder or con-ro ships BTS does not count.
* **LA-LB in 2021-2022 cannot be measured from shore receivers.** The pipeline
  says so (the segment is reported on its own), and a satellite-capable AIS
  source is the only fix for that kind of offshore queue (PLAN.md sections 5.3
  and 6).

## Caveats

* The state rules were first set by inspecting a single day (19 October 2021),
  and the 60 nm port radius was widened from 40 nm after seeing Savannah's
  2022 queue anchor further out: that one parameter was tuned on the Savannah
  series. Nothing was tuned on the held-out dates.
* The tag thresholds were chosen on name-based weak labels, not on BTS. The
  register is built from all classified days, held-out ones included, because
  what kind of ship a vessel is does not change with the date; no BTS data
  enters it. A ship that has never berthed in the built data cannot be tagged.
* The negative check covers only ships with recognisable car-carrier or bulker
  names. General-cargo, heavy-lift and con-ro ships at container terminals are
  not measured, and con-ros may or may not be in BTS's count.
* BTS counts at one moment (the anchored series on Tuesday afternoons); the
  AIS counts are daily means. Within 2 ships is a strict test for a national
  total of about 20.
* 33 held-out dates come mostly from January to May 2024. The full build adds
  about 110 more and is the definitive run; EXP-06 then measures how much the
  thresholds themselves move these numbers.
