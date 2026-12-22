# EXP-04: How long will a ship arriving tomorrow wait?

Status: done on the full build (1 January 2024 to 30 September 2026; test
calls from 1 July 2025), and rerun after the December 2026 review. Two side
comparisons, which training calls to use and where to count arrivals, are
from earlier builds and are labelled as such.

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
  no wait. A wait counts for at most 30 days, because after that the labels
  call the ship idle, not queueing. Such a call is capped, not dropped:
  dropping it would select on the future, since on the day a ship arrives
  nobody knows it will lie idle.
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
  effect of the change is measured below. A ship that starts to wait where no
  port can be named has no `arrival_port`: its call is counted as an arrival
  nowhere and is left out of training and testing (604 calls).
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
  * Test calls arrived from the test start, 1 July 2025, the same date as for
    the queue forecast and the remaining-wait model.
  * Training calls are *resolved* ones: they arrived more than 14 days before
    the test start and had berthed by it.
  * The last 14 days of data are not scored, for the same reason.
  * The served model is refitted by the same rule on the last day of data, and
    estimates the wait of a ship arriving the day after it.
* **Metrics.**
  * Brier score and log loss of p_wait, and AUC.
  * Pinball loss of the unconditional p50 and p90.
  * The share of waits below the predicted p90, which should be about 90%.
  * MAE of the mean.
* **Gate.** Brier, p50 pinball and p90 pinball must all improve on history,
  each with a 95% interval above zero. The bootstrap resamples arrival days in
  circular blocks of 28 consecutive days, because ships that arrive within days
  of each other wait in the same queue.

## Where

| | |
|---|---|
| Code | [`src/dockwise/models/wait_time.py`](../../src/dockwise/models/wait_time.py): calls, features, the hurdle model, the baselines and `resolved` |
| Tests | [`tests/test_models.py`](../../tests/test_models.py): calls merge dock shifts and measure the wait before the first berth; arrivals are counted at the port known on arrival, and a call without one is left out; a wait over 30 days is capped, not left out; the bootstrap uses 28-day blocks; the unconditional quantiles of the hurdle mixture |
| Command | `dockwise models run wait`; supplement: `uv run python docs/experiments/scripts/exp04_calls.py` ([script](scripts/exp04_calls.py)) |
| Reads | `data/processed/labels/episodes.parquet`, the port-day panel |
| Writes | `data/processed/models/wait_time/`: `backtest.parquet` (every test call with both predictions), `grid_latest.parquet` (estimates for 120, 200, 280 and 360 m ships per port and class with at least 30 past calls), `report.md`, `card.json` |
| Served | `/api/v3/ports/{port}/wait-time?length_m=…` picks the nearest length in the grid and names the arrival day, the day after the data date. The advisor's wait tool quotes it, with the ships already waiting from the remaining-wait model |

## Results

### What a call is

The supplement script counts calls from 1 January 2024 to 30 September 2026
at the 73 modelled ports, for different merge gaps:

| Merge gap | Calls | Berthed, whole wait known | Waited at least 2 h | Median wait of those that waited (h) |
|---|---|---|---|---|
| 0 h | 301,193 | 191,680 | 4.9% | 23 |
| 6 h | 224,987 | 178,305 | 32.8% | 31 |
| 12 h | 203,971 | 176,396 | 41.8% | 30 |
| **24 h (used)** | **196,910** | **174,196** | **43.9%** | **29** |
| 48 h | 194,133 | 172,321 | 44.4% | 29 |

With no merging, a wait and the berth that ends it almost always become two
calls, and the chance of waiting would be reported as 4.9%. The share that
waited levels off between 24 and 48 hours (43.9% against 44.4%), and the
median wait stays between 29 and 31 hours from 6 hours on. 24 hours sits on
that plateau.

How the 196,910 calls ended:

| Outcome | Calls | Share |
|---|---|---|
| berthed, no wait (under 2 h) | 97,665 | 49.6% |
| berthed after waiting at least 2 h | 76,531 | 38.9% |
| never berthed: left | 21,724 | 11.0% |
| never berthed: still there when the data ends | 269 | 0.1% |
| began before the data (wait unknown) | 721 | 0.4% |

The calls that left without a berth stayed a median of 23 hours (90th
percentile 140).

The script counts every call. The model leaves out two groups of the 174,196
in the used row: 603 with no port known on arrival, and 82 that arrived on the
first day, which has no previous day's queue. That leaves 173,511. The 30-day
cap shortens 201 waits: 102 of them are among those 173,511, and most of the
rest belong to calls that never berthed.

### Which calls to train on (development build)

This comparison predates the review and was not rerun. The same model and
baselines were trained three ways and tested on the same 6,875 calls of the
development build (test from 15 April 2024), with the labels of that time:

| Training calls | Calls | Brier, model vs history | p90 pinball, model vs history | Waits below predicted p90 |
|---|---|---|---|---|
| 1. every call that arrived before the test start (the first version) | 21,010 | 0.163 vs 0.176 | 8.8 vs 10.2 | 90% |
| 2. only those that had berthed by the test start | 20,801 | 0.169 vs 0.176 | 9.9 vs 10.2 | 86% |
| **3. resolved: arrived more than 14 days before, and berthed by, the test start** | **18,205** | **0.165 vs 0.178** | **9.1 vs 10.4** | **90%** |

* **Rule 1 looks ahead.** A call that arrived just before the test start and
  berthed during the test period was trained on with its full wait, which
  production could not have known.
* **Rule 2 is biased.** It drops only 209 calls, about 1%, but they are the
  long waits at the end of training, the most recent and most relevant
  data. That was enough to pull the p90 down until only 86% of waits fell
  under it.
* **Rule 3 is used.** It fixes both problems at the cost of the last two
  weeks before the cutoff. The served model's refit follows the same rule
  (`resolved`). The two problems follow from how the rules are defined, not
  from the labels, so the full build does not need to show them again.

### Scores (full build, rule 3)

Training: 90,907 resolved calls that arrived from 2 January 2024 to 16 June
2025. Test: 77,890 calls that arrived from 1 July 2025 to 16 September 2026, of
which 43% waited. The last 14 days are not scored.

| Metric | Model | History | Recent 90 days | Little's law |
|---|---|---|---|---|
| Brier score of p_wait | **0.171** | 0.186 | 0.197 | |
| Log loss of p_wait | **0.512** | 0.550 | 0.578 | |
| AUC | **0.822** | 0.787 | 0.756 | |
| Pinball loss, p50 (hours) | **10.42** | 10.77 | | |
| Pinball loss, p90 (hours) | **9.35** | 10.77 | | |
| Waits below the predicted p90 | 91.5% | 91.6% | | |
| MAE of the mean wait (hours) | **25.9** | 28.4 | | 31.5 |

The improvements over history, with 95% intervals:

* Brier score: 8.1% (7.7% to 8.5%);
* p50 pinball: 3.2% (2.8% to 3.6%);
* p90 pinball: 13.2% (12.5% to 13.8%).

The gate passed, so the model is served. The test covers fourteen months and
every season.

The served model is refitted on 171,212 calls that arrived up to 16 September
2026. It gives an estimate at all 73 modelled ports: for cargo ships at 69,
for tankers at 61, and for both at 57. The others had fewer than 30 past calls
of the class. Three ports are monitored but not modelled (Ashtabula, Burns
Harbor and Calcasieu Pass LNG), so they have no estimate.

**Calibration.** In each tenth of predicted probability, the observed share is
within 4 points of the predicted mean, and always below it. The model says
"wait" slightly too often. The gap is largest between 0.4 and 0.5 (0.452
predicted, 0.416 observed) and under 1 point above 0.7 (0.916 against 0.908 in
the top tenth).

**When the queue is long.** The model beats history in both states. When the
port's average queue over the previous week is more than one ship above its
median of the past year (19,172 calls, 49% waited), Brier is 0.181 against 0.195
(7% lower) and p90 loss 11.9 against 13.5 hours (12% lower). Otherwise (58,718
calls, 41% waited), Brier is 0.167 against 0.182 (8% lower) and p90 loss 8.5
against 9.9 (14% lower). The two states hardly differ. The p90 improvement is 2.3
points smaller when the queue is long, barely outside noise (95% interval 0.1 to
4.4). The Brier improvement is 1.2 points smaller, which is within it (−0.1 to
2.3).

### Counting arrivals at the port known on arrival

Recent arrivals per day (`calls_per_day7`) were once counted at the port where
each call berthed, which is unknown for a ship still waiting. This table
compares that with counting them at the port each call was attributed to on
arrival, in training and serving alike. It is from an earlier build, before
the feed-gap fix of [EXP-01](EXP-01-label-validation.md) and before the review,
and the models were not refitted for it since:

| | Brier | AUC | p50 pinball | p90 pinball | MAE of mean (h) | Little's law MAE (h) |
|---|---|---|---|---|---|---|
| arrivals at the berth port (before) | 0.1627 | 0.8277 | 9.137 | 8.501 | 23.43 | 31.8 |
| **arrivals at the port known on arrival (served)** | **0.1629** | **0.8273** | **9.140** | **8.501** | **23.34** | **29.7** |

The model gave up almost nothing (0.1% of Brier score), and the Little's-law
baseline improved by 2 hours, because its two inputs, ships waiting and
arrivals, were then charged to ports by the same rule. Little's law needs no
fitting, so it was checked again on the current build: its error is 34.2 hours
with arrivals at the berth port and 31.5 with arrivals at the port known on
arrival.

## What it means

* **The model is served.** It adds most where the decision is made: the
  bad-case wait (p90 loss 13% lower than history) and the chance of waiting at
  all (Brier 8% lower). The median wait improves least (3%). For 55% of the
  test calls the model's median is "no wait", and history says the same about
  as often (54%).
* **Little's law is not a substitute.** Its mean wait is off by 32 hours on
  average, against 26 for the model and 28 for plain port history. The 7-day
  window of past arrivals is not the reason. With the arrivals of the following
  week in its place, the error on the same test calls is still 31 hours.
* **Three design decisions were measured, not assumed.** The 24-hour call gap
  sits on a plateau, on the current labels too. The training rule (resolved
  calls) is the only one of the three that neither looks ahead nor biases the
  tail. Features use only ports known on the day, which cost almost no accuracy
  when it was measured. The last two were measured on earlier builds. The same
  censoring logic is why the remaining-wait model uses a hazard formulation,
  which needs no such gap.

## What the December 2026 review changed

| | Before | After |
|---|---|---|
| Modelled ports | 77 | 73 |
| Test calls | 94,510 | 77,890 |
| Share that waited | 38% | 43% |
| Brier score, model against history | 0.163 against 0.182 | 0.171 against 0.186 |
| ... improvement | 10.3% (9.9% to 10.7%) | 8.1% (7.7% to 8.5%) |
| p50 pinball improvement | 3.6% (3.4% to 3.8%) | 3.2% (2.8% to 3.6%) |
| p90 pinball improvement | 14.4% (13.8% to 15.0%) | 13.2% (12.5% to 13.8%) |

**The two Brier scores are not comparable, because the test calls are not the
same.** A higher score does not mean a worse model. On the 73,053 test calls
that are in both builds, the improvement over history is 8.1% before and 8.1%
after (Brier 0.171 against 0.186, then 0.170 against 0.185).

* **Craft under 100 m are left out.** They were 14,592 of the old test calls,
  and only 14% of them waited. The history baseline does not use a ship's
  length, and the model beat it by 25% on these calls. On the other old test
  calls the improvement was 8.3%, so this is most of the fall from 10.3% to
  8.1%.
* **Ships are charged to other ports.** A berthed ship now goes to the nearest
  port, foreign ports compete, and the modelled ports are chosen on 2024 alone.
  Apart from the small craft, about 6,900 test calls left and 4,800 joined.
* **No port known on arrival.** The 604 such calls used to be counted at the
  port where they later berthed, which nobody knows on the day.
* **Waits are capped at 30 days.** This touches 34 of the test calls.
* **Intervals resample 28-day blocks, not single days.** On the current build
  this widens only the p50 interval (2.9% to 3.5% with single days).

## Caveats

* **The rules were revised after the first test results were known.** The
  changes came from the review's findings on geography, craft size and leaks,
  not from the test scores. But the test period is no longer untouched.
* **One period.** About eighteen months of training and fourteen months of
  test. The test covers a single run of 2025-26 conditions, with no repeated
  folds. The bootstrap resamples 28-day blocks within it, about 16 per
  resample, so it cannot show how another year would differ.
* **The 14-day gap is a choice.** 1.4% of waits last longer than 14 days, and
  those can still be cut off. The gap equals the unscored tail
  (`UNSCORED_TAIL_DAYS`), so training and scoring follow one rule.
* **"Will berth" is assumed.** The estimate is for a ship that is going to
  berth. A ship that leaves without berthing, for example after lightering
  offshore or to berth elsewhere, is outside it. Such calls are 11%.
* **Visibility.** Waits beyond shore-receiver range are not seen, so at a port
  whose queue sits far offshore the wait is understated (see
  [EXP-01](EXP-01-label-validation.md) on LA–Long Beach in 2021).
* **The first version's numbers were superseded, not tuned.** Rule 1 was
  replaced because it looks ahead, not because of its score. On the
  development build its score was in fact the best of the three.
