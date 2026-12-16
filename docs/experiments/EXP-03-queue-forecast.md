# EXP-03: Can the queue be forecast better than simple rules, 1 to 14 days ahead?

Status: done on the full build (1 January 2024 to 30 September 2026; forecast
origins from 1 July 2025, five refits). The development build (January to May
2024) is summarised where it differs.

## What

For each monitored port, forecast the daily mean number of ships waiting
for a berth 1 to 14 days ahead, with an 80% interval. Does a gradient-boosted
model beat the simplest rules that could work, and where? And how fast does a
queue return to normal, and why?

## Why

The forecast is what the dashboard's forecast chart shows and what the
advisor quotes for "will it be busy next week?". v2's forecasts never beat an
average ([EXP-02](EXP-02-v2-vs-baselines.md)), so v3 serves the model only
where it beats the best simple rule. Elsewhere the API serves the rule,
labelled as such. The decay-rate analysis answers a design question: are
queue swings random noise that clears as ships turn over, or spells that
last? If they are spells, a model needs inputs about arrivals and service, not
just the queue's own history.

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
* **Size of the test.** Origins from 1 July 2025 to 29 September 2026: 77
  ports, up to 14 horizons, 484,561 scored forecasts.
* **Model selection.** On 31 December 2024 to 31 March 2025, before the first
  calibration window.
* **Confidence intervals.** Skill intervals resample whole origins, because
  forecasts issued on the same day share the same information.
* **Port size.** A port's normal queue is its trailing-year median at the
  origin. Forecasts are grouped by whether it is under 3 ships or 3 or more.
  The 3-ship split comes from the development build, where the model won at
  the 50 ports under it and lost at the 25 above it. It was set before the
  full-build backtest ran.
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
  decides on the first three refit windows (origins 1 July 2025 to 30 March
  2026). What it would then have served is scored on the last two (31 March
  to 29 September 2026), against the single best baseline. What is actually
  served is decided on the whole backtest. This score says how much of the
  gate's advantage survives when the decision has to be made in advance.

## Where

| | |
|---|---|
| Code | [`src/dockwise/models/queue_forecast.py`](../../src/dockwise/models/queue_forecast.py) (`decide`, `served_columns`, `served_score`), [`features.py`](../../src/dockwise/models/features.py); the wait totals come from [`labels/port_day.py: flow`](../../src/dockwise/labels/port_day.py) |
| Tests | [`tests/test_models.py`](../../tests/test_models.py): features use only the past; the backtest scores every horizon and the gate decides per horizon and size group; the served mix takes each part from the gate's decision; conformal widening reaches nominal coverage; the queue-balance rate and its fallback to AR(1). [`tests/test_serving.py`](../../tests/test_serving.py): the forecast names the method of each run of horizons |
| Command | `dockwise models run queue`, then `uv run python docs/experiments/scripts/exp03_wait_lengths.py` for the wait-length supplement ([script](scripts/exp03_wait_lengths.py)) |
| Writes | `data/processed/models/queue_forecast/`: `backtest.parquet` (every scored forecast, with every baseline and interval), `forecast_latest.parquet`, `report.md`, `card.json` (with `gate`, `served_out_of_sample`, `serving_accuracy` and `decay_rates`) |
| Served | `forecasts.parquet` in the snapshot, read by `/api/v3/ports/{port}/forecast` and the advisor's forecast tool. Each horizon carries the method that produced it. The response names the method for each run of horizons, for example "baseline:ar1 with gbm_quantile_cqr_v1 interval (days 1-14)", and gives the backtest accuracy for the port's size group |

## Results

### Model selection

On the validation window, every candidate is within 0.007 of pinball loss of
the best:

| Candidate | Features | Pinball loss | MAE of p50 |
|---|---|---|---|
| full | 28 | 0.398 | 1.224 |
| **no_identity** | **26** | **0.397** | **1.224** |
| no_identity_regularised | 26 | 0.398 | 1.237 |
| lean_regularised | 13 | 0.399 | 1.238 |
| lean_regularised_ar1_anchor | 13 | 0.404 | 1.258 |
| lean_regularised_season | 15 | 0.402 | 1.243 |
| persistence (reference) | 1 | | 1.414 |

`no_identity` (every feature except the port and region codes) is used. The
season candidate adds day-of-year terms to `lean_regularised` and scores
slightly worse, so on this window season adds nothing the recent queue does
not already carry. On the development build, `lean_regularised` won (0.420,
against 0.443 for `no_identity`).

### Pooled accuracy by horizon

MAE in ships. "Skill" is the model's MAE improvement over the best baseline at
that horizon, which is AR(1) at every horizon.

| h | Model | Persistence | Seasonal | Mean 7 | AR(1) | Queue balance | Skill vs best, 95% CI |
|---|---|---|---|---|---|---|---|
| 1 | 0.705 | 0.687 | 1.280 | 0.901 | **0.667** | 0.674 | −5.7% (−6.6 to −4.8) |
| 2 | 0.884 | 0.944 | 1.280 | 0.995 | **0.875** | 0.883 | −1.0% (−1.6 to −0.3) |
| 3 | 0.971 | 1.070 | 1.280 | 1.058 | **0.966** | 0.974 | −0.6% (−1.3 to 0.1) |
| 5 | 1.065 | 1.214 | 1.281 | 1.145 | **1.060** | 1.067 | −0.5% (−1.2 to 0.2) |
| 7 | 1.110 | 1.282 | 1.282 | 1.201 | **1.108** | 1.117 | −0.1% (−1.1 to 0.7) |
| 10 | 1.162 | 1.371 | 1.424 | 1.262 | **1.158** | 1.163 | −0.3% (−1.2 to 0.7) |
| 14 | 1.194 | 1.426 | 1.426 | 1.300 | **1.195** | 1.198 | +0.1% (−0.7 to 1.0) |

Pooled over all ports, the model ties AR(1) from 3 days on and loses at 1
and 2 days. Its intervals are better: at 7 days its 80% interval held the
truth 81.5% of the time at a mean width of 3.40 ships, against 80.3% at 4.14
for AR(1). It has the lower pinball loss at all 14 horizons (0.351 against
0.367 at 7 days). The full table, with every horizon, RMSE, per-port wins and
interval statistics, is in the run's `report.md`.

### By port size

At 7 days:

| Group | Ports | Model | Persistence | Mean 7 | AR(1) | Queue balance |
|---|---|---|---|---|---|---|
| normal queue under 3 ships | 55 | **0.522** | 0.626 | 0.580 | 0.542 | 0.546 |
| normal queue of 3 or more | 27 | 2.428 | 2.751 | 2.593 | **2.376** | 2.395 |

The pooled tie hides two opposite results. (55 + 27 is more than 77 because a
port's group is set at each origin, so five ports moved between groups.)

### The gate's decisions

Decided on the whole backtest. Skill is against AR(1), the best baseline in
every cell.

| | Normal queue under 3 ships (55 ports) | Normal queue of 3 or more (27 ports) |
|---|---|---|
| Median skill, 1 day | +0.9% (0.1 to 1.5), better at 34 ports | −9.2% (−10.5 to −7.9), better at 2 |
| Median skill, 7 days | +3.8% (3.1 to 4.6), better at 43 | −2.2% (−3.5 to −1.0), better at 14 |
| Median skill, 14 days | +4.1% (3.3 to 4.8), better at 45 | −1.9% (−3.1 to −0.6), better at 14 |
| Median served | **the model**, days 1-14 | **AR(1)**, days 1-14 |
| Hybrid interval against AR(1)'s, interval loss | (not needed) | 12.3% better at 1 day, 9.4% at 7, 7.3% at 14; every 95% interval above 5.4% |
| Interval served | **the model's** | **the model's, stretched to contain AR(1)'s median** |

At small ports the model's median wins at every horizon. At large ports it
loses at every horizon, but its interval, wrapped around AR(1)'s median, is
7-13% better than AR(1)'s own.

### The gate, scored on later windows

The gate was decided on the first three refit windows and scored on the last
two, against AR(1):

| h | Served MAE | AR(1) MAE | Skill, 95% CI | Served: coverage, width | AR(1): coverage, width | Interval loss gain, 95% CI |
|---|---|---|---|---|---|---|
| 1 | 0.657 | 0.659 | +0.2% (−0.2 to 0.7) | 83.6%, 2.32 | 79.8%, 2.68 | 13.0% (12.1 to 14.0) |
| 2 | 0.864 | 0.873 | +1.1% (0.8 to 1.5) | 82.2%, 2.84 | 79.7%, 3.53 | 14.7% (13.7 to 15.7) |
| 3 | 0.961 | 0.972 | +1.1% (0.7 to 1.4) | 81.8%, 3.07 | 79.5%, 3.84 | 14.7% (13.7 to 15.7) |
| 7 | 1.113 | 1.126 | +1.2% (0.7 to 1.6) | 81.9%, 3.42 | 80.2%, 4.39 | 14.1% (12.8 to 15.3) |
| 10 | 1.163 | 1.176 | +1.1% (0.7 to 1.6) | 81.7%, 3.51 | 80.6%, 4.61 | 14.5% (13.2 to 15.7) |
| 11 | 1.175 | 1.187 | +1.0% (0.6 to 1.4) | 83.9%, 4.70 | 81.0%, 4.66 | 3.3% (2.9 to 3.7) |
| 12 | 1.188 | 1.199 | +0.9% (0.4 to 1.3) | 81.3%, 3.53 | 80.9%, 4.68 | 14.1% (12.7 to 15.2) |
| 14 | 1.207 | 1.216 | +0.8% (0.3 to 1.3) | 83.8%, 4.78 | 80.9%, 4.75 | 3.4% (3.0 to 3.8) |

* **The advantage survives a decision made in advance.** From 2 days on, the
  served forecast beats AR(1) by 0.8-1.2% in MAE, with 95% intervals above
  zero. At most horizons its interval loss is 13-15% lower, its intervals are
  about 20% narrower, and they cover 81-84% for a nominal 80%.
* **Decided on less data, the gate is more cautious.** At 11, 13 and 14 days,
  the large-queue hybrid's gain on the first three windows had a 95% interval
  just below zero (lower ends −0.7%, −0.4% and −0.8%; at 10 and 12 days they
  were +0.4% and +0.1%). The gate therefore kept AR(1)'s interval for those
  three cells, and the gain there falls to 3.3-3.4%, all from small ports. On the whole backtest the hybrid passes at all
  14 horizons. A rule that pools neighbouring horizons would be steadier. It
  is not adopted, because choosing it now would spend these two windows. The
  next refit, on new data, is the place to try it.

### How fast queues return to normal

The rates are per port, on the served model's training days, for the 42 ports
with at least one ship waiting on an average day. The table shows the four
ports with the longest queues.

| Port | Ships waiting (mean) | Mean wait (days) | Mean remaining wait (days) | φ turnover | φ queue balance | φ AR(1), fitted | Waits ÷ queue (Little's law) |
|---|---|---|---|---|---|---|---|
| Houston | 48.0 | 2.16 | 3.60 | 0.630 | 0.758 | 0.822 | 0.99 |
| New Orleans | 26.6 | 1.44 | 3.61 | 0.500 | 0.758 | 0.870 | 1.00 |
| Port of Virginia | 18.4 | 3.01 | 7.04 | 0.718 | 0.868 | 0.846 | 1.01 |
| LA-Long Beach | 15.5 | 2.20 | 4.39 | 0.634 | 0.796 | 0.711 | 1.03 |
| **Median, 42 ports** | | | | **0.599** | **0.759** | **0.796** | **1.02** |

* **The bookkeeping adds up.** By Little's law, the total length of finished
  waits should equal the ship-days counted in the queue. The ratio has a
  median of 1.02, and 0.99 to 1.06 at 15 of the 16 largest ports. The
  exception is Fourchon (1.11), a service base where most stops are short.
  The episode table and the hourly occupancy counts are built separately, so
  this is a check on both.
* **Waits are very uneven** (from the supplement script, on 200,071 finished
  waits):

  | Wait length | Share of waits | Share of ship-days waiting |
  |---|---|---|
  | under 6 hours | 34.9% | 1.8% |
  | 6 hours to 2 days | 43.2% | 22.9% |
  | 2 to 14 days | 21.0% | 60.9% |
  | over 14 days | 1.0% | 14.4% |

* **Uneven waits explain most of the slow return to normal.** The naive
  turnover rate gives a median half-life of 1.4 days. The remaining-wait rate
  gives 2.5 days, and the rate fitted to the queue gives 3.0 days.
* **They do not explain the differences between ports.** The fitted rate's
  Spearman correlation is 0.37 with the remaining-wait rate and 0.50 with the
  naive rate. So the remaining-wait rate gets the typical level right but
  ranks the ports worse. It is sensitive to a few very long waits. The
  supplement, which takes the waits of all 33 months rather than the training
  days, puts the correlation at 0.39 without a cap, 0.45 with waits capped at
  30 days, and 0.55 capped at 14 days.
* **The rest is lasting spells, at most ports.** The fitted rate is slower
  than the remaining-wait rate at 64% of ports. A day later, Houston's queue
  keeps 82% of its gap to normal. The remaining waits of the ships in it allow
  only 66%. So part of each day's gap is renewed: arrivals bunch for several
  days, or service slows for several days (fog, wind, a berth out of use).
  LA-Long Beach goes the other way: its queue clears faster than its
  remaining waits suggest (36% of the gap left after 3 days, against 41%).

  | Share of today's gap left after | 1 day | 3 days | 7 days | 14 days |
  |---|---|---|---|---|
  | Houston: remaining waits, exact | 0.66 | 0.33 | 0.11 | 0.04 |
  | Houston: queue balance (its exponential approximation) | 0.75 | 0.43 | 0.14 | 0.02 |
  | Houston: AR(1), fitted | 0.82 | 0.55 | 0.25 | 0.06 |
  | LA-Long Beach: remaining waits, exact | 0.68 | 0.41 | 0.18 | 0.07 |
  | LA-Long Beach: AR(1), fitted | 0.71 | 0.36 | 0.09 | 0.01 |

* **As a forecast, queue balance nearly matches AR(1).** It has no parameter
  fitted to the queue, yet it is within 1.1% of AR(1)'s MAE at every horizon
  (1.117 against 1.108 at 7 days). It beats persistence by 13% at 7 days.

## What it means

* **Each kind of port gets what earned its place.** At ports whose normal
  queue is under 3 ships, the model is served at every horizon. Its median is
  1-4% better than AR(1) and it wins at 34-45 of 55 ports. At ports with longer
  queues, AR(1)'s median is served, inside the model's interval, which is
  7-13% better than AR(1)'s own. The pooled comparison, a tie, would have
  served AR(1) everywhere and thrown away both gains.
* **The gain is modest and real.** Decided in advance and scored on later
  windows, the served forecast is about 1% better than AR(1) in MAE and about
  14% better in interval loss. Most of the value is in the interval: slightly
  higher coverage, a fifth narrower.
* **Large queues are where the model falls short.** At the ports where
  congestion matters most, a one-parameter rule still has the better median.
  The model is pooled across ports and predicts relative change, which suits
  the many small ports. Information about arrivals, such as the destinations
  and ETAs that ships broadcast in AIS voyage messages where a feed carries
  them, is the obvious missing input for the big ones.
* **The physics gives the right baseline.** Queues return to normal at about
  the rate at which the ships in them run out their remaining waits. A
  baseline built from wait lengths alone, with nothing fitted to the target,
  nearly matches the fitted AR(1). That makes AR(1)'s φ interpretable, and
  queue balance can stand in for it at a port with too little queue history
  to fit one. Which ports return slowly is a different matter: that depends
  on spells of bunched arrivals or slow service, not on the wait distribution.

## Caveats

* **One backtest period.** Fifteen months and five refits, in 2025-26. The
  skill intervals resample origins, but they cannot cover seasons or
  disruptions outside that period.
* **The gate's decision is made on the backtest it is scored on.** That is
  why the out-of-sample score above exists. It is the number to quote for
  what a user should expect.
* **Intervals are slightly wide.** Coverage is 81-84% for a nominal 80%, so the
  intervals are a little wider than they need to be.
* **The 3-ship split was chosen on the development build** and is reused, not
  re-tuned. Other splits, or a gate per port, were not tried.
* **The exponential approximation is not the exact curve.** At Houston it keeps
  too much of the gap at 1 day and too little at 14 days. The exact curve
  could serve as a baseline directly. Long waits move the rate: capping waits
  at 14 days lowers the median φ from 0.756 to 0.690 (supplement). No cap is
  used, so that nothing in the baseline is tuned.
* **What is counted.** The forecast target counts all cargo ships and tankers
  waiting, not container ships only (that is the BTS comparison in
  [EXP-01](EXP-01-label-validation.md)). Ships waiting beyond shore-receiver
  range are not counted at all. At gateway ports such as Port Aransas and
  Sabine Pass, the queue includes ships bound further up the channel
  ([EXP-08](EXP-08-remaining-wait.md)).
* **Hindcast, not forecast.** Each backtest forecast uses data up to its
  origin. NOAA publishes its archive months late, so in production a forecast
  needs the live AIS feed.
* **Feed gaps were fixed after the first full-build run.** On 16 days the
  NOAA file is missing part of the day ([EXP-01](EXP-01-label-validation.md));
  counted over 24 hours, such a day shows a false drop at every port. Leaving
  those hours out moved every MAE in this write-up by 0.012 ships or less and
  left every gate decision as it was. It did raise the fitted AR(1) rate at
  the largest ports (Houston from 0.802 to 0.822, New Orleans from 0.840 to
  0.870), because a false one-day drop looks like a queue that clears fast.
  The numbers above are from the corrected run.
