# EXP-01: do the AIS-derived queue counts measure the official queue?

**Status:** done on the full build: 1,065 classified days, all of 1 January
2024 to 30 September 2026, plus 61 BTS survey days of the 2021-2023 tuning
period. The development build (226 days) is summarised where its results
differ.
**Code:** `src/dockwise/labels/` (`states.py`, `reference.py`, `vessels.py`,
`port_day.py`, `validate.py`), `src/dockwise/ingest/bts.py`; the register
supplement [`scripts/exp01_register.py`](scripts/exp01_register.py).
**Command:** `uv run dockwise labels rebuild && uv run dockwise labels validate`;
supplement: `uv run python docs/experiments/scripts/exp01_register.py` (about
2.5 minutes).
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

**Hours the feed missed.** NOAA's daily file is sometimes incomplete: on
4 June 2026 it holds about 1,650 ships an hour until 14:00 UTC and about ten an
hour after that. Averaged over 24 hours, such a day shows a false drop at every
port (that day's counts were about 57% of normal). So an hour counts only if it
holds at least half as many ships as the median hour of the 31 built days it
is processed with (`port_day.hour_coverage`), and each day's means divide by
the hours that count; `hours_observed` records them. The rule leaves out 53
hours on 16 of the 1,065 days. Most are one to three hours; the long ones are
14 January 2024 (9 hours), 17 November 2024 (12) and 4 June 2026 (10). Every
run of missing hours is shorter than the 12-hour gap that a waiting or berth
spell survives, so no episode is split by them. The rule was added after the
first full-build run. It changed no held-out number in this write-up and moved
the tuning-period container counts by 0.2 ships or less (the all-cargo counts
by up to 0.6); the numbers below are from the corrected build.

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
"... HIGHWAY", HOEGH, GLOVIS, "... ACE", BULK, GENCO, SBI, STAR).

**Choosing the two shares.** Every build grades six settings
(`THRESHOLD_GRID`) and keeps the one with the best held-out recall among those
that tag at most 1% of car carriers and bulkers (`MAX_OTHER_TAGGED`); ties go
to the stricter setting. **The BTS series play no part in the choice.** The
rule was written down during the full build; how that came about is under
"The register on the full build" below.

**The official series.** BTS publishes two counts from 27 July 2021, weekly or
more often:

| Series | Source, as BTS describes it | AIS count compared |
|---|---|---|
| awaiting berth: LA-LB | Marine Exchange of Southern California, drift and holding areas included | Los Angeles-Long Beach |
| awaiting berth: Savannah | MARAD | Savannah |
| awaiting berth: all other ports | MARAD | every monitored US port except those two |
| awaiting berth: all U.S. container ports | MARAD | every monitored US port |
| anchored: East, Gulf, West coast | MARAD, live AIS on Tuesday afternoons: inbound container ships inside port limits with status "anchored" | the monitored ports of that coast |

BTS published nothing for 49 days before 18 November 2025 (most likely the
federal shutdown), so that stretch has no comparison dates.

**Periods.** The label rules were set and tuned on 2021-2023. Dates from
1 January 2024 were never looked at while choosing any state or attribution
threshold, so they are reported separately as held out. LA-LB before 2024 is
split at 16 November 2021, when ships began queuing far offshore.

**Metrics.** For each series, period and AIS count: dates compared, both means,
bias (AIS minus official), mean absolute difference, the share of dates within
2 ships, and Pearson and Spearman correlation.

## Results

### The tag, cross-fitted

14,915 cargo ships berthed in the full build; 13,419 of them near a dock point.
Of those, 1,687 are liner-named and 749 car-carrier- or bulker-named.

| Container dock if liner share at least | Container ship if share of hours at least | Held-out liner ships found | Car carriers and bulkers tagged | Ships tagged |
|---|---|---|---|---|
| **0.15** | **0.5** | **94.3%** | **0.4%** | **2,708** |
| 0.2 | 0.5 | 92.5% | 0.3% | 2,512 |
| 0.3 | 0.5 | 92.1% | 0.0% | 2,458 |
| 0.4 | 0.5 | 87.0% | 0.0% | 2,433 |
| 0.2 | 0.3 | 93.8% | 1.6% | 2,648 |
| 0.2 | 0.7 | 90.5% | 0.3% | 2,385 |

The rule picks 0.15 and 0.5: the best recall among the settings under 1% false
tags. It tags 2,708 ships, 1,091 of them without a brand name: the chartered
ships the names alone would miss.

The USACE purpose text, graded on the same names at the same ship share,
does much worse:

| Dock rule | Container docks | Liner-named ships found | Car carriers and bulkers tagged | Ships tagged |
|---|---|---|---|---|
| **learned, liner share at least 0.15 (recall cross-fitted)** | **129** | **94.3%** | **0.4%** | **2,708** |
| purpose text says "containerized" | 327 | 69.5% | 5.5% | 2,969 |
| ... and says neither "conventional" nor "barge" | 108 | 49.0% | 0.5% | 1,586 |

The text rule misses 30% of the liner-named ships and tags one car carrier or
bulker in eighteen. Restricting it to dedicated terminals stops the false tags,
but then it finds only half the liner ships.

### Agreement on the held-out dates (2 January 2024 to 22 September 2026, 131 dates)

Mean ships, bias in brackets, and correlation with the official count:

| Series | Official | All cargo | Cargo 200 m+ | **Container ships** | within 2 ships |
|---|---|---|---|---|---|
| LA-LB awaiting berth | 0.9 | 4.4 (+3.5), r 0.38 | 1.8 (+0.9), r 0.58 | **0.9 (0.0), r 0.81** | 100% |
| Savannah awaiting berth | 4.2 | 5.8 (+1.6), r 0.91 | 4.1 (-0.1), r 0.94 | **4.4 (+0.2), r 0.95** | 97% |
| Other ports awaiting berth | 9.2 | 144.9 (+135.7), r 0.47 | 54.0 (+44.8), r 0.57 | **10.9 (+1.7), r 0.92** | 52% |
| All U.S. ports awaiting berth | 14.3 | 155.1 (+140.8), r 0.60 | 59.9 (+45.7), r 0.72 | **16.1 (+1.9), r 0.94** | 47% |
| East Coast anchored | 10.3 | 51.8 (+41.5), r 0.73 | 25.5 (+15.2), r 0.82 | **11.1 (+0.8), r 0.94** | 67% |
| Gulf Coast anchored | 2.2 | 69.8 (+67.6), r 0.38 | 18.6 (+16.4), r 0.41 | **2.7 (+0.5), r 0.88** | 94% |
| West Coast anchored | 1.8 | 30.0 (+28.2), r 0.33 | 14.2 (+12.4), r 0.34 | **2.3 (+0.5), r 0.84** | 93% |

### Agreement on the tuning period (27 July 2021 to 31 December 2023)

| Series | Dates | Official | Cargo 200 m+ | **Container ships** | within 2 ships |
|---|---|---|---|---|---|
| LA-LB, queue near shore (to 15 Nov 2021) | 20 | 57.7 | 48.0 (-9.7), r 0.94 | **46.7 (-11.0), r 0.94** | 20% |
| LA-LB, queue held offshore (from 16 Nov 2021) | 36 | 30.8 | 8.3 (-22.4), r 0.58 | **6.3 (-24.5), r 0.58** | 28% |
| Savannah | 56 | 17.0 | 16.2 (-0.8), r 0.99 | **16.7 (-0.3), r 0.99** | 82% |
| Other ports | 56 | 29.2 | 74.5 (+45.3), r 0.76 | **29.3 (+0.1), r 0.97** | 48% |
| All U.S. ports | 56 | 86.9 | 113.2 (+26.3), r 0.78 | **66.6 (-20.2), r 0.76** | 7% |
| East Coast anchored | 53 | 32.8 | 42.8 (+10.1), r 0.94 | **31.6 (-1.2), r 0.99** | 53% |
| Gulf Coast anchored | 53 | 9.6 | 29.3 (+19.8), r 0.66 | **9.3 (-0.3), r 0.97** | 79% |
| West Coast anchored | 53 | 18.7 | 36.6 (+17.9), r 0.91 | **23.3 (+4.6), r 0.96** | 57% |

**Why LA-LB is short in 2021.** On the 20 near-shore dates, 61.1 cargo ships a
day are counted as waiting at LA-LB. By register status:

| Cargo ships waiting at LA-LB, mean per day | Ships |
|---|---|
| tagged as container ships | 46.7 |
| seen at a berth, not tagged | 11.2 (9.3 of them under 200 m) |
| never seen at a berth in the built days, so never taggable | 3.2 |
| of all 61.1: 200 m and over (the large-cargo count) | 48.0 |
| of those: not tagged | 3.8 |

The tag removes only 3.8 large ships, and the large-cargo count was already
9.7 short. The shortfall therefore comes from ships the AIS rules never count
as waiting at all, most likely in the drift and holding areas BTS includes, and
not from the tag. From 16 November 2021 the queue moved beyond shore-receiver
range and the gap opens to 24.5 ships. That also explains the national
shortfall (-20.2) in the tuning period.

### The register on the full build: what changed, and why

The development build used dock share 0.2 and ship share 0.5, picked from the
same grid on the name-based check, but with no written rule. Rebuilt on the full build with those shares, the register
tagged 2,512 ships, and the LA-LB near-shore count fell from 46.9 to 38.5.
**That BTS outcome is what prompted the recheck**, so it is disclosed here. The
supplement script splits the fall into its two possible causes, more berth
hours per ship or a different set of container docks:

| Register (dock share 0.2) | LA-LB near shore, 2021 |
|---|---|
| development-build hours, development-build docks | 46.9 (-10.8) |
| development-build hours, full-build docks | 38.3 (-19.4) |
| full-build hours, development-build docks | 46.7 (-11.0) |
| full-build hours, full-build docks | 38.5 (-19.2) |

The dock set accounts for the whole fall. At 0.2, nine docks lost their
container class (and 13 gained it). Several of the nine ended just under the
line: SSA ZIM Long Beach went from 0.211 to 0.197, ITS Long Beach from 0.431 to
0.193, Port Everglades berths 30-32 from 0.272 to 0.192. A Los Angeles
terminal used by APL fell from 0.427 to 0.155; Portland T6, Crowley T28 and
NIT North complete the nine. The 2024-26 berth hours at these docks include
many ships with no liner brand, such as Pasha Hawaii's GEORGE II, GEORGE III
and JANET MARIE, SM Line ships, and Caribbean feeders. Liner-named ships are a minority of the ships at
those terminals, so a 20% bar becomes fragile as more chartered and regional
tonnage is seen.

Two responses were considered, and both are judged only on the name-based
check:

1. **A fuller brand list.** SM Line, Zhonggu, ANL, CNC, Global Ship Lease,
   Seaboard, Tropical, Hamburg Süd, KMTC, SITC, TS Lines, ESL, Sealand and
   Contship raise the liner-named ships to 1,837. At dock share 0.15 they push
   false tags to 1.9%, so the selection rule would pick 0.2 (92.7% recall,
   0.4% false tags, 2,829 ships). **Not adopted**: the brand list defines what
   recall means, it was fixed before any comparison with BTS, and changing it
   once a BTS outcome had been seen would choose the yardstick by the result.
2. **Writing the selection rule down and applying it at every build.** On the
   development build it picks 0.2, the setting used there, because 0.15 then
   tagged 1.1% of car carriers. On the full build it picks 0.15. **Adopted.**

As outcomes only, here is the BTS agreement under each candidate (container
count; bias in brackets):

| Register | Ships | LA-LB near shore, 2021 | All U.S., held out | East Coast, held out | Other ports, held out |
|---|---|---|---|---|---|
| shares 0.2 and 0.5 (development setting) | 2,512 | 38.5 (-19.2) | 15.5 (+1.3) | 10.7 (+0.4) | 10.4 (+1.2) |
| **shares 0.15 and 0.5 (the rule's choice)** | **2,708** | **46.7 (-11.0)** | **16.1 (+1.9)** | **11.1 (+0.8)** | **10.9 (+1.7)** |
| fuller list, 0.2 and 0.5 | 2,829 | 44.0 (-13.7) | 16.4 (+2.2) | 11.4 (+1.1) | 11.2 (+2.0) |

The rule's choice restores the 2021 count. On the held-out dates it moves the
national bias from +1.3 to +1.9 ships, so it is not the setting a BTS-tuned
choice would have made. The national correlation is 0.94 under all three.

## What it means

* **The container count is the label to compare with BTS.** At LA-LB it meets
  Report 01's target of a bias under 1 ship (0.0 on the held-out dates; large
  cargo +0.9, all cargo +3.5) and tracks the official count best (r 0.81
  against 0.58 and 0.38). Every series improves:
  national correlation from 0.60 (all cargo) and 0.72 (large) to 0.94, and the
  coasts from 0.33-0.82 to 0.84-0.94.
* **All cargo ships remain the headline queue.** Car carriers and bulkers
  waiting are real congestion for the ports they use. The container count is
  the validated measurement and the like-for-like series; both are served
  (`waiting_container_mean` in the panel, the queue-history API and the methods
  page chart).
* **Savannah is measured almost exactly** (bias -0.3 and +0.2 ships, r 0.99 and
  0.95, in the two periods). The over-count for other ports on held-out dates
  (+1.7 ships) has not been traced. Candidates are monitored ports outside
  BTS's list, feeder or con-ro ships BTS does not count, and slowly drifting
  ships counted as waiting (EXP-06 finds that halving the loitering area takes
  the national bias to +0.3).
* **The tag is learned from behaviour, and it has to be re-checked as the data
  grows.** A dock's class depends on which ships use it. The selection rule
  makes the choice of shares mechanical and auditable at every rebuild, and
  `vessels_check.json` keeps the whole grid.
* **LA-LB in 2021-2022 cannot be measured from shore receivers.** The pipeline
  says so (the segment is reported on its own), and a satellite-capable AIS
  source is the only fix for that kind of offshore queue (PLAN.md sections 5.3
  and 6).

## Caveats

* The state rules were first set by inspecting a single day (19 October 2021),
  and the 60 nm port radius was widened from 40 nm after seeing Savannah's
  2022 queue anchor further out: that one parameter was tuned on the Savannah
  series. Nothing was tuned on the held-out dates.
* The selection rule for the tag was written down after the full build's
  LA-LB 2021 count had been seen (above). It reproduces the development
  build's choice, it uses only name-based labels, and it worsens the held-out
  national agreement slightly. Even so, a reader should know when it was
  written.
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
* EXP-06 measures how much the state thresholds move these numbers; only the
  port radius matters much.
