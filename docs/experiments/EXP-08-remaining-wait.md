# EXP-08: How much longer will a ship that is already waiting wait?

Status: done on the development build (January to May 2024). It is rerun
on the full build with the same command, and the numbers below will then be
replaced.

## What

For a ship already in the queue at a port, given how long it has waited, what
is the chance it reaches a berth there within 6, 12, 24 and 48 hours? Can a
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
* **Competing outcomes.** On the development build, 4,384 of 17,722 waits
  (25%) ended without a berth at the port: lightering, waiting for orders,
  or berthing somewhere else. Dropping those waits, or counting them as
  berths, biases the answer.
* **Elapsed time matters.** The chance of a berth in the next day does not
  fall steadily as the wait grows (see the landmark table below), so "the
  median wait minus the time already waited" is the wrong answer.

Report 03 ([research/03-ml-methods-review.md](../research/03-ml-methods-review.md),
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
  formulation handles the censoring without bias. On the development build,
  training waits began before 2024-04-15 (115,362 intervals) and test waits
  on or after it (48,882 intervals). On the full build the test period starts
  at the same date as the other models' test periods.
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
| Tests | [`tests/test_remaining_wait.py`](../../tests/test_remaining_wait.py): interval construction, the 14-day cap, the queue-position sweep against brute force, life-table shrinkage, cumulative incidence, the snapshot join |
| Command | `dockwise models run remaining` |
| Reads | `data/processed/labels/episodes.parquet` (through `wait_time.build_calls`), the port-day panel |
| Writes | `data/processed/models/remaining_wait/`: `backtest.parquet`, `latest.parquet` (one row per ship waiting at the last hour), `report.md`, `card.json` |
| Served | `/api/v3/ports/{port}/vessels` adds `waited_hours`, `p_berth_24h` and `hours_to_even` per waiting ship; `/api/v3/ports/{port}/wait-time` adds a `waiting_now` summary; the offline advisor's answer to wait questions cites it; the frontend's vessel panel shows "Waited so far" and "Chance of a berth within 24 h" |

## Results (development build)

17,722 waits: 13,032 berthed, 4,384 left without a berth, 306 still
waiting at the end of the data.

**Interval log loss on the test waits (lower is better).**

| Model | Log loss | Improvement over the life table, 95% CI |
|---|---|---|
| Life table (port × class × hours waited) | 0.3635 | |
| Model without queue position | 0.3568 | |
| **Model** | **0.3499** | **3.0% to 4.4%** |

Adding queue position on its own improves on the model without it by 1.6% to
2.3% (95% CI). The gate passed, so the model is served.

The first run trained on every interval of the training waits, including
those that fell after the test start. That leaked a little of the test
period into training. It scored 0.3484 against 0.3632 (95% CI 3.2% to 4.7%).
Censoring at the test start, as above, costs 0.0015 of log loss and leaves
the conclusion unchanged.

**P(berth within 24 h) at landmarks.** The "constant" column is the Brier
score of always predicting the observed test rate. That rate is not known in
advance, so this is a generous comparator.

| Hours waited | Waits | Berthed within 24 h | Brier, model | Brier, life table | Brier, constant |
|---|---|---|---|---|---|
| 0 | 5,331 | 31.1% | 0.193 | 0.201 | 0.214 |
| 12 | 4,136 | 35.8% | 0.203 | 0.216 | 0.230 |
| 24 | 2,966 | 32.2% | 0.196 | 0.207 | 0.218 |
| 48 | 1,755 | 28.7% | 0.192 | 0.200 | 0.205 |

**Reliability of P(berth within 24 h).**

| Predicted | Waits | Mean predicted | Observed |
|---|---|---|---|
| 0.0–0.1 | 1,309 | 0.058 | 0.070 |
| 0.1–0.2 | 2,599 | 0.148 | 0.165 |
| 0.2–0.3 | 2,902 | 0.253 | 0.274 |
| 0.3–0.4 | 3,064 | 0.349 | 0.374 |
| 0.4–0.5 | 2,210 | 0.445 | 0.436 |
| 0.5–0.6 | 1,215 | 0.543 | 0.507 |
| 0.6–0.7 | 512 | 0.645 | 0.580 |
| 0.7–0.8 | 256 | 0.740 | 0.637 |
| 0.8–0.9 | 71 | 0.849 | 0.732 |
| 0.9–1.0 | 50 | 0.955 | 0.860 |

## What it means

* **The survival model is served.** It beats port history on every measure,
  at every landmark. The gain is modest, about 4% in log loss and 4–6% in
  Brier score. Whether a ship berths in the next day is hard to predict from
  AIS alone. Even the model is only 6–12% better than a constant (the
  "constant" column).
* **Queue position is real information.** Knowing how many ships of the same
  class are waiting, and how many arrived first, accounts for about half of
  the gain over the life table (0.0069 of the 0.0136 drop in log loss). This is the one feature
  set that a live AIS feed provides and port history cannot.
* **Elapsed time is not a countdown.** A ship that has waited 48 hours has
  about the same chance of a berth in the next day (29%) as one that just
  arrived (31%). "Typical wait minus time waited" would give the long
  waiters a confident and wrong answer.
* **Probabilities up to 0.6 are within 4 points of what happened; above 0.6
  they are too high.** For example, 0.85 predicted against 0.73 observed.
  About 6% of the landmark predictions are above 0.6. Before the API presents a high probability
  as "very likely", the next step is to recalibrate the 24-hour incidence
  with isotonic regression on a calibration window (not done yet).

## Caveats

* **Development build only.** Four and a half months of training and seven
  weeks of test, all in the first half of 2024. Seasonality and the 2024–25
  disruptions are not represented.
* **Report 03's survival metrics were not all computed.** It recommended
  Uno's C-index, the integrated Brier score and D-calibration. The interval
  log loss (a proper score for the whole hazard) and the landmark Brier and
  reliability tables cover discrimination and calibration at the horizon
  that is served. The C-index and the integrated Brier score over 6–48 h are
  still to do.
* **The queue is frozen at forecast time.** For 48-hour answers this
  ignores ships that join or leave meanwhile. The served headline is 24 h
  for that reason.
* **Visibility.** A ship waiting beyond shore-receiver range is not seen,
  so neither its wait nor its place in the queue is counted. At LA–Long
  Beach this was the norm in late 2021 (see
  [EXP-01](EXP-01-label-validation.md)).
* **A wait is a stop pattern, not a declared status.** Ships that anchor to
  bunker, change crew or wait for orders with no intention of berthing are
  counted as waits that end in LEAVE. That is why LEAVE is modelled as a
  competing outcome rather than ignored. It also means "chance of a berth"
  is lower than a terminal operator would quote for ships that are actually
  in line.
* **No tuning on the test period.** The interval length, bands, shrinkage
  and model settings were set before the test scores were first computed,
  and have not been changed since.
