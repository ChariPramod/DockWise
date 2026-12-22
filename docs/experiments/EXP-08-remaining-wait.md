# EXP-08: How much longer will a ship that is already waiting wait?

Status: done on the full build (1 January 2024 to 30 September 2026; test
waits from 1 July 2025). The first full build found and fixed a train/serve
mismatch in which port a wait is charged to (below). A review in December 2026
then found a leak in the queue-position features. The leak is fixed, the
labels are rebuilt and every result here is new;
[what that changed](#what-the-december-2026-review-changed) is set out below.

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
* **Competing outcomes.** On the full build, 19,722 of 100,390 waits (20%)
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
  intervals (14 days) at most. The 1,595 waits (1.6%) that lasted longer stay
  in the data, censored at that point.
* **Features at the start of each interval** (13): hours waited so far; port
  and region codes; tanker or not; length; **queue position**; the port's queue
  and ships at berth the day before, its 7-day berth activity and its queue
  against normal; hour of day and day of week.
* **Queue position** is two numbers. `queue_class_now` is the ship itself plus
  the other ships of its class waiting at the port at that moment. `ahead` is
  how many of those others began waiting earlier. The ship always counts
  itself, in training, scoring and serving alike. A ship that has waited 30
  days is idle, not in line, and stops counting from then on. Both numbers are
  computed exactly for every interval by a sweep over time with a Fenwick tree
  over wait start ranks, O((waits + intervals) log waits).
* **Model.** `HistGradientBoostingClassifier` (multinomial: continue, berth,
  leave; 300 iterations, learning rate 0.05, 31 leaves, 100 rows per leaf at
  least).
* **Forecast.** P(berth within *u* h) = Σ over the next *u*/6 intervals of
  P(still waiting at the interval's start) × P(berth in the interval).
  Elapsed time, hour and weekday advance from one interval to the next. The
  queue is held at its value at the time of the forecast. `hours_to_even` is
  the first horizon at which the probability passes one half (empty if it
  does not within the first 14 days of the wait).
* **Who gets an estimate.** Ships still waiting when the data stops. A chance
  is given only if its window ends within the first 14 days (336 h) of the
  wait, because training follows a wait no further. Otherwise it is empty and
  `no_estimate_reason` says why. A ship that has waited more than 30 days is
  idle and gets no estimate at all.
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
  before 1 July 2025 (554,412 intervals); test waits on or after it (428,777
  intervals), the same test start as the other models.
* **Metrics.**
  * Multinomial log loss per test interval: a proper score that uses
    censored waits correctly and needs no censoring weights.
  * At landmarks of 0, 12, 24 and 48 hours waited: the Brier score of
    P(berth within 24 h), on waits whose outcome 24 hours later is known. A
    berth exactly 24 hours on does not count: it falls in the interval after
    the four that the forecast sums.
  * The reliability of that probability in ten bins.
* **Gate.** The model is served only if its log-loss improvement over the life
  table has a 95% interval above zero. The bootstrap resamples the days on
  which waits began in circular blocks of 28 consecutive days, because ships
  whose waits began within 14 days of each other can be in the same queue.
* **Ablation.** The same model without the two queue-position features.

## Where

| | |
|---|---|
| Code | [`src/dockwise/models/remaining_wait.py`](../../src/dockwise/models/remaining_wait.py) |
| Tests | [`tests/test_remaining_wait.py`](../../tests/test_remaining_wait.py): interval construction, the 14-day cap, waits and their berths charged to the attributed port, a ship counting itself on every interval, idle ships leaving the queue, the queue-position sweep against a brute-force count (`test_the_open_wait_sweep_matches_a_brute_force_count` and `test_queue_position_matches_a_brute_force_count`), life-table shrinkage, cumulative incidence, no chance beyond 14 days, the 28-day blocks, the snapshot join |
| Command | `dockwise models run remaining`; the port comparison: `uv run python docs/experiments/scripts/exp08_attribution.py` ([script](scripts/exp08_attribution.py), about 80 seconds) |
| Reads | `data/processed/labels/episodes.parquet` (through `wait_time.build_calls`), the port-day panel |
| Writes | `data/processed/models/remaining_wait/`: `backtest.parquet`, `latest.parquet` (one row per wait still open at the end of the data, meaning seen within its last 12 hours; idle ships, ships waiting again after a berth and ships at ports the model does not cover are left out), `report.md`, `card.json` |
| Served | `/api/v3/ports/{port}/vessels` adds `waited_hours`, `p_berth_24h`, `hours_to_even` and `no_estimate_reason` per waiting ship; `/api/v3/ports/{port}/wait-time` adds a `waiting_now` summary, which counts the ships without an estimate; the offline advisor's answer to wait questions cites it; the frontend's vessel panel shows "Waited so far" and "Chance of a berth within 24 h", or "waited too long to judge" |

## Results

100,390 waits: 80,412 berthed, 19,722 left without a berth, 256 still open at
the end of the data (the ship was seen waiting within its last 12 hours).

### Which port a wait is charged to

Of the 114,827 waiting spells in the episode table that ended in a berth,
30.4% berthed at a port other than the one their anchorage was attributed
to. Twelve pairs of ports account for 63% of those moves, and most are a
gateway anchorage and the port up the channel or river: Port Aransas to
Corpus Christi (9% of all moves), New Orleans to South Louisiana (9%), Sabine
Pass to Beaumont (9%), Galveston to Houston (8%), Port of Virginia to Norfolk
(6%). Houston to Galveston (6%) goes the other way.

The supplement trains the model and the life table both ways and scores all
four on the same test waits, described as they would be at prediction time
(attributed ports):

| Trained on | Interval log loss (lower is better) |
|---|---|
| berth ports: the model (the ports first used) | 0.373 |
| berth ports: life table | 0.371 |
| **attributed ports: the model (served)** | **0.346** |
| attributed ports: life table | 0.357 |

* The served model against the attributed life table: 2.9% to 3.3% better
  (95% CI).
* The model trained on berth ports against the attributed life table: 3.9% to
  4.9% **worse**.
* The model trained on attributed ports against the one trained on berth
  ports: its log loss is 6.9% to 7.5% lower, as a share of the berth-port
  model's.

Training on berth ports used something unknown at prediction time, the port
the ship would berth at. That port is chosen by the outcome itself: a wait
that ends at a neighbouring port leaves its attributed port in training,
while a wait that ends with the ship leaving stays. The queue-position counts
moved with it. Trained this way, the model is worse at serving time than a
plain life table. The gate could not catch this when it happened, because
training and test data were built the same wrong way.

### The served model

**Interval log loss on the test waits.**

| Model | Log loss | Improvement over the life table, 95% CI |
|---|---|---|
| Life table (port × class × hours waited) | 0.3573 | |
| Model without queue position | 0.3465 | |
| **Model** | **0.3464** | **2.9% to 3.3%** |

Queue position improves on the model without it by less than 0.1% (95% CI
0.002% to 0.09%), which is too little to matter. The gate passed, so the model
is served.

**P(berth within 24 h) at landmarks.** The "constant" column is the Brier
score of always predicting the observed test rate. That rate is not known in
advance, so this is a generous comparator.

| Hours waited | Waits | Berthed within 24 h | Brier, model | Brier, life table | Brier, constant |
|---|---|---|---|---|---|
| 0 | 44,530 | 32.3% | 0.195 | 0.204 | 0.219 |
| 12 | 35,534 | 36.8% | 0.209 | 0.220 | 0.232 |
| 24 | 25,779 | 33.3% | 0.202 | 0.212 | 0.222 |
| 48 | 15,609 | 28.4% | 0.189 | 0.197 | 0.203 |

**Reliability of P(berth within 24 h).** A wait counts once at each landmark
it reaches.

| Predicted | Waits | Mean predicted | Observed |
|---|---|---|---|
| 0.0-0.1 | 5,542 | 0.070 | 0.065 |
| 0.1-0.2 | 18,662 | 0.155 | 0.163 |
| 0.2-0.3 | 34,059 | 0.253 | 0.263 |
| 0.3-0.4 | 30,330 | 0.347 | 0.355 |
| 0.4-0.5 | 19,281 | 0.444 | 0.462 |
| 0.5-0.6 | 7,422 | 0.543 | 0.568 |
| 0.6-0.7 | 3,741 | 0.646 | 0.648 |
| 0.7-0.8 | 1,631 | 0.739 | 0.702 |
| 0.8-0.9 | 486 | 0.848 | 0.809 |
| 0.9-1.0 | 298 | 0.933 | 0.950 |

**Ships waiting on the last day.** Of the 256 waits still open at the end of the
data, 231 get a chance of a berth within 24 h. Two of those lack only the 48 h
figure. 21 have lasted more than 14 days and get none. Four have lasted more
than 30 days: those ships are idle and not listed.

The ship list covers the last hour only, 23:00 UTC on 30 September 2026. It
holds 268 waiting ships:

* 217 ships from these waits. Of the 252 waits that are not idle, 34 belong to
  ships that were no longer waiting in that hour. One ship has two open waits,
  because it had just moved to another anchorage, and is listed with the newer.
* 51 ships the model does not cover: 49 waiting again after a berth on the same
  visit, and two at ports it was not trained on. They are listed with the length
  of their wait and the reason.

In that hour 196 of the 268 have a 24 h chance.

### Development build, for comparison

These numbers are from the first build and were not rerun. 17,722 waits, seven
weeks of test in spring 2024, trained on berth ports and scored on berth ports:
model 0.3499 against 0.3635 for the life table (3.0% to 4.4%). The features had
the leak described below, so the 1.6% to 2.3% credited to queue position then
is not evidence for it. The first development run also trained on intervals that
fell after the test start. Fixing that cost 0.0015 of log loss and left the
conclusion unchanged.

## What it means

* **The survival model is served, with a modest margin.** It beats port
  history at every landmark: 3% in log loss and 4-5% in Brier score. Whether a
  ship berths in the next day is still hard to predict from AIS alone. The
  model is 7-11% better than a constant that already knows the test-period rate.
* **Queue position does not help.** The first version of this write-up said it
  was real information, worth a third of the gain over the life table. That was
  wrong: the leak made it look so. Knowing how many ships of the same class are
  waiting, and how many arrived first, now accounts for 0.0001 of the 0.0109
  gain in log loss. Both models still see the port's queue the day before, so
  the finding is that the exact place in line adds nothing to that, not that
  queues do not matter. It gives no reason to expect a better forecast from a
  live count of the line.
* **Describe training data as the server will see it.** The two largest changes
  in this experiment came from how the data was described, not from the model:
  the port a wait is charged to (6.9-7.5% in log loss, more than twice the
  model's whole margin over the life table) and whether a ship counts itself.
  Neither showed in the gate, because the test data had the same fault. The
  wait-time model had a smaller version of the port problem, in one feature,
  and it was fixed the same way ([EXP-04](EXP-04-wait-time.md)).
* **Elapsed time is not a countdown.** The chance of a berth in the next day
  is 32% on arrival, 37% after 12 hours and still 28% after 48 hours. It
  rises, then falls slowly. "Typical wait minus time waited" would give the
  long waiters a confident and wrong answer.
* **The probabilities are close, but not exact.** Between 0.1 and 0.6, where
  90% of them fall, they run 0.8 to 2.4 points low: for example, 0.54 predicted
  against 0.57 observed. Between 0.6 and 0.7 they are right. Between 0.7 and
  0.9 they run about 4 points **high**, on 2% of the forecasts. A recalibration
  step (isotonic regression on a recent window, refitted with the model) is
  the next step, before the API presents any probability as "likely" or
  "unlikely".

## What the December 2026 review changed

| | Before | Now |
|---|---|---|
| Waits | 114,722 | 100,390 |
| Linked waits that berth at another port | 24.1% | 30.4% |
| Log loss, model and life table | 0.3539, 0.3729 | 0.3464, 0.3573 |
| Gain over the life table | 5.0% to 5.2% | 2.9% to 3.3% |
| Gain from queue position | 1.7% to 1.8% | 0.0% to 0.1% |
| Gain from training on attributed ports | 8.7% to 9.1% | 6.9% to 7.5% |
| Open waits given a 24 h chance | 268 of 268 | 231 of 256 |

The model still passes its gate. Its margin is smaller, and the claim about
queue position is withdrawn.

* **The leak.** An ending is recorded in the 6-hour interval that contains it.
  So a wait of exactly 12 hours ends at the very start of its third interval.
  The old count took the ships waiting at that moment, and by then this ship
  was no longer one of them. In every other interval it did count itself. A
  count one ship short therefore meant that the wait ends now, whether at a
  berth or by leaving. This touched the 15% of endings that fell on an exact
  multiple of 6 hours. In a quarter of those the features gave the answer away
  outright: an empty queue, or every ship in it ahead of this one, which cannot
  happen while a ship counts itself. A ship being served is always still
  waiting, so the server never saw the clue and the gain was not real. On the
  old labels, counting the ship itself and changing nothing else cuts the gain
  over the life table to 3.4-3.7%, and the gain from queue position to
  0.1-0.2%.
* **Labels.** Ships off neighbouring countries and craft under 100 m are left
  out, and ships at berth are charged to the nearest port
  ([EXP-01](EXP-01-label-validation.md)). This is why there are fewer waits. It
  takes the gain the rest of the way, to 2.9-3.3%.
* **Limits on what is served.** The first version gave every waiting ship a
  chance, including 29 past 14 days, one of them after 19,518 hours. The 14-day
  and 30-day limits are new.
* **Intervals.** Blocks of 28 days replace single days. Here this widens the
  intervals only slightly and changes no decision.
* **"Within 24 h".** A berth exactly 24 hours on used to count as a hit. On the
  old labels that was 2.9% of the hits.

## Caveats

* **One test period.** Training on January 2024 to June 2025 and testing on
  July 2025 to September 2026 is one fold. The bootstrap resamples the days
  waits began, in 28-day blocks within it.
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
* **Rules changed after test results had been seen.** The interval length,
  bands, shrinkage and model settings were set on the development build and
  have not changed. The port rule, the queue count, the limits on what is
  served and the label rules were all revised after the first test scores. The
  reasons were faults, not scores: the berth port is unknown while a ship
  waits, the old count gave away the outcome, and the review found errors of
  geography and craft size in the labels. The review's changes made the model's
  margin smaller.
* **Feed gaps.** On days when the NOAA file is incomplete, the day-before queue
  and berth features are means over the hours it covered
  ([EXP-01](EXP-01-label-validation.md)). The waits themselves come from the
  episodes.
