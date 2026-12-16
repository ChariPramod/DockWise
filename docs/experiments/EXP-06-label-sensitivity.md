# EXP-06: how much do the label thresholds move the counts?

**Status:** done on the full build (131 held-out BTS dates, 2 January 2024 to
22 September 2026), with the final container register of EXP-01 (2,708 ships).
**Code:** [`scripts/exp06_sensitivity.py`](scripts/exp06_sensitivity.py); the
rules themselves are in `src/dockwise/labels/states.py` and `reference.py`.
**Command:** `uv run python docs/experiments/scripts/exp06_sensitivity.py`
(about 12 minutes).
**Where:** reads `data/interim/vessel_hours/`, the container register
`data/processed/labels/vessels.parquet` and the BTS series; writes
`data/processed/labels/sensitivity.parquet`.

## What

Every count in DockWise comes from a handful of hand-set thresholds: how slow
a ship must be to count as stationary, how little ground a drifting ship may
cover, how close to a dock a berthed ship must be, and how far from a port a
waiting ship may be. This experiment halves and doubles each one in turn and
measures how far the counts move, and whether the agreement with BTS from
EXP-01 survives.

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
  reclassified from the stored vessel-hour table, which holds every input the
  rules read (median speed, navigational status, position, and the ground
  covered over the surrounding hours), so no AIS has to be re-read.
* **Variants.** Each threshold is halved and doubled with every other rule as
  it is:

  | Threshold | As set | Half | Double |
  |---|---|---|---|
  | stationary: median speed at most (`STILL_KN`) | 0.5 kn | 0.25 | 1.0 |
  | loitering: median speed under (`LOITER_KN`) | 3 kn | 1.5 | 6 |
  | loitering: ground covered per hour of span (`LOITER_NM_PER_HOUR`) | 1.25 nm | 0.625 | 2.5 |
  | at berth: dock point within (`BERTH_DOCK_M`) | 500 m | 250 | 1,000 |
  | port radius, for waiting and attribution (`PORT_RADIUS_NM`, `ATTRIBUTION_RADIUS_NM`) | 60 nm | 30 | 120 |

  The two radii move together, so a ship counted as waiting near a port can
  still be charged to one. The loitering window (2 hours either side) is not
  varied: it is baked into the vessel-hour table and would need the raw
  positions re-read.
* **Held fixed.** The container-ship register (2,708 ships). Changing the berth
  rule would in reality also change which docks and ships the register calls
  container, so holding it fixed isolates the classification itself.
* **Measures.** The change in the average number of ships waiting and at berth,
  summed over all ports and dates, against the rules as set; and, as in
  EXP-01, the bias and mean absolute difference of the container count against
  six BTS series.

## Results

### Counts

| Variant | Ships waiting, all ports | At berth, all ports |
|---|---|---|
| rules as set | 0 | 0 |
| stationary at 0.25 kn | +0.1% | -0.4% |
| stationary at 1.0 kn | -0.1% | +0.4% |
| loitering under 1.5 kn | -1.0% | 0.0% |
| loitering under 6 kn | +1.0% | 0.0% |
| loitering area 0.625 nm per hour | -3.2% | 0.0% |
| loitering area 2.5 nm per hour | +3.4% | 0.0% |
| dock within 250 m | +5.6% | -3.3% |
| dock within 1,000 m | -5.3% | +3.0% |
| **port radius 30 nm** | **-19.9%** | -4.1% |
| **port radius 120 nm** | **+10.6%** | +2.6% |

### Agreement with BTS (container count, held-out dates)

Bias in ships, AIS minus official, with the mean absolute difference in brackets:

| Variant | LA-LB | Savannah | All U.S. | East Coast | Gulf Coast | West Coast |
|---|---|---|---|---|---|---|
| rules as set | 0.0 (0.3) | +0.2 (0.7) | +1.9 (2.6) | +0.8 (1.8) | +0.5 (0.9) | +0.5 (0.7) |
| stationary at 0.25 kn | +0.1 (0.3) | +0.2 (0.7) | +1.9 (2.6) | +0.8 (1.8) | +0.5 (0.9) | +0.6 (0.8) |
| stationary at 1.0 kn | 0.0 (0.3) | +0.2 (0.7) | +1.9 (2.6) | +0.8 (1.8) | +0.5 (0.9) | +0.5 (0.8) |
| loitering under 1.5 kn | 0.0 (0.3) | +0.1 (0.7) | +1.6 (2.4) | +0.6 (1.7) | +0.5 (0.9) | +0.5 (0.7) |
| loitering under 6 kn | +0.1 (0.3) | +0.2 (0.7) | +2.0 (2.7) | +0.9 (1.8) | +0.5 (0.9) | +0.6 (0.8) |
| loitering area 0.625 nm per hour | 0.0 (0.3) | -0.1 (0.7) | +0.3 (1.9) | -0.4 (1.5) | +0.4 (0.8) | +0.3 (0.6) |
| loitering area 2.5 nm per hour | +0.1 (0.4) | +0.5 (0.9) | +3.8 (4.1) | +2.3 (2.9) | +0.6 (0.9) | +0.8 (1.0) |
| dock within 250 m | +0.2 (0.4) | +0.2 (0.8) | +2.3 (2.9) | +1.1 (1.9) | +0.6 (0.9) | +0.7 (0.8) |
| dock within 1,000 m | 0.0 (0.3) | +0.2 (0.7) | +1.7 (2.5) | +0.8 (1.7) | +0.5 (0.9) | +0.5 (0.7) |
| **port radius 30 nm** | 0.0 (0.3) | **-4.0 (4.0)** | **-7.7 (7.7)** | **-7.8 (7.8)** | -0.1 (0.9) | +0.2 (0.5) |
| **port radius 120 nm** | +0.1 (0.3) | +0.2 (0.8) | **+4.2 (4.4)** | **+2.6 (3.1)** | +0.7 (0.9) | +0.8 (1.0) |

The first run of this experiment used the register as it stood before the
full build's threshold check (2,512 ships; EXP-01 explains the change). The
counts table is the same, since the register affects only the container count.
Against BTS, the rules as set then had a national bias of +1.3 ships. Every
conclusion below held in both runs.

## What it means

* **One threshold carries the result: the port radius.** At 30 nm a fifth of
  waiting ship-hours disappear, Savannah's count falls 4 ships short of an
  official mean of 4.2, and the East Coast count 8 short. Ships bound for
  Savannah and the other East Coast ports anchor well offshore. At 120 nm the
  national bias grows from +1.9 to +4.2 ships. The radius is also the one
  threshold that was tuned on BTS data (widened from 40 to 60 nm after
  Savannah's 2022 queue was seen anchoring further out; EXP-01, Caveats). On
  dates never used for tuning, 60 nm has a smaller mean absolute difference
  than either half or double for Savannah, the East Coast and the nation, so
  that tuning carried over rather than overfitting one queue. The coasts where
  the radius hardly matters differ by a few tenths: on the West Coast 30 nm is
  closer (0.5 against 0.7), on the Gulf the three tie at 0.9.
* **The speed thresholds hardly matter.** Halving or doubling the stationary
  speed moves 0.1% of waiting hours; the loitering speed moves 1%. Ships at
  anchor are either still or clearly under way, with little in between.
* **The berth radius trades ships between berth and waiting.** Halving it to
  250 m moves 3.3% of berth hours into waiting: a still ship 250-500 m from the
  nearest dock point that does not report "moored" then passes the loitering
  test. Agreement with BTS barely moves, which suggests most of those ships are
  alongside rather than at anchor. The at-berth count is the more exposed of
  the two, by about 3%.
* **The loitering area is the second-largest lever, and the one hint of
  room for improvement.** Halving it removes 3.2% of waiting hours and takes
  the national bias from +1.9 to +0.3 ships, the East Coast from +0.8 to -0.4.
  EXP-01 left the +1.7-ship over-count at "other ports" untraced, and slowly
  drifting ships counted as waiting are one candidate. This is a held-out
  result: changing the threshold because of it would spend the held-out set,
  so the threshold stays as set. A future tuning round would need fresh dates
  (for example 2027 BTS dates, once NOAA publishes the AIS).
* **No knife edge.** Apart from the radius and the loitering area, no variant
  moves any series' bias by more than 0.4 ships from the rules as set. The
  agreement in EXP-01 does not depend on the exact values of the speed and
  berth thresholds.

## Caveats

* One threshold at a time. Interactions (a smaller radius with a looser
  loitering area, say) are not explored.
* The register is held fixed; a different berth rule would also reshape it.
  This isolates the classification, but understates the total effect of the
  berth radius on the container count.
* Counts are daily means over all ports. A threshold that hardly moves the
  national total can still move one port a lot: the radius matters at
  Savannah and on the East Coast and not at all on the West Coast.
* The loitering window is not varied, and neither is the attribution rule
  (calls over distance squared).
* BTS counts at one moment; the AIS counts are daily means (as in EXP-01).
