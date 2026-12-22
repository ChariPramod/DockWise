# EXP-06: how much do the label thresholds move the counts?

**Status:** done on the full build (131 held-out BTS dates, 2 January 2024 to
22 September 2026), with the container register of EXP-01 (2,700 ships). Rerun
in December 2026 after a review changed the label rules;
[what that changed](#what-the-december-2026-review-changed) is set out below.
**Code:** [`scripts/exp06_sensitivity.py`](scripts/exp06_sensitivity.py); the
rules themselves are in `states.py`, `reference.py` and `episodes.py` under
`src/dockwise/labels/`.
**Command:** `uv run python docs/experiments/scripts/exp06_sensitivity.py`
(18 minutes on the last run).
**Where:** reads `data/interim/vessel_hours/`, `data/interim/ais_positions/`
(for one variant), `episodes.parquet` and the container register
`vessels.parquet` in `data/processed/labels/`, the reference geography and the
BTS series; writes `data/processed/labels/sensitivity.parquet`.

## What

Every count in DockWise comes from a handful of hand-set thresholds: how slow
a ship must be to count as stationary, how little ground a drifting ship may
cover, how close to a dock a berthed ship must be, how far from a port a
waiting ship may be, how long a vessel must be to count at all, and how long a
ship may wait before it is idle. This experiment halves and doubles each one in
turn and measures how far the counts move, and whether the agreement with BTS
from EXP-01 survives.

## Why

EXP-01 shows that the rules as set agree with the official counts. It does not
show whether that agreement is a knife-edge result of one lucky setting, or
which threshold deserves care. Report 03 lists thresholds tuned on one port
(Savannah) among the main evaluation risks and asks for them to be checked
before reuse (its risk 9). EXP-01 checks them on six more series; this
experiment checks how much they matter at all, and so which numbers in
ARCHITECTURE.md are load-bearing.

## How

* **Dates.** The BTS survey dates of the held-out period, 131 in all. Each is
  reclassified from the stored vessel-hour table, which holds the inputs the
  rules read (median speed, navigational status, position, length, and the
  ground covered over the surrounding hours). One variant needs more: the table
  leaves out vessels known to be under 100 m, so for the 50 m limit each date is
  rebuilt from the stored AIS positions of that day and the days either side.
* **Variants.** Each threshold is halved and doubled with every other rule as
  it is, which makes 14 variants and the rules as set:

  | Threshold | As set | Half | Double |
  |---|---|---|---|
  | stationary: median speed at most (`STILL_KN`) | 0.5 kn | 0.25 | 1.0 |
  | loitering: median speed at most (`LOITER_KN`) | 3 kn | 1.5 | 6 |
  | loitering: ground covered per hour of span, at most (`LOITER_NM_PER_HOUR`) | 1.25 nm | 0.625 | 2.5 |
  | at berth: dock point within (`BERTH_DOCK_M`) | 500 m | 250 | 1,000 |
  | port radius, for waiting and attribution (`PORT_RADIUS_NM`, `ATTRIBUTION_RADIUS_NM`) | 60 nm | 30 | 120 |
  | small craft: left out if known to be under (`MIN_LENGTH_M`) | 100 m | 50 | 200 |
  | idle: no longer counted after waiting (`MAX_WAIT_DAYS`) | 30 days | 15 | 60 |

  The two radii move together, so a ship counted as waiting near a port can
  still be charged to one, and the test for foreign waters is rebuilt to match.
  The loitering window (2 hours either side) is not varied: it is built into the
  vessel-hour table, so the whole table would have to be rebuilt.
* **Held fixed.** The container-ship register (2,700 ships). Changing the berth
  rule would in reality also change which docks and ships the register calls
  container, so holding it fixed isolates the classification itself. The spells
  of waiting that the idle limit is timed on are also those of the rules as set.
* **Measures.** The change in the average number of ships waiting and at berth,
  summed over all ports and dates, against the rules as set; and, as in
  EXP-01, the bias and mean absolute difference of the container count against
  six BTS series.

## Results

### Counts

With the rules as set, 273.7 ships are waiting and 427.2 are at berth on an
average one of these dates. Changes against that:

| Variant | Ships waiting, all ports | At berth, all ports |
|---|---|---|
| rules as set | 0 | 0 |
| stationary at 0.25 kn | -0.1% | -0.3% |
| stationary at 1.0 kn | 0.0% | +0.3% |
| loitering at 1.5 kn | -0.6% | 0.0% |
| loitering at 6 kn | +0.3% | 0.0% |
| loitering area 0.625 nm per hour | -2.6% | 0.0% |
| loitering area 2.5 nm per hour | +2.9% | 0.0% |
| dock within 250 m | +3.4% | -2.3% |
| dock within 1,000 m | -4.0% | +2.7% |
| **port radius 30 nm** | **-17.4%** | -1.0% |
| port radius 120 nm | +3.5% | +0.2% |
| **under 50 m left out** | +5.2% | **+22.5%** |
| **under 200 m left out** | **-50.9%** | **-55.2%** |
| idle after 15 days | -3.5% | 0.0% |
| idle after 60 days | +1.0% | 0.0% |

### Agreement with BTS (container count, held-out dates)

Bias in ships, AIS minus official, with the mean absolute difference in brackets:

| Variant | LA-LB | Savannah | All U.S. | East Coast | Gulf Coast | West Coast |
|---|---|---|---|---|---|---|
| rules as set | +0.1 (0.3) | +0.2 (0.7) | +1.3 (2.2) | +0.6 (1.6) | +0.3 (0.7) | +0.5 (0.7) |
| stationary at 0.25 kn | +0.1 (0.3) | +0.2 (0.7) | +1.3 (2.2) | +0.6 (1.6) | +0.3 (0.7) | +0.5 (0.7) |
| stationary at 1.0 kn | +0.1 (0.3) | +0.2 (0.7) | +1.3 (2.2) | +0.5 (1.6) | +0.3 (0.7) | +0.5 (0.7) |
| loitering at 1.5 kn | 0.0 (0.3) | +0.1 (0.7) | +1.1 (2.0) | +0.4 (1.5) | +0.3 (0.7) | +0.4 (0.7) |
| loitering at 6 kn | +0.1 (0.3) | +0.2 (0.7) | +1.4 (2.3) | +0.6 (1.7) | +0.3 (0.7) | +0.5 (0.7) |
| loitering area 0.625 nm per hour | 0.0 (0.3) | -0.1 (0.7) | **-0.1 (1.7)** | **-0.5 (1.5)** | +0.2 (0.7) | +0.2 (0.5) |
| loitering area 2.5 nm per hour | +0.1 (0.4) | +0.5 (0.9) | **+3.0 (3.4)** | **+1.9 (2.5)** | +0.4 (0.8) | +0.7 (0.9) |
| dock within 250 m | +0.2 (0.4) | +0.2 (0.8) | +1.7 (2.4) | +0.8 (1.7) | +0.3 (0.7) | +0.6 (0.8) |
| dock within 1,000 m | 0.0 (0.3) | +0.2 (0.7) | +1.2 (2.1) | +0.5 (1.6) | +0.3 (0.7) | +0.4 (0.6) |
| **port radius 30 nm** | 0.0 (0.3) | **-4.0 (4.0)** | **-7.9 (8.0)** | **-7.8 (7.8)** | -0.3 (0.8) | +0.2 (0.5) |
| port radius 120 nm | +0.1 (0.3) | +0.2 (0.8) | **+2.5 (2.9)** | **+1.5 (2.1)** | +0.4 (0.8) | +0.6 (0.8) |
| under 50 m left out | +0.1 (0.3) | +0.2 (0.7) | +1.3 (2.2) | +0.6 (1.6) | +0.3 (0.7) | +0.5 (0.7) |
| under 200 m left out | 0.0 (0.3) | -0.1 (0.8) | **+0.2 (2.0)** | **-0.2 (1.7)** | +0.2 (0.7) | +0.3 (0.6) |
| idle after 15 days | +0.1 (0.3) | +0.2 (0.7) | +1.3 (2.2) | +0.6 (1.6) | +0.3 (0.7) | +0.5 (0.7) |
| idle after 60 days | +0.1 (0.3) | +0.2 (0.7) | +1.3 (2.2) | +0.6 (1.6) | +0.3 (0.7) | +0.5 (0.7) |

## What it means

* **Two rules carry the counts: the length limit and the port radius.** They are
  the only ones that move the all-port total of ships waiting or at berth by more
  than 4%. The length limit decides which vessels are ships at all; the radius
  decides which stopped ships belong to a port.
* **Doubling the length limit is not a small step.** The limit is there to drop
  supply vessels, dredges and other local craft. At 200 m it drops half the
  merchant fleet instead: of the 14,976 ships that waited or berthed on these
  dates, 7,441 are 100 to 199 m long. The most common length, both waiting and at
  berth, is 183 m, and ships of 180 to 199 m alone are a third of all waiting and
  berth hours. So -51% does not mean that the count is fragile near 100 m. It is
  the size of the fleet between the two limits.
* **The 100 m limit still matters, for ships at berth.** At 50 m, 96 more craft
  are at berth on an average date, 50 of them at Fourchon, a base for offshore
  supply vessels, and 14 more are waiting. None is in the container register, so
  BTS cannot say whether 50 or 100 m is right. The choice rests on what these
  craft are, not on agreement with an official count.
* **A better score is not always a better rule.** The 200 m limit brings the
  national bias from +1.3 to +0.2 ships by dropping the container ships under
  200 m, 1.0 of the 15.6 waiting on an average date. Part of that gain may be
  real: EXP-01 names feeder ships that BTS does not count as one possible source
  of the over-count. But the mean absolute difference gets slightly worse at
  Savannah (0.8 against 0.7 ships) and on the East Coast (1.7 against 1.6), and
  half of all other ships would go too.
* **The port radius carries the agreement with BTS.** At 30 nm a sixth of the
  waiting ships disappear, Savannah's count falls 4.0 ships short of an official
  mean of 4.2, and the East Coast's 7.8 short of 10.3. Container ships anchor far
  from the port they are charged to: 96% of their waiting hours at Savannah, 95%
  at the Port of Virginia and 69% at Charleston are more than 30 nm from the
  port's reference point. Doubling the radius matters less. At 120 nm the
  national bias grows from +1.3 to +2.5 ships.
* **60 nm holds up on dates that did not set it.** The radius is the one
  threshold tuned on BTS data (widened from 40 to 60 nm after Savannah's 2022
  queue was seen anchoring further out; EXP-01, Caveats). On these dates 60 nm
  has a smaller mean absolute difference than either half or double for
  Savannah, the East Coast, the Gulf Coast and the nation. LA-LB shows no
  difference, and on the West Coast 30 nm is closer (0.5 against 0.7).
* **The loitering area is the next lever on BTS agreement, and a hint of room
  for improvement.** Halving it removes 2.6% of waiting ships and takes the
  national bias from +1.3 to -0.1 ships and the East Coast from +0.6 to -0.5. The
  mean absolute difference is equal or smaller on all six series. EXP-01 leaves
  an over-count of 1.1 ships at "other ports" untraced, and slowly drifting ships
  counted as waiting are one candidate. The threshold stays as set: choosing it
  by its score on these dates would use up the check. A future tuning round would
  need fresh dates (for example 2027 BTS dates, once NOAA publishes the AIS).
* **The berth radius trades ships between berth and waiting.** In ships the two
  counts move about equally. Halving the radius to 250 m moves 9.2 ships a day
  from berth to waiting; doubling it moves 10.9 the other way. In percent the
  waiting count moves more, because it is the smaller of the two. BTS says little
  about these ships, since only 0.4 of the 9.2 are container ships. Their own
  reports say more: 6.2 of the 9.2 give their status as "at anchor", most of them
  on the lower Mississippi, outside NOAA's anchorage polygons. So the rule as set
  probably counts a few anchored ships as berthed. A wider radius would add to
  them: 9.3 of the 10.9 also report "at anchor". Crews set that status by hand
  and it can be out of date, so this is a lead, not proof.
* **The idle limit is a matter of definition.** At 15 days 3.5% of waiting ships
  drop out; at 60 days 1.0% come back. No container series moves by as much as
  0.1 ships, so BTS cannot choose between them.
* **The speed thresholds hardly matter.** Halving or doubling the stationary
  speed moves the waiting count by 0.1% or less, and the loitering speed moves it
  by 0.6% or less. Nearly all waiting ships are still: 97% of waiting hours are
  at 0.5 kn or below.
* **No knife edge.** Apart from the radius, the loitering area and the 200 m
  length limit, no variant moves any series' bias by more than 0.4 ships from the
  rules as set. The agreement in EXP-01 does not depend on the exact values of
  the speed, berth and idle thresholds.

## What the December 2026 review changed

The review corrected the label rules, and this experiment was rerun on the
rebuilt labels with four new variants, for the two limits the review added.

| | Before | After |
|---|---|---|
| Variants, besides the rules as set | 10 | 14 |
| Ships waiting, at berth, average date | 312.4, 566.3 | 273.7, 427.2 |
| National bias, rules as set | +1.9 (2.6) | +1.3 (2.2) |
| Port radius 30 nm: ships waiting | -19.9% | -17.4% |
| Port radius 120 nm: ships waiting | +10.6% | +3.5% |
| ... national bias | +4.2 (4.4) | +2.5 (2.9) |
| Dock within 250 m: ships waiting | +5.6% | +3.4% |
| Loitering area halved: national bias | +0.3 (1.9) | -0.1 (1.7) |

* **Craft under 100 m.** Leaving them out is the main reason why doubling the
  port radius matters less. On a sample of every tenth date, a 120 nm radius
  would add 18.5 of them a day to the waiting count. It also nearly halves the
  effect of the berth radius: on the same dates, 250 m adds 16.5 waiting ships
  with small craft included and 9.1 without.
* **Foreign ports and waters.** A wider radius also used to pull ships bound for
  neighbouring countries into US queues. At 120 nm, 10.4 more ships a day now
  count as waiting but are charged to no US port.
* **The length limit is now one of the two rules that matter most.** The first
  version named the port radius alone, because it had no length limit to vary.
* **A reading withdrawn.** The first version took the ships between 250 and 500 m
  from a dock to be mostly alongside. Their reported status points the other way.

## Caveats

* **The dates are held out, not blind.** The review changed the rules after the
  first run of this experiment was known, and the length and idle limits were set
  by looking at AIS data from 2024 to 2026. Their reasons were craft size and the
  length of waits, not this table or the agreement with BTS. No rule has been
  changed because of this experiment. The five thresholds of the first run have
  the values they had before it.
* One threshold at a time. Interactions (a smaller radius with a looser
  loitering area, say) are not explored.
* **Counts only, not forecasts.** The models were not retrained or scored for any
  variant, so nothing here says how accurate the forecasts would be under other
  rules.
* The register is held fixed; a different berth rule would also reshape it.
  This isolates the classification, but understates the total effect of the
  berth radius on the container count.
* Counts are daily means over all ports. A threshold that hardly moves the
  national total can still move one port a lot. The radius also decides which
  port a ship is charged to: at 30 nm Houston loses nearly its whole queue of 46
  ships, because they wait more than 30 nm from its reference point, and
  Galveston gains 34. At 120 nm Houston gains 17, nearly all from its neighbours.
* The idle limit is applied only approximately. Craft of 50 to 99 m have no
  stored waits to time, so all their waiting hours count and the +5.2% is
  slightly high. Waits are timed from 1 January 2024, so the 30-day limit cannot
  act on the first 5 of the 131 dates, nor the 60-day limit on the first 9.
* **Some anchored ships count as berthed.** A stationary ship within 500 m of a
  dock counts as at berth even when it reports "at anchor", unless it lies in a
  charted anchorage. That is about 9 of the 427 ships at berth on an average
  date, 7 of them at New Orleans and South Louisiana.
* The loitering window is not varied, and neither are the attribution rules (the
  nearest port for a ship at berth, calls over distance squared for a waiting
  one) or the rules for joining hours into one wait.
* BTS counts container ships only. The variants that mostly move other ships (the
  50 m length limit, the idle limit, the berth radius) are barely tested by it.
* BTS counts at one moment; the AIS counts are daily means (as in EXP-01).
