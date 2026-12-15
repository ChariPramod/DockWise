# EXP-02: v2's forecasting models against trivial baselines

**Status:** done (December 2026); the full write-up is PLAN.md sections 4.1-4.4.
**Code:** `src/dockwise/evaluation/` (`run.py`, `baselines.py`, `metrics.py`,
`tiers.py`; `legacy.py` imports v2's models from `legacy/backend/` unchanged).
**Command:** `uv run dockwise eval backtest --legacy --origins 26 --top-ports 20`
(add `--lag-days 7` for the publication-lag check). **Figure:**
[../img/v2_vs_baselines.png](../img/v2_vs_baselines.png).

## What

Do v2's Prophet, XGBoost and Ensemble models forecast daily port calls better
than an average? And does v2's congestion tier (LOW, MEDIUM or HIGH) carry any
information?

## Why

v2 called these forecasts "congestion" and served them as the product. If they
do not beat trivial baselines, effort on them is wasted, and the product needs
a different target. This experiment decided v3's direction.

## How

* **Data:** IMF PortWatch daily port calls, 118 US ports, 2019-01-01 to
  2026-12-04 (341,610 rows, no gaps).
* **Protocol:** rolling origins, weekly; every model sees exactly the same
  history at each origin; 7 days ahead. 20 busiest ports and 26 origins for the
  v2 models (3,640 predictions), all 118 ports and 104 origins for the baselines.
* **Baselines:** same weekday last week, weekday average, 90-day mean, and an
  oracle that knows the surrounding 4-week average (a ceiling for any
  rate-based forecaster).
* **Metrics:** RMSE, MASE, skill against "same weekday last week", paired
  differences with 95% intervals from resampling whole origins. Tiers: accuracy
  and weighted kappa against "always MEDIUM".

## Results

| Model | RMSE | MASE |
|---|---|---|
| weekday average (trivial) | **2.307** | 0.719 |
| v2 XGBoost | 2.316 | 0.725 |
| v2 Prophet | 2.317 | 0.729 |
| 90-day mean (trivial) | 2.341 | 0.746 |
| v2 Ensemble (the deployed default) | 2.404 | 0.756 |
| same weekday last week | 3.162 | 0.967 |

* XGBoost and Prophet are indistinguishable from the weekday average (RMSE
  differences +0.009 and +0.010, intervals spanning zero).
* The deployed Ensemble is **worse** than the weekday average (+0.097, interval
  +0.052 to +0.147) and worse than its own main component, Prophet (+0.087).
* Across all 118 ports the best model's RMSE (1.224) is near the oracle's
  (1.250) and near pure Poisson noise (1.326). Hiding the last 7 days of data
  changes MAE from 0.738 to 0.740: nothing recent carries information.
* Tiers: "always MEDIUM" is right 66.4% of the time; v2's models get 65.6-66.5%
  with kappa 0.006-0.032. The Ensemble catches 4% of HIGH days.

## What it means

Daily port calls are Poisson-like (variance/mean 0.93-1.0). An average already
reaches the ceiling, so more modelling of calls cannot pay. v3 changed the
target to the queue of ships waiting for a berth, which has persistence and
means congestion (EXP-01, EXP-03).

## Caveats

* The v2 models were run on 20 ports and 26 origins for runtime reasons; the
  baselines on all ports confirm the same ordering.
* PortWatch's calls are themselves an AIS-derived estimate, not an official
  count.
