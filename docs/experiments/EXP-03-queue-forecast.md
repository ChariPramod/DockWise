# EXP-03: Can the queue be forecast better than simple rules, 1 to 14 days ahead?

Status: done on the full build (1 January 2024 to 30 September 2026; forecast
origins from 1 July 2025, five refits). The labels and the scoring rules were
revised in December 2026, after the first results had been seen. The numbers
here are from the rerun, except where the text says otherwise
([what changed](#what-the-december-2026-review-changed)).

## What

For each modelled port, forecast the daily mean number of ships waiting
for a berth 1 to 14 days ahead, with an 80% interval. Does a gradient-boosted
model beat the simplest rules that could work, and where? And how fast does a
queue return to normal, and why?

## Why

The forecast is what the dashboard's forecast chart shows and what the advisor
quotes for "will it be busy next week?". v2's forecasts did not beat the best
simple rule ([EXP-02](EXP-02-v2-vs-baselines.md)), so v3 serves the model only
where it does. Elsewhere the API serves the rule, labelled as such. The
decay-rate analysis answers a design question: are queue swings random noise that
clears as ships turn over, or spells that last? If they are spells, a model needs
inputs about arrivals and service, not just the queue's own history.

## How

### High level

A rolling-origin backtest. Every day of the test period is a forecast
origin, and each forecast uses only data up to its origin. Five baselines and
one pooled gradient-boosted quantile model are scored on the same forecasts.
A gate then decides, separately for each horizon and for small and large
queues, which median and which interval to serve. Finally, the gate's choices
are scored on refit windows it did not see when it made them.

### Baselines

| Name | Forecast for day t + h |
|---|---|
| `persistence` | today's value |
| `seasonal_naive` | the most recent observed day with the same weekday |
| `mean7` | the mean of the last 7 days |
| `ar1` | m + φʰ (today − m), where m is the 28-day mean and φ is fitted per port to the training days' one-day-ahead pairs |
| `queue_balance` | the same form, with φ = exp(−1/R) **fitted to nothing in the queue**. R = E[W²] / 2E[W] is the mean remaining wait of a ship found in the queue, from the lengths W of the waits that left the queue on the training days |

Why `queue_balance` has that form:

* Suppose ships arrive at a steady rate and each waits independently of the
  others. Then the expected queue h days from now is the steady level, plus
  today's gap times the share of today's ships still waiting after h days.
  Newcomers replace leavers on average.
* That share depends on the **remaining** waits of the ships in the queue
  today, and their mean is not the mean wait. A ship picked from the queue at
  random is more likely to be a long waiter (the inspection paradox), so the
  mean remaining wait is E[W²] / 2E[W]. For memoryless waits it equals E[W];
  for uneven waits it is longer.
* The naive Little's-law rate, exp(−1/E[W]), ignores this. It is reported
  alongside as `phi_turnover`.
* A ship that has waited 30 days counts as idle and leaves the queue. Its wait
  therefore counts as 30 days here, as it does in the queue itself.

Each baseline gets an 80% interval from its own log-residual quantiles,
measured per horizon on the calibration window.

### Model

* **Target.** The change from today on a log scale, log1p(y[t+h]) −
  log1p(y[t]). Ports with 40 ships and with 2 ships then share one model of
  relative change.
* **Estimator.** `HistGradientBoostingRegressor` with quantile loss at 0.1,
  0.5 and 0.9. It is pooled across ports and horizons, with the horizon as a
  feature.
* **Intervals.** Conformalised quantile regression (CQR; Romano et al., 2019).
  On the calibration window, measure how far outside its own interval the truth
  fell, per horizon, and move both bounds out by the 80th percentile of that
  distance. The distance is negative when the truth fell inside, so the step
  can also narrow an interval. A bound that would cross the median stops at it,
  so p10 ≤ p50 ≤ p90 always holds.
* **Candidates.** These are feature sets, regularisation levels, an anchor
  and season features (`models/queue_forecast.py: CANDIDATES`). One is chosen
  by pinball loss on a validation window that ends before the test period and
  its calibration window.

### Protocol

* **Folds.** Rolling origins, refitted every 91 days, at 1 July, 30 September
  and 30 December 2025, and 31 March and 30 June 2026. For each refit:
  * training targets come before the calibration window;
  * the calibration window is the 91 days before the refit date;
  * the test origins run to the next refit, and the last window runs to the
    end of the data. A last window shorter than 28 days would be folded into
    the one before (`MIN_TEST_DAYS`).
* **Ports.** The 73 ports that averaged at least one ship present (waiting or at
  berth) in 2024. That year ends before every test period, so test traffic
  plays no part in the choice.
* **Size of the test.** Origins from 1 July 2025 to 29 September 2026: 73
  ports, up to 14 horizons, 459,389 scored forecasts.
* **Model selection.** On 31 December 2024 to 31 March 2025, before the first
  calibration window.
* **Confidence intervals.** A circular block bootstrap: resample blocks of 28
  consecutive origins, each origin with all its forecasts. Forecasts issued a
  few days apart share target days and the same queue spell, so their errors
  are correlated. Resampling origins one at a time ignores that. On this
  backtest the block intervals for the pooled skill are 1.8 to 2.5 times as
  wide.
* **Port size.** A port's normal queue is its trailing-year median at the
  origin. Forecasts are grouped by whether it is under 3 ships or 3 or more.
  The 3-ship split comes from an early development build (January to May 2024,
  on the old labels), where the model won below it and lost above it. It was
  set before the first full-build backtest ran.
* **The gate, per horizon and size group** (`queue_forecast.decide`):
  1. The best baseline is the one with the lowest MAE in that cell.
  2. **Median.** The model's median is served if its MAE skill against that
     baseline has a 95% interval above zero and it beats the baseline at
     10 or more ports (or every port, if the group has fewer than 10).
     Otherwise the baseline's median is served.
  3. **Interval.** When the model's median is served, so is its interval.
     When the baseline's median is served, the model's interval is stretched
     just enough to contain the baseline's median (the hybrid). It is served
     if its interval loss (pinball loss at 0.1 and 0.9) beats the baseline's
     own interval with a 95% interval above zero. Otherwise the baseline's
     interval is served.
* **Out-of-sample score of the gate** (`queue_forecast.served_score`). The gate
  is also decided on the first three refit windows alone: origins 1 July 2025
  to 29 March 2026, and only forecasts whose target day comes before the fourth
  refit on 31 March 2026. What it would then have served is scored on the last
  two windows (origins 31 March to 29 September 2026), against the single best
  baseline. This score says how much of the gate's advantage survives when the
  decision has to be made in advance.
* **What is served today** is decided on the whole backtest, so it can differ
  from the early gate's choice. The accuracy the API shows is that of today's
  method, measured on the last two windows only.

## Where

| | |
|---|---|
| Code | [`src/dockwise/models/queue_forecast.py`](../../src/dockwise/models/queue_forecast.py) (`decide`, `served_columns`, `served_score`), [`features.py`](../../src/dockwise/models/features.py); the wait totals come from [`labels/port_day.py: flow`](../../src/dockwise/labels/port_day.py) |
| Tests | [`tests/test_models.py`](../../tests/test_models.py): features use only the past; the backtest scores every horizon and the gate decides per horizon and size group; the served mix takes each part from the gate's decision; the early gate sees no forecast for a day it is scored on; conformal widening reaches nominal coverage and never inverts the quantiles; the queue-balance rate and its fallback to AR(1). [`tests/test_serving.py`](../../tests/test_serving.py): the forecast names the method of each run of horizons |
| Command | `dockwise models run queue`, then `uv run python docs/experiments/scripts/exp03_wait_lengths.py` for the wait-length supplement ([script](scripts/exp03_wait_lengths.py)) |
| Writes | `data/processed/models/queue_forecast/`: `backtest.parquet` (every scored forecast, with every baseline and interval), `forecast_latest.parquet`, `report.md`, `card.json` (with `gate`, `served_out_of_sample`, `serving_accuracy` and `decay_rates`) |
| Served | `forecasts.parquet` in the snapshot, read by `/api/v3/ports/{port}/forecast` and the advisor's forecast tool. Each horizon carries the method that produced it. The response names the method for each run of horizons, for example "baseline:ar1 with gbm_quantile_cqr_v1 interval (days 1-12); baseline:ar1 (days 13-14)" for Savannah. Its `accuracy` field gives, per horizon, the served method's MAE, AR(1)'s MAE and the interval coverage for the port's size group, on the last two refit windows. A port that is not modelled gets `available: false` and a reason |

## Results

### Model selection

On the validation window, every candidate is within 0.002 of pinball loss of
the best:

| Candidate | Features | Pinball loss | MAE of p50 |
|---|---|---|---|
| full | 28 | 0.3912 | 1.207 |
| no_identity | 26 | 0.3917 | 1.204 |
| no_identity_regularised | 26 | 0.3900 | 1.215 |
| lean_regularised | 13 | 0.3900 | 1.213 |
| lean_regularised_ar1_anchor | 13 | 0.3898 | 1.209 |
| **lean_regularised_season** | **15** | **0.3897** | **1.212** |
| persistence (reference) | 1 | | 1.374 |

`lean_regularised_season` is used: 13 features on the queue, the berths and the
calendar, plus two day-of-year terms. The choice is close to a coin toss. The
four regularised candidates are within 0.0003 of each other, so this is not
evidence that season helps.

### Pooled accuracy by horizon

MAE in ships. "Skill" is the model's MAE improvement over the best baseline at
that horizon, which is AR(1) at every horizon.

| h | Model | Persistence | Seasonal | Mean 7 | AR(1) | Queue balance | Skill vs best, 95% CI |
|---|---|---|---|---|---|---|---|
| 1 | 0.657 | 0.640 | 1.226 | 0.862 | **0.626** | 0.637 | −4.9% (−6.3 to −3.4) |
| 2 | 0.832 | 0.889 | 1.226 | 0.954 | **0.831** | 0.839 | −0.1% (−1.2 to 1.2) |
| 3 | **0.921** | 1.015 | 1.226 | 1.018 | 0.922 | 0.932 | +0.1% (−1.1 to 1.3) |
| 5 | 1.018 | 1.159 | 1.227 | 1.102 | **1.016** | 1.028 | −0.2% (−1.9 to 1.4) |
| 7 | 1.067 | 1.229 | 1.229 | 1.155 | **1.063** | 1.077 | −0.4% (−2.3 to 1.6) |
| 10 | 1.122 | 1.310 | 1.363 | 1.210 | **1.111** | 1.118 | −1.0% (−3.3 to 1.5) |
| 14 | 1.161 | 1.365 | 1.365 | 1.248 | **1.144** | 1.149 | −1.5% (−3.9 to 1.1) |

Pooled over all ports, the model loses to AR(1) at 1 day. From 2 days on, the
two cannot be told apart. The model's intervals are better: at 7 days its 80%
interval held the truth 81.3% of the time at a mean width of 3.35 ships,
against 79.9% at 3.90 for AR(1). It has the lower pinball loss at all 14
horizons (0.337 against 0.351 at 7 days). Before calibration its intervals
covered 81.0-84.9%, depending on the horizon; the CQR step brings that to
80.6-83.6%. The full table, with every horizon, RMSE, per-port wins and
interval statistics, is in the run's `report.md`.

### By port size

At 7 days:

| Group | Ports | Model | Persistence | Mean 7 | AR(1) | Queue balance |
|---|---|---|---|---|---|---|
| normal queue under 3 ships | 54 | **0.490** | 0.588 | 0.551 | 0.515 | 0.519 |
| normal queue of 3 or more | 22 | 2.589 | 2.919 | 2.749 | **2.509** | 2.547 |

The pooled tie hides two opposite results. (54 + 22 is more than 73 because a
port's group is set at each origin, so three ports moved between groups.)

### The gate's decisions

Decided on the whole backtest. Skill is against the best baseline in the cell:
persistence at 1 day for small queues, AR(1) in every other cell.

| | Normal queue under 3 ships (54 ports) | Normal queue of 3 or more (22 ports) |
|---|---|---|
| Median skill, 1 day | −0.8% (−1.9 to 0.5), better at 29 ports | −7.6% (−9.5 to −5.4), better at 3 |
| Median skill, 2 days | +3.9% (3.2 to 4.6), better at 40 | −2.3% (−4.0 to −0.6), better at 10 |
| Median skill, 7 days | +4.9% (3.4 to 6.5), better at 43 | −3.2% (−6.0 to −0.4), better at 10 |
| Median skill, 14 days | +4.4% (2.7 to 6.0), better at 40 | −4.6% (−8.1 to −1.0), better at 8 |
| Median served | **persistence**, day 1; **the model**, days 2-14 | **AR(1)**, days 1-14 |
| Hybrid interval against the baseline's, interval loss | 12.8% better at 1 day (11.7 to 13.8) | 8.5% better at 1 day (6.8 to 10.0), 7.2% at 7 (2.9 to 11.6), 5.7% at 12 (0.4 to 11.2), 5.1% at 14 (−0.2 to 10.5) |
| Interval served | **the model's**, on day 1 stretched to contain persistence's median | **the model's, stretched to contain AR(1)'s median**, days 1-12; **AR(1)'s own**, days 13-14 |

At small ports the model's median wins at every horizon except the first. On
day 1 it is no better than "same as today". At large ports it is behind AR(1)
at every horizon, though at 9 to 11 days the 95% interval just reaches zero.
Its interval, wrapped around AR(1)'s median, is 6-11% better than AR(1)'s own on
days 1-12. The change of method after day 12 rests on a hair: the lower end of
the gain's interval is +0.4% at 12 days and −0.3% at 13.

### The gate, scored on later windows

The gate was decided on the first three refit windows and scored on the last
two, against AR(1):

| h | Served MAE | AR(1) MAE | Skill, 95% CI | Served: coverage, width | AR(1): coverage, width | Interval loss gain, 95% CI |
|---|---|---|---|---|---|---|
| 1 | 0.612 | 0.613 | +0.2% (−0.1 to 0.6) | 83.7%, 2.36 | 79.9%, 2.45 | 9.2% (8.3 to 10.1) |
| 2 | 0.809 | 0.821 | +1.4% (1.1 to 1.8) | 81.4%, 2.78 | 80.2%, 3.28 | 12.7% (11.3 to 14.2) |
| 3 | 0.903 | 0.917 | +1.5% (1.0 to 2.0) | 81.3%, 2.98 | 80.3%, 3.64 | 13.6% (11.9 to 15.4) |
| 5 | 0.999 | 1.017 | +1.8% (1.1 to 2.4) | 81.3%, 3.22 | 80.7%, 3.98 | 13.0% (10.6 to 15.2) |
| 6 | 1.027 | 1.047 | +1.9% (1.1 to 2.7) | 82.2%, 4.15 | 80.5%, 4.08 | 3.5% (2.9 to 4.0) |
| 7 | 1.050 | 1.070 | +1.8% (1.1 to 2.6) | 81.9%, 4.21 | 80.5%, 4.15 | 3.4% (2.8 to 4.0) |
| 10 | 1.102 | 1.117 | +1.4% (0.6 to 2.2) | 82.4%, 4.35 | 80.8%, 4.33 | 3.6% (2.9 to 4.3) |
| 12 | 1.136 | 1.139 | +0.2% (−0.9 to 1.6) | 83.3%, 4.43 | 80.8%, 4.39 | 2.6% (1.3 to 3.7) |
| 14 | 1.141 | 1.156 | +1.3% (0.5 to 2.2) | 83.9%, 4.42 | 80.6%, 4.41 | 3.6% (2.9 to 4.3) |

* **The median's advantage survives a decision made in advance.** The served
  forecast beats AR(1) by 1.2-1.9% in MAE on days 2-11, 13 and 14, with 95%
  intervals above zero. On days 1 and 12 it is not different from AR(1). All of
  the gain is at small ports, where the served median is 3-5% better from day
  2 on. At large ports the served median is AR(1)'s own, except on day 12.
* **Day 12 is a wrong choice made in advance.** On the first three windows,
  queue balance was the best baseline for large queues at 12 days, so it was
  served there. On the later windows it was 1.4% worse than AR(1).
* **The interval gain is large for five days, then small.** On days 1-5 the
  served interval loss is 9-14% lower than AR(1)'s, and on days 2-5 the
  intervals are 15-19% narrower. From day 6 the gain is 3-4% and the intervals
  are as wide as AR(1)'s.
* **The drop at day 6 is the gate's caution at large ports.** On the first three
  windows alone, the hybrid's gain at large ports fades with the horizon. At 5
  days its 95% interval still clears zero, barely. From 6 days on it does not
  (the lower end is −1.7% at 6 days), so AR(1)'s own interval is kept and only
  small ports gain. With hindsight that was too cautious: on the later windows
  the hybrid would have been 12-14% better than AR(1)'s interval at every one
  of those horizons. The gate on the whole backtest, which decides what is
  served today, does choose the hybrid for days 6-12.
* **A steadier rule is left for new data.** A gate that pools neighbouring
  horizons would switch less often. It is not adopted, because choosing it now
  would spend these two windows. The next refit, on new data, is the place to
  try it.

### How fast queues return to normal

The rates are per port, on the served model's training days, for the 35 ports
with at least one ship waiting on an average day. The table shows the four
ports with the longest queues.

| Port | Ships waiting (mean) | Mean wait (days) | Mean remaining wait (days) | φ turnover | φ queue balance | φ AR(1), fitted | Waits ÷ queue (Little's law) |
|---|---|---|---|---|---|---|---|
| Houston | 45.6 | 2.21 | 3.00 | 0.636 | 0.716 | 0.818 | 1.02 |
| New Orleans | 24.6 | 1.51 | 2.98 | 0.516 | 0.715 | 0.880 | 1.02 |
| Port of Virginia | 16.0 | 3.05 | 5.94 | 0.721 | 0.845 | 0.882 | 1.02 |
| LA-Long Beach | 15.1 | 2.25 | 4.00 | 0.641 | 0.779 | 0.706 | 1.04 |
| **Median, 35 ports** | | | | **0.631** | **0.751** | **0.809** | **1.02** |

* **The bookkeeping adds up.** By Little's law, the total length of finished
  waits should equal the ship-days counted in the queue. The ratio has a
  median of 1.02, and is 0.99 to 1.07 at the 16 largest ports. The furthest
  from 1 are smaller ports: Texas City (1.13), Davisville (1.11) and Corpus
  Christi (1.10). The episode table and the hourly occupancy counts are built
  separately, so this is a check on both.
* **Waits are very uneven** (from the supplement script, on 149,368 waits that
  left the queue, each counted for at most 30 days):

  | Wait length | Share of waits | Share of ship-days waiting |
  |---|---|---|
  | under 6 hours | 25.3% | 1.3% |
  | 6 hours to 2 days | 48.0% | 22.4% |
  | 2 to 14 days | 25.5% | 63.5% |
  | over 14 days | 1.2% | 12.8% |

* **Uneven waits explain about half of the slow return to normal.** The naive
  turnover rate gives a median half-life of 1.5 days. The remaining-wait rate
  gives 2.4 days, and the rate fitted to the queue gives 3.3 days.
* **They do not explain the differences between ports.** The fitted rate's
  Spearman correlation is 0.39 with the remaining-wait rate and 0.37 with the
  naive rate. Neither ranks the ports well. Very long waits may be part of the
  reason, but 35 ports cannot show it. The supplement, which takes the waits of
  all 33 months rather than the training days, puts the correlation at 0.39
  without a cap on wait length, 0.40 with the 30-day cap used, and 0.48 with a
  14-day cap. The step from 30 to 14 days is within noise (+0.08, 95% interval
  −0.02 to +0.21 from resampling ports).
* **The rest is most likely lasting spells.** The fitted rate is slower than the
  remaining-wait rate at 86% of ports. A day later, Houston's queue keeps 82% of
  its gap to normal. The remaining waits of the ships in it allow only 66%. So
  part of each day's gap is renewed. The likely causes are arrivals that bunch
  for several days, or service that slows for several days (fog, wind, a berth
  out of use). Neither was tested. Four of the 35 ports go the other way and one
  is level. LA-Long Beach is the clearest: its queue clears faster than its
  remaining waits suggest (35% of the gap left after 3 days, against 40%).

  | Share of today's gap left after | 1 day | 3 days | 7 days | 14 days |
  |---|---|---|---|---|
  | Houston: remaining waits, exact | 0.66 | 0.32 | 0.10 | 0.02 |
  | Houston: queue balance (its exponential approximation) | 0.71 | 0.36 | 0.09 | 0.01 |
  | Houston: AR(1), fitted | 0.82 | 0.55 | 0.24 | 0.06 |
  | LA-Long Beach: remaining waits, exact | 0.68 | 0.40 | 0.18 | 0.06 |
  | LA-Long Beach: queue balance (its exponential approximation) | 0.78 | 0.47 | 0.17 | 0.03 |
  | LA-Long Beach: AR(1), fitted | 0.71 | 0.35 | 0.09 | 0.01 |

* **As a forecast, queue balance nearly matches AR(1).** It has no parameter
  fitted to the queue, yet its MAE is within 1.6% of AR(1)'s at every horizon
  (1.077 against 1.063 at 7 days). It beats persistence by 12% at 7 days.

## What it means

* **Each kind of port gets what earned its place.** At ports whose normal queue
  is under 3 ships, the model is served from day 2. Its median is 4-5% better
  than AR(1) and it wins at 37-43 of 54 ports. For tomorrow, "same as today" is
  as good, and is served inside the model's interval. At ports with longer
  queues, AR(1)'s median is served, for the first 12 days inside the model's
  interval, which is 6-11% better than AR(1)'s own. A gate pooled over all ports
  would have served AR(1)'s median everywhere and lost the gain at small ports.
  It would have kept the model's interval, which is 7-10% better than AR(1)'s own
  over all ports, at every horizon.
* **The gain is modest and real.** Decided in advance and scored on later
  windows, the served forecast is 1-2% better than AR(1) in MAE at most
  horizons from day 2. Its interval loss is 9-14% lower for the first five days
  and 3-4% lower after that. For tomorrow, the median is no better than the
  simple rule.
* **Large queues are where the model falls short.** At the ports where congestion
  matters most, a one-parameter rule still has the better median. The model is
  pooled across ports and predicts relative change, which may favour the many
  small ports. That was not tested. Information about arrivals, such as the
  destinations and ETAs that ships broadcast in AIS voyage messages where a feed
  carries them, is the obvious missing input for the big ones.
* **The physics gives a good baseline, not the whole story.** A baseline built
  from wait lengths alone, with nothing fitted to the target, comes within 2% of
  the fitted AR(1). Queue balance might therefore stand in for AR(1) at a port
  with too little queue history to fit one, which was not tested. But queues
  return to normal more slowly than the ships in them run out their remaining
  waits, at 30 of 35 ports. The rest of the persistence, and which ports return
  slowly, come from something the wait distribution does not show, most likely
  spells of bunched arrivals or slow service.

## What the December 2026 review changed

An independent review found errors in the labels and in the scoring. The fixes
were made after the first results had been seen. They follow from the review's
findings on geography, craft size and data leaks, not from these scores.

| | Before | After |
|---|---|---|
| Modelled ports | 77 | 73 |
| MAE at 7 days, all ports: model, AR(1) | 1.110, 1.108 | 1.067, 1.063 |
| Median skill at 7 days, small queues | +3.8% | +4.9% |
| Median skill at 7 days, large queues | −2.2% | −3.2% |
| Served at small queues, day 1 | the model | persistence, model's interval |
| Interval at large queues, days 13-14 | the model's | AR(1)'s own |
| Later windows, 7 days: MAE skill | +1.2% (0.7 to 1.6) | +1.8% (1.1 to 2.6) |
| Later windows, interval loss gain, 3 and 7 days | 14.7%, 14.1% | 13.6%, 3.4% |
| Median half-life: remaining waits, fitted | 2.5, 3.0 days | 2.4, 3.3 days |

* **Labels.** Ships at berth go to the nearest port, ships in foreign waters
  and craft under 100 m are left out, and a ship idle for 30 days leaves the
  queue. Queues are shorter on average, and every MAE is a little lower. With
  the new labels, and the feature set chosen on them, the model no longer beats
  the best simple rule at small queues on day 1.
* **Ports.** With the new labels, 74 ports pass the old rule, which looked at
  the whole period. Choosing on 2024 alone drops one more, Burns Harbor.
* **Confidence intervals.** Blocks of 28 origins replace single origins.
* **AR(1)'s own interval on days 13-14** takes both changes, the blocks and the
  new backtest (labels, ports and feature set together). With only one of them,
  the hybrid would still pass at all 14 horizons at large ports.
* **The smaller interval gain on later windows** comes from the same two
  changes, and here either is almost enough alone. Decided on the first three
  windows with single origins, the old hybrid at large ports already failed on
  days 11, 13 and 14. With blocks on the old backtest it fails on seven of the
  eight days 7-14. With single origins on the new backtest it fails on all eight.
* **The early gate** no longer uses target days inside the windows it is scored
  on. On this backtest that changes none of its decisions.
* **Interval bounds** no longer cross the median when the CQR step narrows an
  interval.

## Caveats

* **One backtest period.** Fifteen months and five refits, in 2025-26. The
  skill intervals resample blocks of origins, but they cannot cover seasons or
  disruptions outside that period.
* **The gate's decision is made on the backtest it is scored on.** That is
  why the out-of-sample score above exists. It is the number to quote for
  what a user should expect. It describes the early gate's choices, which differ
  from today's at large ports on days 6-12. The accuracy the API shows is for
  today's method on the same later windows, and those windows helped to choose
  that method.
* **Coverage is close to 80%, not exact.** On the later windows, today's served
  intervals held 81-84% of outcomes at small ports. At large ports they held
  86% on day 1, 78-79% on days 9-12 and 84% on days 13-14.
* **Served intervals can be lopsided, and their width can jump.** Where AR(1)'s
  median is paired with the model's interval, the two come from different
  methods, so the median need not sit near the middle. In the backtest at large
  ports, 7 days ahead, 8.2% of outcomes fell below the interval and 11.7% above
  it (Houston: 4.7% and 12.9%). Where the method changes between horizons, the
  width can change with it. In the forecast issued on 30 September 2026,
  Houston's day 12 is 34.4 to 55.5 ships around a median of 53.3. Day 13 is
  32.3 to 82.7 around the same median. The jump is the change of method, not a
  forecast of more uncertainty on that day.
* **The 3-ship split was chosen on the development build** and is reused, not
  re-tuned. Other splits, or a gate per port, were not tried.
* **The exponential approximation is not the exact curve.** At LA-Long Beach it
  keeps too much of the gap at 1 day (78%, against 68%) and too little at 14
  days (3%, against 6%). The exact curve could serve as a baseline directly.
  Long waits move the rate: the median φ is 0.765 with no cap on wait length,
  0.752 with the 30-day cap used, and 0.698 with a 14-day cap (supplement). The
  30-day cap is the labels' rule for idle ships. It is not tuned for this
  baseline.
* **What is counted.** The forecast target counts all cargo ships and tankers
  waiting, not container ships only (that is the BTS comparison in
  [EXP-01](EXP-01-label-validation.md)). Ships waiting beyond shore-receiver
  range are not counted at all, and neither are ships idle after 30 days of
  waiting. At gateway ports such as Port Aransas and Sabine Pass, the queue
  includes ships bound further up the channel
  ([EXP-08](EXP-08-remaining-wait.md)).
* **Hindcast, not forecast.** Each backtest forecast uses data up to its
  origin. NOAA publishes its archive months late, so in production a forecast
  needs the live AIS feed.
* **Feed gaps are left out.** On 11 of the 1,004 days the NOAA file is missing
  part of the day ([EXP-01](EXP-01-label-validation.md)). Counted over 24 hours,
  such a day would show a false drop at every port, so the missing hours are not
  counted. On the earlier build this moved every MAE by 0.012 ships or less.
