# EXP-04: How long will a ship arriving tomorrow wait?

Status: done on the development build (January to May 2024). It is rerun on
the full build with the same command, and the numbers below will then be
replaced.

## What

For a ship of a given class and length arriving at a port tomorrow, estimate:

* the chance that it waits at least 2 hours for a berth;
* the median and 90th percentile of its wait, with zeros included.

Is a model better at this than the port's own history?

## Why

This is the planner's question, and the one the advisor gets most often:
*should I expect to wait at Houston next week?* Two design decisions sit
under the answer. Both are measured here.

* **What counts as one arrival.** On a river port a ship often moves from
  one dock to another, or anchors between two berths. If every spell
  counts as a new arrival, most "arrivals" did not wait, and the chance of
  waiting looks small.
* **Censoring.** Waits that are still open when the data stops are the long
  ones. A training set that leaves them out says waits are short, and it does
  so most strongly for the most recent, most relevant days.

## How

### High level

The model is a hurdle model. A classifier gives the chance of waiting.
Quantile regressions give the length of the wait for ships that do wait.
The two combine into one distribution with a point mass at zero. This is
compared with each port's history, on later arrivals than the model was
trained on.

### Low level

* **Unit: a call.** A call is one visit of one ship to one port. Waiting and
  berth spells of the same ship at the same port less than 24 hours apart
  (`CALL_GAP_HOURS`) belong to one call. The call's wait is the total time
  spent waiting before its first berth, and a wait under 2 hours counts as
  no wait. Waiting spells are charged to the port where the ship then
  berthed (`port_final`), not to the nearest port.
* **Training examples.** Calls that berthed and whose start is known. Calls
  that never berthed (lightering, bunkering, waiting for orders, berthing
  elsewhere) are not training examples. This model answers for a ship that
  will berth; the remaining-wait model ([EXP-08](EXP-08-remaining-wait.md))
  treats leaving as a competing outcome instead.
* **Model.**
  1. A `HistGradientBoostingClassifier` for p_wait.
  2. `HistGradientBoostingRegressor` quantile regressions of log1p(hours)
     on the ships that waited, at levels 0.1, 0.25, 0.5, 0.75, 0.9 and 0.95.
  3. The unconditional quantile at level τ is 0 if τ ≤ 1 − p_wait. Otherwise
     it is the conditional quantile at level (τ − (1 − p_wait)) / p_wait,
     interpolated between the fitted levels.
  4. A Poisson-loss regression gives the mean, for comparison with Little's
     law.
* **Features**, all known on arrival (16):
  * the ship: class, length, large or not;
  * the port: port and region codes;
  * the queue and berth occupancy over the previous day and week, and the
    queue against its normal level;
  * calls arriving per day over the last week;
  * the share of recent berthed calls that waited, and their typical wait;
  * month, weekday and hour of arrival.
* **Baselines.**
  * `history`: per port and class, the training-period share that waited
    and the empirical wait quantiles.
  * `recent_90d`: the share that waited at the port over the previous 90
    days.
  * `littles_law`: mean wait = 24 × ships waiting ÷ calls per day, both
    over the previous 7 days.
* **Split.**
  * Test calls arrived from the test start: 2024-04-15 on the development
    build, the same date as the other models.
  * Training calls are *resolved* ones: they arrived at least 14 days before
    the test start and had berthed by it.
  * The last 14 days of data are not scored, for the same reason.
  * The served model is refitted by the same rule on the last day of data.
* **Metrics.**
  * Brier score and log loss of p_wait, and AUC.
  * Pinball loss of the unconditional p50 and p90.
  * The share of waits below the predicted p90, which should be about 90%.
  * MAE of the mean.
* **Gate.** Brier, p50 pinball and p90 pinball must all improve on history,
  each with a 95% interval above zero. The bootstrap resamples arrival days.

## Where

| | |
|---|---|
| Code | [`src/dockwise/models/wait_time.py`](../../src/dockwise/models/wait_time.py): calls, features, the hurdle model, the baselines and `resolved` |
| Tests | [`tests/test_models.py`](../../tests/test_models.py): calls merge dock shifts and measure the wait before the first berth; the unconditional quantiles of the hurdle mixture |
| Command | `dockwise models run wait`; supplement: `uv run python docs/experiments/scripts/exp04_calls.py` ([script](scripts/exp04_calls.py)) |
| Reads | `data/processed/labels/episodes.parquet`, the port-day panel |
| Writes | `data/processed/models/wait_time/`: `backtest.parquet` (every test call with both predictions), `grid_latest.parquet` (estimates for 120, 200, 280 and 360 m ships per port and class with at least 30 past calls), `report.md`, `card.json` |
| Served | `/api/v3/ports/{port}/wait-time?length_m=…` picks the nearest length in the grid. The advisor's wait tool quotes it, with the ships already waiting from the remaining-wait model |

## Results (development build)

### What a call is

The supplement script counts calls on 2024-01-01 to 2024-05-31 at the 75
modelled ports, for different merge gaps:

| Merge gap | Calls | Berthed, whole wait known | Waited at least 2 h | Median wait of those that waited (h) |
|---|---|---|---|---|
| 0 h | 58,627 | 37,384 | 4.5% | 23 |
| 6 h | 43,493 | 33,107 | 28.0% | 31 |
| 12 h | 39,104 | 32,283 | 36.3% | 29 |
| **24 h (used)** | **36,266** | **30,730** | **39.3%** | **29** |
| 48 h | 34,707 | 29,478 | 40.7% | 29 |

With no merging, a wait and the berth that ends it become two calls, and the
chance of waiting would be reported as 4.5%. The share that waited levels
off between 24 and 48 hours (39.3% against 40.7%), and the median wait is
stable from 12 hours on. 24 hours sits on that plateau.

How the 36,266 calls ended:

| Outcome | Calls | Share |
|---|---|---|
| berthed, no wait (under 2 h) | 18,652 | 51.4% |
| berthed after waiting at least 2 h | 12,078 | 33.3% |
| never berthed: left | 4,295 | 11.8% |
| never berthed: still there when the data ends | 305 | 0.8% |
| began before the data (wait unknown) | 936 | 2.6% |

The calls that left without a berth stayed a median of 20 hours (90th
percentile 121).

### Which calls to train on

The same model and baselines were trained three ways and tested on the
same 6,875 calls:

| Training calls | Calls | Brier, model vs history | p90 pinball, model vs history | Waits below predicted p90 |
|---|---|---|---|---|
| 1. every call that arrived before the test start (the first version) | 21,010 | 0.163 vs 0.176 | 8.8 vs 10.2 | 90% |
| 2. only those that had berthed by the test start | 20,801 | 0.169 vs 0.176 | 9.9 vs 10.2 | 86% |
| **3. resolved: arrived at least 14 days before, and berthed by, the test start** | **18,205** | **0.165 vs 0.178** | **9.1 vs 10.4** | **90%** |

* **Rule 1 looks ahead.** A call that arrived just before the test start and
  berthed during the test period was trained on with its full wait, which
  production could not have known.
* **Rule 2 is biased.** It drops only 209 calls, about 1%, but they are the
  long waits at the end of training, the most recent and most relevant
  data. That was enough to pull the p90 down until only 86% of waits fell
  under it.
* **Rule 3 is used.** It fixes both problems at the cost of the last two
  weeks before the cutoff. The served model's refit follows the same rule
  (`resolved`).

### Scores with rule 3

| Metric | Model | History | Recent 90 days | Little's law |
|---|---|---|---|---|
| Brier score of p_wait | **0.165** | 0.178 | 0.190 | |
| Log loss of p_wait | **0.504** | 0.531 | 0.560 | |
| AUC | **0.822** | 0.794 | 0.762 | |
| Pinball loss, p50 (hours) | **9.47** | 9.67 | | |
| Pinball loss, p90 (hours) | **9.11** | 10.38 | | |
| Waits below the predicted p90 | 89.8% | 90.9% | | |
| MAE of the mean wait (hours) | **23.0** | 26.4 | | 33.1 |

The improvements over history, with 95% intervals:

* Brier score: 5.6% to 8.3%;
* p50 pinball: 1.2% to 3.1%;
* p90 pinball: 10.6% to 13.9%.

The gate passed, so the model is served.

p_wait is close to calibrated. In each tenth of predicted probability, the
observed share is within 4 points of the predicted mean, and within 2 points
from 0.2 to 0.7 (`report.md`). The top tenth is slightly overconfident: 0.93
predicted against 0.90 observed.

The model's advantage holds whether the queue at arrival is above its normal
level (1,587 calls, 46% waited: Brier 0.162 against 0.176) or not (5,288
calls, 37% waited: 0.166 against 0.178).

## What it means

* **The model is served.** It adds most where the decision is made: the
  bad-case wait (p90 loss 11–14% lower than history) and the chance of
  waiting at all (Brier 6–8% lower). The median wait improves only slightly
  (1–3%). For most ships the median is "no wait", and history already gets
  that right.
* **Little's law is not a substitute.** Its mean wait is off by 33 hours on
  average, against 23 for the model. It needs the arrivals that will join the
  queue, and a 7-day window of past arrivals is a poor stand-in for them.
* **Two design decisions are now measured, not assumed.** The 24-hour call
  gap sits on a plateau, and the training rule (resolved calls) is the only
  one of the three that neither looks ahead nor biases the tail. The same
  censoring logic is why the remaining-wait model uses a hazard
  formulation, which needs no such gap.

## Caveats

* **Development build only.** Three and a half months of training, a month of
  test, spring 2024.
* **The 14-day gap is a choice.** About 1% of waits last longer than 14 days,
  and those can still be cut off. The gap equals the unscored tail
  (`UNSCORED_TAIL_DAYS`), so training and scoring follow one rule.
* **"Will berth" is assumed.** The estimate is for a ship that is going to
  berth. A ship that ends up lightering offshore is outside it. Those are
  12% of calls on the development build.
* **Visibility.** Waits beyond shore-receiver range are not seen, so at a port
  whose queue sits far offshore the wait is understated (see
  [EXP-01](EXP-01-label-validation.md) on LA–Long Beach in 2021).
* **The first version's numbers were superseded, not tuned.** Rule 1 was
  replaced because it looks ahead, not because of its score. Its score was
  in fact the best of the three.
