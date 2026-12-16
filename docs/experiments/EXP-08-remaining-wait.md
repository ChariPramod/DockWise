# EXP-08: How much longer will a ship that is already waiting wait?

Status: done on the full build (1 January 2024 to 30 September 2026; test
waits from 1 July 2025). The full build also found and fixed a train/serve
mismatch in which port a wait is charged to (below). The development-build
results are summarised where they differ.

## What

For a ship already in the queue at a port, given how long it has waited, what
is the chance its wait ends at a berth within 6, 12, 24 and 48 hours? Can a
model answer that better than the port's own history (a life table)?

## Why

The wait-time model ([EXP-04](EXP-04-wait-time.md)) answers a planner's
question: *if my ship arrives tomorrow, how long will it wait?* Someone
watching a ship that is already at anchor asks a different question: *it
has been out there 30 hours, so when will it get in?* Before this model, the
API had no answer to that question. The two questions also need different
statistics:

* **Censoring.** The longest waits are the ones most likely to still be open
  when the data stops. A model that learns only from finished waits
  underestimates waits exactly when queues are long.
* **Competing outcomes.** On the full build, 24,963 of 114,722 waits (22%)
  ended without a berth: lightering, bunkering or waiting for orders.
  Dropping those waits, or counting them as berths, biases the answer.
* **Elapsed time matters.** The chance of a berth in the next day does not
  fall steadily as the wait grows (see the landmark table below), so "the
  median wait minus the time already waited" is the wrong answer.

Report 03 ([research/03-methods-literature.md](../research/03-methods-literature.md),
recommendation R2) recommended a survival formulation for these reasons.

## How

### High level

A discrete-time competing-risks hazard model. Each wait is cut into 6-hour
intervals. In each interval the ship berths, leaves without berthing, or
keeps waiting. A classifier predicts the probability of each outcome from
what is known at the start of the interval. These per-interval probabilities
are then chained into the probability of berthing within *u* hours (the
cumulative incidence).

### Low level

* **Waits** come from `wait_time.build_calls`: a call is a ship's visit to a
  port, with dock shifts merged. A call that begins with a wait (any
  waiting time before the first berth, `raw_wait_hours > 0`) is one wait. Its
  outcome is BERTH (the first berth of the call), LEAVE (the call ended with
  no berth) or CONTINUE (still waiting when the data stops: censored).
* **Which port a wait belongs to** (`remaining_wait.attributed`). A ship still
  waiting has not berthed, so all that is known of its port at serving time
  is what the attribution rule made of its anchorage. Training uses the same:
  each wait is charged to its attributed port, and the berth that ends it is
  counted there too, even when the ship berths at a neighbouring port. The
  episode table charges a finished wait to the port where the ship then
  berthed (`port_final`), which is right for the wait-time question (the
  destination is named) but not here. The first version trained that way;
  the results below show what it cost.
* **Intervals.** A wait of *d* hours that ended contributes ⌊d/6⌋ + 1
  intervals. The last one carries the outcome. A censored wait contributes
  only its ⌊d/6⌋ complete intervals, all labelled CONTINUE, so the model
  never learns that an open wait "ended". Waits are followed for 56
  intervals (14 days) at most.
* **Features at the start of each interval** (13): hours waited so far; port
  and region codes; tanker or not; length; **queue position**, meaning how many
  ships of the same class are waiting at the port right now
  (`queue_class_now`) and how many of those began waiting earlier (`ahead`);
  the port's queue and ships at berth the day before, its 7-day berth
  activity and its queue against normal; hour of day and day of week. Queue
  position is computed exactly for every interval by a sweep over time with
  a Fenwick tree over wait start ranks, O((waits + intervals) log waits).
* **Model.** `HistGradientBoostingClassifier` (multinomial: continue, berth,
  leave; 300 iterations, learning rate 0.05, 31 leaves, 100 rows per leaf at
  least).
* **Forecast.** P(berth within *u* h) = Σ over the next *u*/6 intervals of
  P(still waiting at the interval's start) × P(berth in the interval).
  Elapsed time, hour and weekday advance from one interval to the next. The
  queue is held at its value at the time of the forecast. `hours_to_even` is
  the first horizon at which the probability passes one half (empty if it
  does not within 14 days).
* **Baseline: life table.** The same two hazards, counted per port × class ×
  band of hours waited (0–6, 6–12, 12–24, 24–48, 48–96, 96+ h). Each one is
  shrunk toward the class-wide hazard of the band with 30 intervals of
  pseudo-data, so a port with few waits borrows from the rest. This is a
  grouped Kaplan–Meier / Aalen–Johansen estimate: the best answer port
  history alone can give.
* **Split.** By the day the wait began. Training waits are also censored at
  the test start: only their intervals that had ended by then are used.
  That is all a model fitted on that day could have known, and the hazard
  formulation handles the censoring without bias. Training waits began
  before 1 July 2025 (598,384 intervals); test waits on or after it (462,924
  intervals), the same test start as the other models.
* **Metrics.**
  * Multinomial log loss per test interval: a proper score that uses
    censored waits correctly and needs no censoring weights.
  * At landmarks of 0, 12, 24 and 48 hours waited: the Brier score of
    P(berth within 24 h), on waits whose outcome 24 hours later is known.
  * The reliability of that probability in ten bins.
* **Gate.** The model is served only if its log-loss improvement over the life
  table has a 95% interval above zero. The bootstrap resamples whole days on
  which waits began, because waits that start on the same day share a queue.
* **Ablation.** The same model without the two queue-position features.

## Where

| | |
|---|---|
| Code | [`src/dockwise/models/remaining_wait.py`](../../src/dockwise/models/remaining_wait.py) |
| Tests | [`tests/test_remaining_wait.py`](../../tests/test_remaining_wait.py): interval construction, the 14-day cap, waits and their berths charged to the attributed port, the queue-position sweep against brute force, life-table shrinkage, cumulative incidence, the snapshot join |
| Command | `dockwise models run remaining`; the port comparison: `uv run python docs/experiments/scripts/exp08_attribution.py` ([script](scripts/exp08_attribution.py), about 30 seconds) |
| Reads | `data/processed/labels/episodes.parquet` (through `wait_time.build_calls`), the port-day panel |
| Writes | `data/processed/models/remaining_wait/`: `backtest.parquet`, `latest.parquet` (one row per ship waiting at the last hour), `report.md`, `card.json` |
| Served | `/api/v3/ports/{port}/vessels` adds `waited_hours`, `p_berth_24h` and `hours_to_even` per waiting ship; `/api/v3/ports/{port}/wait-time` adds a `waiting_now` summary; the offline advisor's answer to wait questions cites it; the frontend's vessel panel shows "Waited so far" and "Chance of a berth within 24 h" |

## Results

114,722 waits: 89,491 berthed, 24,963 left without a berth, 268 still
waiting at the end of the data.

### Which port a wait is charged to

Of the 152,522 waiting spells in the episode table that ended in a berth,
24.1% berthed at a port other than the one their anchorage was attributed
to. Twelve pairs of ports account for 62% of those moves, and most are a
gateway anchorage and the port up the channel or river: Port Aransas to
Corpus Christi (12% of all moves), Sabine Pass to Beaumont (8%), Galveston to
Houston (8%), Port of Virginia to Norfolk (7%), New Orleans to South
Louisiana (5%).

The supplement trains the model and the life table both ways and scores all
four on the same test waits, described as they would be at prediction time
(attributed ports):

| Trained on | Interval log loss (lower is better) |
|---|---|
| berth ports: the model (as first served) | 0.389 |
| berth ports: life table | 0.396 |
| **attributed ports: the model (served)** | **0.354** |
| attributed ports: life table | 0.373 |

* The served model against the attributed life table: 5.0% to 5.2% better
  (95% CI).
* The model as first served against the attributed life table: 3.9% to 4.5%
  **worse**.
* Training on attributed ports against training on berth ports: 8.7% to 9.1%
  better.

Training on berth ports used something unknown at prediction time, the port
the ship would berth at. That port is chosen by the outcome itself: a wait
that ends at a neighbouring port leaves its attributed port in training,
while a wait that ends with the ship leaving stays. The queue-position counts
moved with it. A model that passed its gate on berth-port test waits was,
at serving time, worse than a plain life table. The gate could not catch this,
because training and test data were built the same wrong way.

### The served model

**Interval log loss on the test waits.**

| Model | Log loss | Improvement over the life table, 95% CI |
|---|---|---|
| Life table (port × class × hours waited) | 0.3729 | |
| Model without queue position | 0.3602 | |
| **Model** | **0.3539** | **5.0% to 5.2%** |

Queue position improves on the model without it by 1.7% to 1.8% (95% CI).
The gate passed, so the model is served.

**P(berth within 24 h) at landmarks.** The "constant" column is the Brier
score of always predicting the observed test rate. That rate is not known in
advance, so this is a generous comparator.

| Hours waited | Waits | Berthed within 24 h | Brier, model | Brier, life table | Brier, constant |
|---|---|---|---|---|---|
| 0 | 50,990 | 34.8% | 0.198 | 0.210 | 0.227 |
| 12 | 38,834 | 38.1% | 0.211 | 0.223 | 0.236 |
| 24 | 27,830 | 34.6% | 0.205 | 0.217 | 0.226 |
| 48 | 16,584 | 29.1% | 0.191 | 0.200 | 0.206 |

**Reliability of P(berth within 24 h).**

| Predicted | Waits | Mean predicted | Observed |
|---|---|---|---|
| 0.0-0.1 | 5,750 | 0.070 | 0.066 |
| 0.1-0.2 | 19,498 | 0.156 | 0.165 |
| 0.2-0.3 | 37,751 | 0.253 | 0.273 |
| 0.3-0.4 | 34,472 | 0.348 | 0.369 |
| 0.4-0.5 | 21,900 | 0.444 | 0.480 |
| 0.5-0.6 | 8,200 | 0.543 | 0.591 |
| 0.6-0.7 | 3,583 | 0.644 | 0.682 |
| 0.7-0.8 | 1,659 | 0.742 | 0.779 |
| 0.8-0.9 | 849 | 0.857 | 0.848 |
| 0.9-1.0 | 576 | 0.946 | 0.957 |

### Development build, for comparison

17,722 waits, seven weeks of test in spring 2024, trained on berth ports and
scored on berth ports: model 0.3499 against 0.3635 for the life table (3.0%
to 4.4%); queue position worth 1.6% to 2.3%. The first development run also
trained on intervals that fell after the test start. Fixing that cost 0.0015
of log loss and left the conclusion unchanged.

## What it means

* **The survival model is served, now with ports as they are known.** It
  beats port history on every measure, at every landmark: 5% in log loss and
  4-6% in Brier score. Whether a ship berths in the next day is still hard to
  predict from AIS alone. The model is 7-13% better than a constant that
  already knows the test-period rate.
* **Describe training data as the server will see it.** The largest change in
  this experiment came from the definition of a label, not from the model:
  8.7-9.1% in log loss, more than the model's whole margin over the life table.
  The wait-time model had a smaller version of the same problem, in one
  feature, and it was fixed the same way ([EXP-04](EXP-04-wait-time.md)).
* **Queue position is real information.** Knowing how many ships of the same
  class are waiting, and how many arrived first, accounts for about a third
  of the gain over the life table (0.0063 of 0.0190 in log loss). It is the
  one feature set that a live AIS feed provides and port history cannot.
* **Elapsed time is not a countdown.** The chance of a berth in the next day
  is 35% on arrival, 38% after 12 hours and still 29% after 48 hours. It
  rises, then falls slowly. "Typical wait minus time waited" would give the
  long waiters a confident and wrong answer.
* **The probabilities run low by 1-5 points between 0.1 and 0.8.** For
  example, 0.54 predicted against 0.59 observed: waits in the test period
  ended faster than the model expected. On the development build the error
  ran the other way above 0.6. A recalibration step (isotonic regression on
  a recent window, refitted with the model) is the next step, before the API
  presents any probability as "likely" or "unlikely".

## Caveats

* **One test period.** Training on January 2024 to June 2025 and testing on
  July 2025 to September 2026 is one fold. The bootstrap resamples the days
  waits began, within it.
* **Gateway ports.** Charging waits to the attributed port matches what is
  known while a ship waits, but the attributed port is often a gateway
  anchorage. A ship listed as waiting at Port Aransas is usually bound for
  Corpus Christi; one at Sabine Pass, for Beaumont or Port Arthur. The same
  holds for the queue counts of those ports in every other table. The chance
  of a berth is reported for the wait, wherever the berth turns out to be.
* **Report 03's survival metrics were not all computed.** It recommended
  Uno's C-index, the integrated Brier score and D-calibration. The interval
  log loss (a proper score for the whole hazard) and the landmark Brier and
  reliability tables cover discrimination and calibration at the horizon
  that is served. The C-index and the integrated Brier score over 6-48 h are
  still to do.
* **The queue is frozen at forecast time.** For 48-hour answers this
  ignores ships that join or leave meanwhile. The served headline is 24 h
  for that reason.
* **Visibility.** A ship waiting beyond shore-receiver range is not seen,
  so neither its wait nor its place in the queue is counted. At LA-Long
  Beach this was the norm in late 2021 (see
  [EXP-01](EXP-01-label-validation.md)).
* **A wait is a stop pattern, not a declared status.** Ships that anchor to
  bunker, change crew or wait for orders with no intention of berthing are
  counted as waits that end in LEAVE. That is why LEAVE is modelled as a
  competing outcome rather than ignored. It also means "chance of a berth"
  is lower than a terminal operator would quote for ships that are actually
  in line.
* **No tuning on the test period, with one exception.** The interval length,
  bands, shrinkage and model settings were set on the development build and
  have not changed. The port rule was changed after the comparison above,
  which scores both rules on the test waits. The case for the change does not
  rest on that score: the berth port is unknown while a ship waits, so a
  model trained on it cannot be served as it was trained.
* **Feed gaps.** The numbers are from the run after the feed-gap fix of
  [EXP-01](EXP-01-label-validation.md), which changed the day-before queue
  and berth features on the 16 days the NOAA file is incomplete. The waits
  themselves come from the episodes and did not change. The served model's
  log loss moved from 0.3538 to 0.3539.
