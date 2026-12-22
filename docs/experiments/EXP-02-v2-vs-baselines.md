# EXP-02: v2's forecasting models against trivial baselines

**Status:** done (December 2026). PLAN.md sections 4.1-4.4 draw on it. Corrected
on 22 December 2026: the first version scored only the Ensemble of v2's own
backtest and called it the deployed one ([below](#a-correction)).
**Code:** `src/dockwise/evaluation/` (`run.py`, `baselines.py`, `metrics.py`,
`tiers.py`; `legacy.py` imports v2's Prophet, XGBoost and ARIMA models from
`legacy/backend/forecasting.py`, which is unchanged, and rebuilds the versions
of the Ensemble).
**Command:** `uv run --extra legacy dockwise eval backtest --origins 104 --legacy --tag v2_vs_baselines_lag0`
(about 15 minutes on 8 processes, most of it ARIMA. The baselines run on all
ports and 104 origins, the v2 models on the last 26 origins at the 20 busiest
ports). `uv run dockwise eval backtest --origins 104 --lag-days 7 --tag baselines_lag7`
is the publication-lag check. **Figure:**
[../img/v2_vs_baselines.png](../img/v2_vs_baselines.png).

## What

Do v2's Prophet, XGBoost, ARIMA and Ensemble models forecast daily port calls
better than an average? And does v2's congestion tier (LOW, MEDIUM or HIGH) carry any
information?

## Why

v2 called these forecasts "congestion" and served them as the product. If they
do not beat trivial baselines, effort on them is wasted, and the product needs
a different target. This experiment decided v3's direction.

## How

* **Data:** IMF PortWatch daily port calls, 118 ports (117 in the US, and Sydney,
  Nova Scotia), 2019-01-01 to 2026-12-04 (341,610 rows, no gaps).
* **Protocol:** rolling origins, weekly; every model sees exactly the same
  history at each origin; 7 days ahead. 20 busiest ports and 26 origins for the
  v2 models (3,640 predictions), all 118 ports and 104 origins for the baselines.
* **The Ensemble had three versions.** All start from 0.6 Prophet + 0.4 XGBoost,
  and all three are scored:

  | Version | Chokepoint inputs to XGBoost | Momentum added | Where it was used |
  |---|---|---|---|
  | API forecast | yes | none | returned by v2's API, not shown on the page |
  | behind the page's score | yes | full, on every day | turned into the score and tier that the page showed |
  | backtest | no | fading over the week | v2's own backtest and its script for saving predictions |

  Momentum is the mean daily change over the last three days. The chokepoint
  inputs are the ship transits of Suez, Panama, Hormuz and Malacca 14, 21 and 28
  days earlier. They stop at the origin, like the port's own history. A fourth
  blend, with neither, shows what each addition does.
* **Tiers** are scored in two ways: with the label of v2's backtest (centred on
  Prophet's value for the origin day) and with the tiers its page showed (centred
  on the mean of the last 90 days). In both, the actual tier puts the day's calls
  on the same scale.
* **Baselines:** same weekday last week, the mean of the last 8 same weekdays, 28-
  and 90-day means, and a weekday profile: the mean of the last 28 days times
  each weekday's level relative to the average day of the last year. For
  reference, an oracle that knows the surrounding 4-week average. It ignores
  weekdays, so it is a reference level and not a bound.
* **Metrics:** RMSE, MASE, skill against "same weekday last week", paired
  differences with 95% intervals from resampling whole origins. Tiers: accuracy
  and Cohen's kappa (unweighted) against "always MEDIUM".

## Results

| Model | RMSE | MASE |
|---|---|---|
| v2 Ensemble, API forecast | **2.302** | 0.721 |
| weekday profile (trivial) | 2.307 | **0.719** |
| v2 Prophet | 2.317 | 0.729 |
| v2 ARIMA | 2.334 | 0.735 |
| v2 XGBoost, as the API ran it (with chokepoints) | 2.338 | 0.727 |
| 90-day mean (trivial) | 2.341 | 0.746 |
| 28-day mean (trivial) | 2.350 | 0.748 |
| mean of the last 8 same weekdays (trivial) | 2.399 | 0.742 |
| v2 Ensemble, as its backtest scored it | 2.404 | 0.756 |
| v2 Ensemble, behind the page's score | 2.565 | 0.808 |
| same weekday last week | 3.162 | 0.967 |

| RMSE difference | | 95% interval |
|---|---|---|
| Ensemble, API forecast − weekday profile | −0.005 | −0.033 to +0.021 |
| Prophet − weekday profile | +0.010 | −0.022 to +0.038 |
| ARIMA − weekday profile | +0.027 | −0.014 to +0.088 |
| XGBoost − weekday profile | +0.031 | −0.003 to +0.061 |
| Ensemble, as its backtest scored it − weekday profile | +0.097 | +0.053 to +0.145 |
| Ensemble, behind the page's score − weekday profile | +0.258 | +0.197 to +0.323 |
| Ensemble, API forecast − Prophet | −0.015 | −0.025 to −0.004 |
| Ensemble, API forecast − 90-day mean | −0.039 | −0.064 to −0.017 |
| Ensemble, behind the page's score − 90-day mean | +0.224 | +0.167 to +0.280 |

What each addition does:

| Addition | RMSE without → with | Difference | 95% interval |
|---|---|---|---|
| chokepoints, in XGBoost | 2.316 → 2.338 | +0.022 | −0.002 to +0.046 |
| chokepoints, in the Ensemble | 2.297 → 2.302 | +0.005 | −0.004 to +0.014 |
| fading momentum (backtest) | 2.297 → 2.404 | +0.107 | +0.081 to +0.137 |
| full momentum (page's score) | 2.302 → 2.565 | +0.263 | +0.213 to +0.317 |

* No v2 model measurably beats the weekday profile. The Ensemble's API forecast
  ties with it, and is slightly better than Prophet, XGBoost and a 90-day mean.
* **What the page showed was worse.** The call count behind the Ensemble's score
  has an error 11% above the weekday profile's, and is worse than a plain 90-day
  mean. Momentum follows noise: arrivals hardly depend on the last three days, so
  carrying their change forward adds error.
* The chokepoint inputs give no measurable gain.
* Across all 118 ports the weekday profile's RMSE (1.224) is below that of the
  oracle (1.250) and that of pure Poisson noise around the oracle's level
  (1.326). Hiding the last 7 days of data changes its MAE from 0.738 to 0.740:
  this forecaster gains almost nothing from the most recent week.

| Tiers right | Always MEDIUM | v2 | HIGH days v2 caught |
|---|---|---|---|
| v2's backtest label, Ensemble as scored there | 66.4% | 65.6% | 4% |
| the page's tiers, Ensemble | 74.5% | 73.2% | 5% |
| the page's tiers, Prophet | 69.4% | 69.1% | 1% |
| the page's tiers, ARIMA | 69.4% | 69.3% | 0% |
| the page's tiers, XGBoost | 69.4% | 69.6% | 4% |

* The tiers carry almost no information: Cohen's kappa is between 0.000 and 0.036
  for every v2 model, on every one of these labels.

## What it means

Daily port calls are Poisson-like (variance/mean 0.95 over all ports, 1.0 at the
busy ones). A simple rule already has a slightly lower error than the oracle that
knows the 4-week average, so more modelling of calls is unlikely to pay. v3
changed the target to the queue of ships waiting for a berth, which has
persistence and means congestion (EXP-01, EXP-03).

## A correction

The first version of this write-up gave only the Ensemble of v2's backtest
(2.404), called it "the deployed default", and concluded that v2 deployed
something worse than its own components. An audit of the documents compared the
scored formula with v2's code and found three things:

* The call forecast that v2's API returned has no momentum, and it has chokepoint
  inputs that the backtest lacks. It is as good as the weekday profile.
* The page did not show that forecast. It showed a score made from it plus
  momentum that does not fade, which is worse than the version first scored here.
* The page opened on the Ensemble and then switched to the winner of v2's weekly
  model comparison, which left the Ensemble out, or to Prophet if there was no
  result. That is why ARIMA is scored too. The repository holds no record of
  which model won.

The decision this experiment supports is unchanged: no version is measurably
better than a rule that needs no model.

## Caveats

* The v2 models were run on 20 ports and 26 origins for runtime reasons. The
  baselines were run on all ports, where the weekday profile is again the best
  baseline.
* PortWatch's calls are themselves an AIS-derived estimate, not an official
  count.
