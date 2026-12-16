# EXP-04: How long will a ship arriving tomorrow wait?

Status: done on the full build (1 January 2024 to 30 September 2026; test
calls from 1 July 2025). One comparison, which training calls to use, was
run on the development build only and is labelled as such.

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
  no wait.
* **Which port a call belongs to.** The person asking names the port the ship
  is going to, so the answer is the wait before berthing *there*: a waiting
  spell is charged to the port where the ship then berthed (`port_final`),
  not to the nearest port. The features must instead be what was known on the
  day, before anyone knew where a waiting ship would berth. The queue and
  berth counts come from the hourly states, which charge every ship to its
  attributed port. Recent arrivals are counted at the port each call was
  attributed to when it arrived (`arrival_port`). Until EXP-08 found the same
  issue in the remaining-wait model, arrivals were counted at the berth port,
  so training used information that is not available at serving time. The
  effect of the change is measured below.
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
  * Test calls arrived from the test start, 1 July 2025, the same date as the
    other models.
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
| Tests | [`tests/test_models.py`](../../tests/test_models.py): calls merge dock shifts and measure the wait before the first berth; arrivals are counted at the port known on arrival; the unconditional quantiles of the hurdle mixture |
| Command | `dockwise models run wait`; supplement: `uv run python docs/experiments/scripts/exp04_calls.py` ([script](scripts/exp04_calls.py)) |
| Reads | `data/processed/labels/episodes.parquet`, the port-day panel |
| Writes | `data/processed/models/wait_time/`: `backtest.parquet` (every test call with both predictions), `grid_latest.parquet` (estimates for 120, 200, 280 and 360 m ships per port and class with at least 30 past calls), `report.md`, `card.json` |
| Served | `/api/v3/ports/{port}/wait-time?length_m=…` picks the nearest length in the grid. The advisor's wait tool quotes it, with the ships already waiting from the remaining-wait model |

## Results

### What a call is

The supplement script counts calls from 1 January 2024 to 30 September 2026
at the 77 modelled ports, for different merge gaps:

| Merge gap | Calls | Berthed, whole wait known | Waited at least 2 h | Median wait of those that waited (h) |
|---|---|---|---|---|
| 0 h | 389,612 | 256,076 | 4.6% | 20 |
| 6 h | 288,935 | 228,124 | 27.7% | 29 |
| 12 h | 259,312 | 222,230 | 35.5% | 28 |
| **24 h (used)** | **239,421** | **210,949** | **38.8%** | **28** |
| 48 h | 229,177 | 202,567 | 40.2% | 28 |

With no merging, a wait and the berth that ends it become two calls, and the
chance of waiting would be reported as 4.6%. The share that waited levels
off between 24 and 48 hours (38.8% against 40.2%), and the median wait is
stable from 12 hours on. 24 hours sits on that plateau, as it did on the
development build (39.3% against 40.7%).

How the 239,421 calls ended:

| Outcome | Calls | Share |
|---|---|---|
| berthed, no wait (under 2 h) | 129,053 | 53.9% |
| berthed after waiting at least 2 h | 81,896 | 34.2% |
| never berthed: left | 27,253 | 11.4% |
| never berthed: still there when the data ends | 281 | 0.1% |
| began before the data (wait unknown) | 938 | 0.4% |

The calls that left without a berth stayed a median of 20 hours (90th
percentile 125).

### Which calls to train on (development build)

The same model and baselines were trained three ways and tested on the same
6,875 calls of the development build (test from 15 April 2024):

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
  (`resolved`). The comparison was not rerun on the full build. The two
  problems follow from how the rules are defined, so the full build does not
  need to show them again.

### Scores (full build, rule 3)

Training: 110,566 resolved calls that arrived from 1 January 2024. Test:
94,510 calls that arrived from 1 July 2025 to 16 September 2026, of which 38%
waited. The last 14 days are not scored.

| Metric | Model | History | Recent 90 days | Little's law |
|---|---|---|---|---|
| Brier score of p_wait | **0.163** | 0.182 | 0.192 | |
| Log loss of p_wait | **0.494** | 0.542 | 0.565 | |
| AUC | **0.827** | 0.782 | 0.756 | |
| Pinball loss, p50 (hours) | **9.14** | 9.48 | | |
| Pinball loss, p90 (hours) | **8.49** | 9.92 | | |
| Waits below the predicted p90 | 91.5% | 91.2% | | |
| MAE of the mean wait (hours) | **23.4** | 25.7 | | 29.7 |

The improvements over history, with 95% intervals:

* Brier score: 9.9% to 10.7%;
* p50 pinball: 3.4% to 3.8%;
* p90 pinball: 13.8% to 15.0%.

The gate passed, so the model is served. The gains are larger than on the
development build (Brier 5.6-8.3%, p90 10.6-13.9%), and the test covers
fourteen months and every season, against one month in spring 2024.

**Calibration.** In each tenth of predicted probability, the observed share
is within 4 points of the predicted mean. Between 0.2 and 0.6 the model
predicts up to 3 points too high (0.248 against 0.217 in the 0.2-0.3 tenth);
in the top tenth it is slightly too low (0.913 against 0.927).

**When the queue is long.** The advantage holds whether the queue at arrival
is above its normal level (24,320 calls, 43% waited: Brier 0.170 against
0.188, p90 loss 10.5 against 12.1 hours) or not (70,190 calls, 37% waited:
0.160 against 0.179, 7.8 against 9.1).

### Counting arrivals at the port known on arrival

Recent arrivals per day (`calls_per_day7`) were counted at the port where each
call berthed, which is unknown for a ship still waiting. Counted at the port
each call was attributed to on arrival, in training and serving alike:

| | Brier | AUC | p50 pinball | p90 pinball | MAE of mean (h) | Little's law MAE (h) |
|---|---|---|---|---|---|---|
| arrivals at the berth port (before) | 0.1627 | 0.8277 | 9.137 | 8.501 | 23.43 | 31.8 |
| **arrivals at the port known on arrival (served)** | **0.1629** | **0.8273** | **9.140** | **8.501** | **23.34** | **29.7** |

The model gives up almost nothing (0.1% of Brier score), and the Little's-law
baseline improves by 2 hours. Its two inputs, ships waiting and arrivals, are
now charged to ports by the same rule. Both rows are from before the feed-gap
fix of [EXP-01](EXP-01-label-validation.md); the scores above are from the
corrected run, which moved each of them by less than 0.5%.

## What it means

* **The model is served.** It adds most where the decision is made: the
  bad-case wait (p90 loss 14-15% lower than history) and the chance of
  waiting at all (Brier about 10% lower). The median wait improves least
  (3-4%). For most ships the median is "no wait", and history already gets
  that right.
* **Little's law is not a substitute.** Its mean wait is off by 30 hours on
  average, against 23 for the model. It needs the arrivals that will join the
  queue, and a 7-day window of past arrivals is a poor stand-in for them.
* **Three design decisions are now measured, not assumed.** The 24-hour call
  gap sits on a plateau. The training rule (resolved calls) is the only one of
  the three that neither looks ahead nor biases the tail. Features now use
  only ports known on the day, at no cost to accuracy. The same censoring logic
  is why the remaining-wait model uses a hazard formulation, which needs no
  such gap.

## Caveats

* **One period.** Eighteen months of training and fourteen months of test.
  The test covers a single run of 2025-26 conditions, with no repeated folds;
  the bootstrap resamples arrival days within it.
* **The 14-day gap is a choice.** About 1% of waits last longer than 14 days,
  and those can still be cut off. The gap equals the unscored tail
  (`UNSCORED_TAIL_DAYS`), so training and scoring follow one rule.
* **"Will berth" is assumed.** The estimate is for a ship that is going to
  berth. A ship that ends up lightering offshore is outside it. Those are
  11% of calls.
* **Visibility.** Waits beyond shore-receiver range are not seen, so at a port
  whose queue sits far offshore the wait is understated (see
  [EXP-01](EXP-01-label-validation.md) on LA–Long Beach in 2021).
* **The first version's numbers were superseded, not tuned.** Rule 1 was
  replaced because it looks ahead, not because of its score. Its score was
  in fact the best of the three.
