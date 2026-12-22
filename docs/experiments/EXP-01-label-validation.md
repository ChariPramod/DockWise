# EXP-01: do the AIS-derived queue counts measure the official queue?

**Status:** done on the full build: 1,065 classified days. They are every day
from 1 January 2024 to 30 September 2026 (1,004 days) and 61 days of the
tuning period, 27 July 2021 to 28 March 2023 (57 BTS dates and four weekend
days in October 2021). Rebuilt in December 2026 after a review changed the
label rules; [what that changed](#what-the-december-2026-review-changed) is
set out below.
**Code:** `src/dockwise/labels/` (`states.py`, `reference.py`, `vessels.py`,
`port_day.py`, `validate.py`), `src/dockwise/ingest/bts.py`; the register
supplement [`scripts/exp01_register.py`](scripts/exp01_register.py).
**Command:** `uv run dockwise labels rebuild && uv run dockwise labels validate`;
supplement: `uv run python docs/experiments/scripts/exp01_register.py` (a few
minutes).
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
(rules and constants in [ARCHITECTURE.md](../ARCHITECTURE.md#labels)). A ship at
a berth is charged to the nearest port, a waiting ship to the port it is most
plausibly waiting for (calls by its class over distance squared). The ports of
neighbouring countries compete for both, and a ship they win, or one in foreign
waters, is charged to no port. Ships known to be under 100 m are left out. A
ship that has waited 30 days is idle and no longer counted; this needs
consecutive days, so it hardly touches the isolated tuning dates. The port-day
count is the mean of the hourly counts.

**Hours the feed missed.** NOAA's daily file is sometimes incomplete: on 4 June
2026 it holds about 1,650 cargo ships and tankers an hour until 14:00 UTC and
about ten an hour after that, none of them near a port. Averaged over 24 hours,
such a day shows a false drop at every port (that day's counts would be about 59%
of those of the week around it). So an hour counts only if it holds at least half
as many ships near the ports as the median hour of the 31 built days it is
processed with (`port_day.hour_coverage`), and each day's means divide by the
hours that count; `hours_observed` records them. The rule leaves out 53 hours on
16 of the 1,065 days. Most are one to three hours; the long ones are 17 November
2024 (12 hours), 4 June 2026 (10) and 14 January 2024 (9). The longest unbroken
run is 10 hours, shorter than the 12-hour gap that a waiting or berth spell
survives, so a gap alone splits no episode. About a dozen spells are split all
the same, because the ship was also silent for a few hours next to the gap. None
of the 16 days is a held-out BTS date. Five are tuning dates. There the rule
moves the period means below by 0.2 container ships or less, and by up to 0.7 for
all cargo. On a single date it moves the national container count by up to 7
ships (3 August 2021).

**Which ships.** BTS counts container ships only, and AIS cannot say which
cargo ships carry containers. Three AIS counts are compared, from loosest to
strictest:

1. all cargo ships (AIS types 70-79);
2. cargo ships of 200 m and over, the proxy used until now;
3. ships the register in `vessels.py` tags as container ships.

**The container-ship tag.** The USACE dock list says what each dock handles,
but the text is a poor guide. Some of it is stale (a Tacoma container terminal
is listed for lumber; container berths in Los Angeles for crude oil or for
mooring floating equipment), and many container terminals have no purpose text
at all. So the docks are scored from the ships that use them:

* every cargo-ship berth hour is assigned to the nearest dock point within 1 km;
* ships whose names carry a container-line brand (MSC, MAERSK, CMA CGM, COSCO,
  EVER, ONE and 16 others) are weak labels, never the answer: most container
  ships are chartered and carry other names;
* a dock is a container dock when liner-named ships account for at least a set
  share of its berth hours (with 24 hours added to the denominator, so a dock
  seen once cannot score 1.0);
* a ship is a container ship when at least a set share of its berth hours near
  a dock are at container docks.

The rule is graded without using a ship's own label: the liner-named ships are
split into five folds, docks are scored without one fold, and that fold's
ships are tagged from the rest (`vessels.check()`). False tags are counted on
ships whose names mark them as car carriers or bulkers ("... LEADER",
"... HIGHWAY", HOEGH, GLOVIS, "... ACE", ARC, BULK, GENCO, SBI, STAR).

**Choosing the two shares.** Every build grades six settings
(`THRESHOLD_GRID`) and keeps the one with the best held-out recall among those
that tag at most 1% of car carriers and bulkers (`MAX_OTHER_TAGGED`); ties go
to the stricter setting. **The BTS series play no part in the choice.** The
rule was written down during the full build; how that came about is under
"The register on the full build" below.

**The official series.** BTS publishes two counts from 27 July 2021, usually
weekly or more often:

| Series | Source, as BTS describes it | AIS count compared |
|---|---|---|
| awaiting berth: LA-LB | Marine Exchange of Southern California, drift and holding areas included | Los Angeles-Long Beach |
| awaiting berth: Savannah | MARAD | Savannah |
| awaiting berth: all other ports | MARAD | every covered US port of the registry except those two |
| awaiting berth: all U.S. container ports | MARAD | every covered US port of the registry (111) |
| anchored: East, Gulf, West coast | MARAD, live AIS on Tuesday afternoons: inbound container ships inside port limits with status "anchored" | the covered US ports of that coast |

A port is covered when the shore receivers reach it; six US ports, five in
Alaska and Hilo, are not. The sums are not limited to the ports the app
monitors. BTS has no queue counts between 30 September and 18 November 2025 (most
likely the federal shutdown), so that stretch has no comparison dates.

**Periods.** The label rules were first set and tuned on 2021-2023. Dates from
1 January 2024 are reported separately as held out: no rule was chosen by its
agreement with BTS on them. They are not untouched. The December 2026 review
changed the rules after the first held-out results were known, and the 100 m
and 30-day limits were set by looking at AIS data from 2024-2026. LA-LB before
2024 is split at 16 November 2021, when ships began queuing far offshore.

**Metrics.** For each series, period and AIS count: dates compared, both means,
bias (AIS minus official), mean absolute difference, the share of dates within
2 ships, and Pearson and Spearman correlation.

## Results

### The tag, cross-fitted

14,174 cargo ships berthed in the full build; 12,799 of them near a dock point.
Of those, 1,685 are liner-named and 746 car-carrier- or bulker-named.

| Container dock if liner share at least | Container ship if share of hours at least | Held-out liner ships found | Car carriers and bulkers tagged | Ships tagged |
|---|---|---|---|---|
| **0.15** | **0.5** | **95.0%** | **0.5%** | **2,700** |
| 0.2 | 0.5 | 92.7% | 0.4% | 2,583 |
| 0.3 | 0.5 | 92.2% | 0.0% | 2,455 |
| 0.4 | 0.5 | 87.1% | 0.0% | 2,430 |
| 0.2 | 0.3 | 93.9% | 1.7% | 2,722 |
| 0.2 | 0.7 | 90.7% | 0.4% | 2,487 |

The rule picks 0.15 and 0.5: the best recall among the settings under 1% false
tags. It tags 2,700 ships, 1,082 of them without a brand name: the chartered
ships the names alone would miss.

The USACE purpose text, graded on the same names at the same ship share,
does much worse:

| Dock rule | Container docks | Liner-named ships found | Car carriers and bulkers tagged | Ships tagged |
|---|---|---|---|---|
| **learned, liner share at least 0.15 (recall cross-fitted)** | **135** | **95.0%** | **0.5%** | **2,700** |
| purpose text says "containerized" | 327 | 69.6% | 5.5% | 2,889 |
| ... and says neither "conventional" nor "barge" | 108 | 49.0% | 0.5% | 1,569 |

The text rule misses 30% of the liner-named ships and tags one car carrier or
bulker in eighteen. Restricting it to dedicated terminals stops the false tags,
but then it finds only half the liner ships.

### Agreement on the held-out dates (2 January 2024 to 22 September 2026, 131 dates)

Mean ships, bias in brackets, and correlation with the official count:

| Series | Official | All cargo | Cargo 200 m+ | **Container ships** | within 2 ships |
|---|---|---|---|---|---|
| LA-LB awaiting berth | 0.9 | 4.0 (+3.2), r 0.38 | 1.8 (+0.9), r 0.58 | **0.9 (+0.1), r 0.81** | 100% |
| Savannah awaiting berth | 4.2 | 5.8 (+1.6), r 0.91 | 4.1 (-0.1), r 0.94 | **4.4 (+0.2), r 0.95** | 97% |
| Other ports awaiting berth | 9.2 | 115.2 (+106.0), r 0.49 | 51.7 (+42.6), r 0.57 | **10.3 (+1.1), r 0.93** | 62% |
| All U.S. ports awaiting berth | 14.3 | 125.0 (+110.7), r 0.64 | 57.7 (+43.4), r 0.71 | **15.6 (+1.3), r 0.94** | 57% |
| East Coast anchored | 10.3 | 42.7 (+32.4), r 0.76 | 24.8 (+14.5), r 0.83 | **10.8 (+0.6), r 0.94** | 68% |
| Gulf Coast anchored | 2.2 | 53.1 (+50.9), r 0.37 | 18.0 (+15.9), r 0.41 | **2.4 (+0.3), r 0.89** | 95% |
| West Coast anchored | 1.8 | 27.5 (+25.7), r 0.32 | 13.9 (+12.1), r 0.33 | **2.3 (+0.5), r 0.86** | 95% |

The LA-LB and Savannah series are drawn in
[queue_validation.png](../img/queue_validation.png).

### Agreement on the tuning period (27 July 2021 to 28 March 2023, 57 dates)

| Series | Dates | Official | Cargo 200 m+ | **Container ships** | within 2 ships |
|---|---|---|---|---|---|
| LA-LB, queue near shore (to 15 Nov 2021) | 20 | 57.7 | 48.0 (-9.7), r 0.94 | **46.7 (-11.0), r 0.94** | 20% |
| LA-LB, queue held offshore (from 16 Nov 2021) | 36 | 30.8 | 8.3 (-22.4), r 0.58 | **6.3 (-24.4), r 0.57** | 28% |
| Savannah | 56 | 17.0 | 16.2 (-0.7), r 0.99 | **16.7 (-0.2), r 0.99** | 82% |
| Other ports | 56 | 29.2 | 73.3 (+44.1), r 0.77 | **28.9 (-0.3), r 0.96** | 48% |
| All U.S. ports | 56 | 86.9 | 112.0 (+25.2), r 0.79 | **66.3 (-20.5), r 0.76** | 12% |
| East Coast anchored | 53 | 32.8 | 42.6 (+9.9), r 0.94 | **31.3 (-1.5), r 0.99** | 49% |
| Gulf Coast anchored | 53 | 9.6 | 29.4 (+19.8), r 0.66 | **9.4 (-0.2), r 0.97** | 79% |
| West Coast anchored | 53 | 18.7 | 36.5 (+17.8), r 0.91 | **23.3 (+4.6), r 0.96** | 57% |

**Why LA-LB is short in 2021.** On the 20 near-shore dates, 60.9 cargo ships a
day are counted as waiting at LA-LB. By register status:

| Cargo ships waiting at LA-LB, mean per day | Ships |
|---|---|
| tagged as container ships | 46.7 |
| seen at a berth, not tagged | 11.0 (9.1 of them under 200 m) |
| never seen at a berth in the built days, so never taggable | 3.2 |
| of all 60.9: 200 m and over (the large-cargo count) | 48.0 |
| of those: not tagged | 3.8 |

Most of the shortfall is not the tag. It removes only 3.8 ships of 200 m and
over, and the count of all such ships was already 9.7 short. Up to 3.2 ships a
day could not be tagged because they were never seen at a berth, and some of
those are container ships by name. The rest are most likely ships the AIS rules
do not count as waiting, in the drift and holding areas BTS includes. From 16
November 2021 the queue moved beyond shore-receiver range and the gap opens to
24.4 ships. The two gaps together account for almost all of the national
shortfall (-20.5) in the tuning period.

### The register on the full build: what changed, and why

The development build used dock share 0.2 and ship share 0.5, picked from the
same grid on the name-based check, but with no written rule. When the first full
build kept those shares, the LA-LB near-shore count fell from 46.9 to 38.5.
**That BTS outcome is what prompted the recheck**, so it is disclosed here. The
numbers below repeat the recheck on the current labels, with the development
build approximated by 237 days. The fall is still there. The supplement script
splits it into its two possible causes, more berth hours per ship or a different
set of container docks:

| Register (dock share 0.2) | LA-LB near shore, 2021 |
|---|---|
| development-build hours, development-build docks | 46.9 (-10.8) |
| development-build hours, full-build docks | 38.7 (-19.0) |
| full-build hours, development-build docks | 46.7 (-11.0) |
| full-build hours, full-build docks | 38.9 (-18.8) |

The dock set accounts for the whole fall. At 0.2, six docks lose their container
class and 15 gain it. Three of the six are at LA-LB: SSA ZIM Long Beach goes from
0.211, only just above the bar, to 0.197, ITS Long Beach from 0.431 to 0.193, and
the Los Angeles terminal used by APL from 0.427 to 0.155. The others are the
northern berth of Norfolk International Terminals, Crowley's Terminal 28 in
Seattle, and Robins Reef in New York harbour, which is not a container terminal.
The added berth hours at the terminals include many container ships with no liner
brand: Pasha Hawaii's GEORGE II, GEORGE III and JANET MARIE and the SM Line ships
at SSA, Matson's MANUKAI at ITS, and chartered ships at the APL terminal.
Liner-named ships are a minority of the hours there, so a 20% bar becomes fragile
as more chartered and regional tonnage is seen. At 0.15, four docks lose their
class, none of them at LA-LB.

Two responses were considered, and both are judged only on the name-based
check:

1. **A fuller brand list.** SM Line, Zhonggu, ANL, CNC, Global Ship Lease,
   Seaboard, Tropical, Hamburg Süd, KMTC, SITC, TS Lines, ESL, Sealand and
   Contship raise the liner-named ships to 1,827. At dock share 0.15 they push
   false tags to 2.0%, so the selection rule would pick 0.2 (93.8% recall,
   0.5% false tags, 2,804 ships). **Not adopted**: the brand list defines what
   recall means, it was fixed before any comparison with BTS, and changing it
   once a BTS outcome had been seen would choose the yardstick by the result.
2. **Writing the selection rule down and applying it at every build.**
   **Adopted.** It picks 0.15 on the full build. On the development build it
   picks 0.2, the setting used there, because 0.15 tags just over 1% of car
   carriers and bulkers (1.1% on the earlier labels, 1.04% on the current ones).

As outcomes only, here is the BTS agreement under each candidate (container
count; bias in brackets):

| Register | Ships | LA-LB near shore, 2021 | All U.S., held out | East Coast, held out | Other ports, held out |
|---|---|---|---|---|---|
| shares 0.2 and 0.5 (development setting) | 2,583 | 38.9 (-18.8) | 15.4 (+1.1) | 10.8 (+0.6) | 10.2 (+1.0) |
| **shares 0.15 and 0.5 (the rule's choice)** | **2,700** | **46.7 (-11.0)** | **15.6 (+1.3)** | **10.8 (+0.6)** | **10.3 (+1.1)** |
| fuller list, 0.2 and 0.5 | 2,804 | 44.0 (-13.7) | 15.8 (+1.5) | 11.0 (+0.8) | 10.5 (+1.3) |

The rule's choice restores the 2021 count. On the held-out dates it moves the
national bias from +1.1 to +1.3 ships, slightly further from BTS. On the tuning
dates it moves it from -24.9 to -20.5, clearly closer. So a choice tuned on the
BTS berth queues of 2021-2023 would have picked the same setting. The held-out
national correlation is 0.94 under all three.

## What it means

* **The container count is the label to compare with BTS.** At LA-LB it meets
  Report 01's target of a bias under 1 ship (+0.1 on the held-out dates; large
  cargo +0.9, all cargo +3.2) and tracks the official count best (r 0.81 against
  0.58 and 0.38). On the held-out dates the correlation improves for every
  series: the national one from 0.64 (all cargo) and 0.71 (large) to 0.94, and
  the coasts from 0.32-0.83 to 0.86-0.94. In the tuning period the national one
  does not: it is 0.76, against 0.79 for either cargo count.
* **All ships remain the headline queue.** Car carriers, bulkers and tankers
  waiting are real congestion for the ports they use. The container count is
  the validated measurement and the like-for-like series; both are served
  (`waiting_container_mean` in the panel, the queue-history API and the methods
  page chart).
* **Savannah is measured almost exactly** (bias -0.2 and +0.2 ships, r 0.99 and
  0.95, in the two periods).
* **The over-count for other ports on held-out dates is smaller, not gone.** It
  is +1.1 ships, down from +1.7. What the review removed was ships off the
  Bahamas and Mexico and craft under 100 m (below). The rest has not been traced.
  Candidates are ports outside BTS's list (beyond the ten with the most waiting
  container ships, the other covered ports hold 1.0 ship between them), feeder or
  con-ro ships BTS does not count, and slowly drifting ships counted as waiting
  ([EXP-06](EXP-06-label-sensitivity.md) measures how far the state thresholds
  move the counts).
* **The tag is learned from behaviour, and it has to be re-checked as the data
  grows.** A dock's class depends on which ships use it. The selection rule
  makes the choice of shares mechanical and auditable at every rebuild, and
  `vessels_check.json` keeps the whole grid.
* **LA-LB in 2021-2022 cannot be measured from shore receivers.** The pipeline
  says so (the segment is reported on its own), and a satellite-capable AIS
  source is the only fix for that kind of offshore queue (PLAN.md sections 5.3
  and 6).

## What the December 2026 review changed

The review found errors of geography and craft size in the label rules. The rules
were corrected and all 1,065 days rebuilt. Container ships, held-out
dates unless stated, bias and correlation:

| Series | Before | After |
|---|---|---|
| LA-LB awaiting berth | 0.0, r 0.81 | +0.1, r 0.81 |
| Savannah awaiting berth | +0.2, r 0.95 | +0.2, r 0.95 |
| Other ports awaiting berth | +1.7, r 0.92 | +1.1, r 0.93 |
| All U.S. ports awaiting berth | +1.9, r 0.94 | +1.3, r 0.94 |
| ... dates within 2 ships | 47% | 57% |
| All U.S. ports, tuning period | -20.2, r 0.76 | -20.5, r 0.76 |
| All U.S. ports, all cargo ships | +140.8, r 0.60 | +110.7, r 0.64 |

* **Foreign waters.** Ships off Freeport, Bahamas, were charged to Port
  Everglades and Palm Beach, and ships off Ensenada, Mexico, to San Diego. They
  are most of the falls there (0.17, 0.10 and 0.10 container ships a day).
* **Craft under 100 m.** One 49 m craft that the register had tagged as a
  container ship accounts for the falls at Houston (0.22) and Plaquemines (0.03).
  Small craft are also most of the fall in the all-cargo count, above all supply
  vessels at Fourchon (5.9 to 0.4 a day).
* **Idle ships.** The 30-day limit removes no container ship on the held-out BTS
  dates, and about two of the other cargo ships a day.
* **The rest hardly moves.** Every other port's container count changes by 0.01
  ships or less. The tuning-period national count is slightly further from BTS
  than before.

## Caveats

* The state rules were first set by inspecting a single day (19 October 2021),
  and the 60 nm port radius was widened from 40 nm after seeing Savannah's
  2022 queue anchor further out: that one parameter was tuned on the Savannah
  series.
* The held-out dates are not a blind test of the current rules. The December 2026
  changes came from the review's findings, not from the BTS agreement, but they
  were made after the first held-out results had been seen.
* The selection rule for the tag was written down after the full build's
  LA-LB 2021 count had been seen (above). It uses only name-based labels. Its
  choice makes the held-out national bias slightly larger, and it also restores
  the count that prompted it, so a reader should know when it was written.
* The register is built from all classified days, held-out ones included,
  because what kind of ship a vessel is does not change with the date. No BTS
  data enters it. A ship that has never berthed in the built data cannot be
  tagged.
* The negative check covers only ships with recognisable car-carrier or bulker
  names. General-cargo, heavy-lift and con-ro ships at container terminals are
  not measured, and con-ros may or may not be in BTS's count.
* BTS counts at one moment (the anchored series on Tuesday afternoons); the
  AIS counts are daily means. Within 2 ships is a strict test for a national
  total of about 15.
* [EXP-06](EXP-06-label-sensitivity.md) measures how much the state thresholds
  move these numbers.
