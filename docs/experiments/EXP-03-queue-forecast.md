# EXP-03: Can the queue be forecast better than simple rules, 1 to 14 days ahead?

Status: done on the development build (January to May 2024). It is rerun on
the full build with the same command, and the numbers below will then be
replaced.

## What

For each monitored port, forecast the daily mean number of ships waiting
for a berth 1 to 14 days ahead, with an 80% interval. Does a gradient-boosted
model beat the simplest rules that could work? And how fast does a queue
return to normal, and why?

## Why

The forecast is what the dashboard's forecast chart shows and what the
advisor quotes for "will it be busy next week?". v2's forecasts never beat an
average ([EXP-02](EXP-02-v2-vs-baselines.md)), so v3 serves a model only where
it beats the best simple rule at that horizon. Elsewhere the API serves the
rule, labelled as such. The decay-rate analysis answers a design question:
are queue swings random noise that clears as ships turn over, or spells that
last? If they are spells, a model needs inputs about arrivals and service, not
just the queue's own history.

## How

### High level

A rolling-origin backtest. Every day of the test period is a forecast
origin. Each forecast uses only data up to its origin. Five baselines and one
pooled gradient-boosted quantile model are scored on the same forecasts. Per
horizon, the gate serves the model only if it beats the best baseline with a
95% interval above zero.

### Baselines

| Name | Forecast for day t + h |
|---|---|
| `persistence` | today's value |
| `seasonal_naive` | the most recent observed day with the same weekday |
| `mean7` | the mean of the last 7 days |
| `ar1` | m + φʰ (today − m), where m is the 28-day mean and φ is fitted per port to the training days' one-day-ahead pairs |
| `queue_balance` | the same form, with φ = exp(−1/R) **fitted to nothing in the queue**. R = E[W²] / 2E[W] is the mean remaining wait of a ship found in the queue, from the lengths W of the waits that ended on the training days |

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

Each baseline gets an 80% interval from its own log-residual quantiles,
measured per horizon on the calibration window.

### Model

* **Target.** The change from today on a log scale, log1p(y[t+h]) −
  log1p(y[t]). Ports with 40 ships and with 2 ships then share one model of
  relative change.
* **Estimator.** `HistGradientBoostingRegressor` with quantile loss at 0.1,
  0.5 and 0.9. It is pooled across ports and horizons, with the horizon as a
  feature.
* **Intervals.** Conformalised quantile regression (Romano et al., 2019). On
  the calibration window, measure how far outside its own interval the truth
  fell, per horizon, and widen by the 80th percentile of that distance.
* **Candidates.** These are feature sets, regularisation levels and anchors
  (`models/queue_forecast.py: CANDIDATES`). One is chosen by pinball loss on a
  validation window that ends before the test period and its calibration
  window.

### Protocol

* **Folds.** Rolling origins, refitted every 91 days. Training targets come
  before the calibration window, and the calibration window comes before the
  origin.
* **Development build.** One fold, with the cutoff on 2024-04-15:
  * training: targets up to 2024-03-15;
  * calibration: the 30 days up to 2024-04-14;
  * test origins: 2024-04-15 to 2024-05-30, which is 46 origins × 75 ports ×
    up to 14 horizons, or 41,475 scored forecasts.
* **Model selection.** On 2024-02-15 to 2024-03-15.
* **Confidence intervals.** Skill intervals resample whole origins, because
  forecasts issued on the same day share the same information.
* **Gate, per horizon.** MAE skill against the best baseline at that horizon,
  with a 95% interval above zero, and the model must beat that baseline on
  at least 10 ports.

## Where

| | |
|---|---|
| Code | [`src/dockwise/models/queue_forecast.py`](../../src/dockwise/models/queue_forecast.py), [`features.py`](../../src/dockwise/models/features.py); the wait totals come from [`labels/port_day.py: flow`](../../src/dockwise/labels/port_day.py) |
| Tests | [`tests/test_models.py`](../../tests/test_models.py): features use only the past, the backtest scores every horizon and gates, conformal widening reaches nominal coverage, and the queue-balance rate (with its fallback to AR(1)) |
| Command | `dockwise models run queue`, then `uv run python docs/experiments/scripts/exp03_wait_lengths.py` for the wait-length supplement ([script](scripts/exp03_wait_lengths.py)) |
| Writes | `data/processed/models/queue_forecast/`: `backtest.parquet` (every scored forecast, with every baseline and interval), `forecast_latest.parquet`, `report.md`, `card.json` (with the `decay_rates` table) |
| Served | `forecasts.parquet` in the snapshot, read by `/api/v3/ports/{port}/forecast` and the advisor's forecast tool. Each horizon says whether the model or which baseline produced it |

## Results (development build)

### Model selection

The validation window was 2024-02-15 to 2024-03-15. The leanest,
most regularised candidate won, and every richer feature set did worse:

| Candidate | Features | Pinball loss | MAE of p50 |
|---|---|---|---|
| full | 28 | 0.455 | 1.334 |
| no_identity | 26 | 0.443 | 1.317 |
| no_identity_regularised | 26 | 0.428 | 1.309 |
| **lean_regularised** | **13** | **0.420** | **1.289** |
| lean_regularised_ar1_anchor | 13 | 0.444 | 1.323 |
| persistence (reference) | 1 | | 1.315 |

### Accuracy by horizon

MAE in ships, on the test origins. "Skill" is the model's MAE improvement
over the best baseline at that horizon.

| h | Model | Persistence | Seasonal | Mean 7 | AR(1) | Queue balance | Skill vs best, 95% CI | Served |
|---|---|---|---|---|---|---|---|---|
| 1 | 0.793 | **0.715** | 1.340 | 0.926 | 0.721 | 0.734 | −10.9% (−14.2 to −7.4) | persistence |
| 2 | 0.976 | 0.991 | 1.337 | 1.027 | **0.939** | 0.948 | −3.9% (−5.5 to −1.9) | ar1 |
| 3 | 1.072 | 1.119 | 1.337 | 1.092 | **1.030** | 1.034 | −4.1% (−6.1 to −2.1) | ar1 |
| 5 | 1.154 | 1.235 | 1.337 | 1.182 | **1.117** | 1.130 | −3.3% (−5.2 to −1.4) | ar1 |
| 7 | 1.236 | 1.333 | 1.333 | 1.245 | **1.180** | 1.184 | −4.7% (−7.4 to −2.4) | ar1 |
| 10 | 1.274 | 1.400 | 1.449 | 1.266 | **1.218** | 1.233 | −4.6% (−7.2 to −2.3) | ar1 |
| 14 | 1.318 | 1.431 | 1.431 | 1.288 | **1.287** | 1.300 | −2.4% (−5.2 to −0.2) | ar1 |

The full table, with every horizon, RMSE, per-port wins and interval
statistics, is in the run's `report.md`.

* **The gate.** It failed at every horizon. The model beats persistence from 3
  days on (+7.3% at 7 days, 95% CI 5.0 to 9.8%) but never beats AR(1).
* **Intervals.** The model's are better than the baselines'. At 7 days its 80%
  interval held the truth 80.0% of the time, at a mean width of 3.66 ships. AR(1)'s
  covered 79.5% at 4.53 ships, so the model's interval is 19% narrower at the
  same coverage. The model has the lower pinball loss at all 14 horizons, for
  example 0.392 against 0.403 at 7 days. These are point estimates, with no
  bootstrap.
* **By port size, at 7 days.** At the 50 ports whose normal queue is under 3
  ships, the model beats every baseline: MAE 0.675 against 0.694 for AR(1).
  At the 25 ports with a normal queue of 3 or more, it loses: 2.358 against
  2.151.

### How fast queues return to normal

The rates are per port, on the training days, for the 44 ports with at least one
ship waiting on an average day. The table shows the four ports with the
longest queues.

| Port | Ships waiting (mean) | Mean wait (days) | Mean remaining wait (days) | φ turnover | φ queue balance | φ AR(1), fitted | Waits ÷ queue (Little's law) |
|---|---|---|---|---|---|---|---|
| Houston | 45.9 | 2.07 | 3.26 | 0.617 | 0.736 | 0.790 | 0.97 |
| New Orleans | 33.2 | 1.65 | 4.65 | 0.545 | 0.807 | 0.834 | 1.01 |
| Port of Virginia | 25.6 | 3.85 | 10.21 | 0.771 | 0.907 | 0.864 | 0.91 |
| LA–Long Beach | 17.5 | 2.18 | 4.01 | 0.633 | 0.779 | 0.714 | 0.99 |
| **Median, 44 ports** | | | | **0.571** | **0.742** | **0.775** | **1.01** |

* **The bookkeeping adds up.** By Little's law, the total length of finished
  waits should equal the ship-days counted in the queue. The ratio has a
  median of 1.01, and 0.91 to 1.07 at the 16 largest ports. The episode table
  and the hourly occupancy counts are built separately, so this is a check on
  both.
* **Waits are very uneven** (from the supplement script, on 30,124 finished
  waits):

  | Wait length | Share of waits | Share of ship-days waiting |
  |---|---|---|
  | under 6 hours | 35.1% | 1.8% |
  | 6 hours to 2 days | 42.6% | 22.3% |
  | 2 to 14 days | 21.3% | 60.2% |
  | over 14 days | 1.1% | 15.7% |

* **Uneven waits explain most of the slow return to normal.** The naive
  turnover rate gives a median half-life of 1.2 days. The remaining-wait rate
  gives 2.3 days, and the rate fitted to the queue gives 2.7 days.
* **Rank across ports is a different matter.** The remaining-wait rate does not
  order the ports better than the naive rate: Spearman correlation with the
  fitted rate is 0.55 against 0.56.
* **The rest is lasting spells.** The fitted rate is slower than the
  remaining-wait rate at 73% of ports. The supplement compares the exact
  remaining-wait curve, E[(W − h)⁺] / E[W], with the fitted decay. A day
  later, Houston's queue keeps 79% of its gap to normal. The remaining waits
  of the ships in it allow only 65%. So part of each day's gap is renewed:
  arrivals bunch for several days, or service slows for several days (fog,
  wind, a berth out of use).

  | Houston: share of today's gap left after | 1 day | 3 days | 7 days | 14 days |
  |---|---|---|---|---|
  | remaining waits, exact | 0.65 | 0.30 | 0.10 | 0.03 |
  | queue balance (its exponential approximation) | 0.73 | 0.39 | 0.11 | 0.01 |
  | AR(1), fitted | 0.79 | 0.49 | 0.19 | 0.04 |

* **As a forecast, queue balance nearly matches AR(1).** It has no parameter
  fitted to the queue, yet it is within 1.2% of AR(1)'s MAE at every horizon
  from 2 to 14 days (1.184 against 1.180 at 7 days). It beats persistence by
  11% at 7 days.

## What it means

* **Simple rules are served.** On the development build, AR(1) is served at
  2 to 14 days and persistence at 1 day, each with its own calibrated
  interval, and the forecast payload says which. This is the gate working as
  intended: a model that is 4% worse than a one-parameter rule is not shipped
  because it is "AI".
* **The physics gives the right baseline.** Queues return to normal at about
  the rate at which the ships in them run out their remaining waits. A
  baseline built from wait lengths alone, with nothing fitted to the target,
  nearly matches the fitted AR(1). That makes AR(1)'s φ interpretable, and
  queue balance can stand in for it at a port with too little queue history
  to fit one.
* **What a model would have to learn.** The persistence beyond queue balance
  comes from spells of bunched arrivals or slow service. That is what the
  model's berth-activity and arrival features are for. On four and a half
  months they did not pay off. The full build (2024 to 2026, with refits
  every 91 days) is where that is tested.
* **Two follow-ups for the full build.**
  * The model's intervals are sharper at the same coverage. If that holds on
    the full build, a hybrid (the baseline's median with the model's
    interval) or a gate on pinball loss instead of median MAE is worth
    deciding.
  * Since the model wins at small ports and loses at large ones, a
    per-port-size gate is worth measuring.

## Caveats

* **Development build only.** Four and a half months, one fold, 46 origins,
  spring 2024. The skill intervals resample origins, but they cannot cover
  seasons, disruptions or refits that this period does not contain.
* **Season features were added as a candidate after this run.** An early
  development version of the model used day-of-year features. It scored
  in-sample MAE 0.63 against 1.5 out of sample at 7 days, and was changed in
  two ways at once: season was dropped, and the target became change from
  today. The separate effect of season was not measured. The
  `lean_regularised_season` candidate now measures it in model selection
  on the full build.
* **The exponential approximation is not the exact curve.** It keeps too much
  of the gap at 1 day and too little at 14 days (the Houston table). The exact
  curve could serve as a baseline directly. Long waits move the rate: capping
  waits at 14 days lowers the median φ from 0.756 to 0.682 (supplement). No
  cap is used, so that nothing in the baseline is tuned.
* **What is counted.** The forecast target counts all cargo ships and tankers
  waiting, not container ships only (that is the BTS comparison in
  [EXP-01](EXP-01-label-validation.md)). Ships waiting beyond shore-receiver
  range are not counted at all.
* **Hindcast, not forecast.** Each backtest forecast uses data up to its
  origin. NOAA publishes its archive months late, so in production a forecast
  needs the live AIS feed.
