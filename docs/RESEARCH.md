# Research reports: what was taken from them

## How to read this

The six notes in [research/](research/) were written on 14 December 2026 as
input to the plan, not as decisions. This file goes through their
recommendations one by one and records what the project did with each. The
status is judged against the code on the `v3` branch and the write-ups in
[experiments/](experiments/README.md) as of 22 December 2026, not against what
[PLAN.md](PLAN.md) intends. Rows that share a status and a reason are grouped,
and the first column gives the report's own numbering. Code paths are relative
to `src/dockwise/` unless they start with `frontend/`, `tests/`, `legacy/`,
`.github/` or `data/`.

A seventh note, [07 Live AIS services](research/07-live-ais-services.md), was
added on 22 December. It answers one question (which live feed to use) and
waits for the owner's choice, so it has no rows here.

| Status | Meaning |
|---|---|
| adopted | built, or fixed in an experiment's protocol, as recommended; small changes of method are noted |
| partly adopted | some of it is built, or its aim is met another way |
| deferred | not done and still open; the row says what it waits for |
| rejected | decided against, on evidence the row cites |
| unclear | the repository does not show what was decided |

**State of the project on 22 December 2026.**

* The NOAA AIS backfill for 1 January 2024 to 30 September 2026 is complete,
  and the labels, models and experiments have been run on it (the full
  build). Results quoted below are from the build after the December 2026
  review ([REVIEW.md](REVIEW.md)) unless a row says otherwise.
* No live AIS feed is connected, and nothing is deployed or public. Everything
  runs on one laptop until the owner approves more
  ([ARCHITECTURE.md](ARCHITECTURE.md#where-it-runs)).
* All eight experiments are done. In EXP-05 the four unusual-day detectors
  did not beat a 95th-percentile threshold on the queue: on independent
  2025–26 disruptions they caught fewer, while raising fewer alerts. So the
  threshold is served.

## Summary

| Report | Adopted | Partly adopted | Deferred | Rejected | Unclear | Rows |
|---|---|---|---|---|---|---|
| [01 Competitive landscape](#01-competitive-landscape) | 6 | 8 | 3 | 0 | 0 | 17 |
| [02 Users and use cases](#02-users-and-use-cases) | 2 | 13 | 3 | 1 | 1 | 20 |
| [03 Methods literature](#03-methods-literature) | 18 | 17 | 12 | 0 | 0 | 47 |
| [04 LLMs and NLP](#04-llms-and-nlp) | 7 | 13 | 12 | 0 | 1 | 33 |
| [05 Scope expansion](#05-scope-expansion) | 0 | 4 | 10 | 0 | 0 | 14 |
| [06 Implementation patterns](#06-implementation-patterns) | 4 | 10 | 11 | 0 | 0 | 25 |
| **Total** | **37** | **65** | **51** | **1** | **2** | **156** |

Most of what was adopted is in the measurement, the models and their
evaluation (reports 01, 03 and 04). The deferred rows fall into two groups:
those that wait for a live feed, for money, or for the owner's approval to
deploy or publish, and methods that have not been tried yet.

## 01 Competitive landscape

[research/01-competitive-landscape.md](research/01-competitive-landscape.md):
the numbered recommendations of §6, §5.4, and the positioning, licensing and
budget notes.

| Rec. | Recommendation | Status | Where | Why |
|---|---|---|---|---|
| 1 | Secure the live AIS feed now and archive raw messages from day one; read the provider's terms on derived counts | deferred | no collector in `src/dockwise`; `legacy/backend/AIS/ais_consumer.py` keeps vessels in memory | Needs the owner's provider account (PLAN.md §12). Until then every figure describes the archive date, now 30 September 2026 |
| 2 | Automate the BTS benchmark: pull it in the daily job, keep each pull with `last_updt`, add a "MARAD-comparable" Tuesday-afternoon anchored snapshot | partly adopted | `dockwise ingest bts`, `labels/validate.py`, [EXP-01](experiments/EXP-01-label-validation.md) | All seven series are pulled and compared on demand. Nothing is scheduled, each pull overwrites the last, and the AIS side is a daily mean, not a snapshot |
| 3a | Tag container ships from their calls at container berths, not by length | adopted | `labels/vessels.py`, EXP-01 | Done-when met: the held-out LA-LB bias is +0.1 ships, against +0.9 for cargo ships of 200 m and over |
| 3b | Exclude lay-ups and ships that never berth | partly adopted | `labels/vessels.py`, `labels/port_day.py`, `models/wait_time.py` | A ship must have berthed to be tagged, and the wait models exclude never-berthed calls (EXP-04) or model leaving as its own outcome (EXP-08). A ship that has waited 30 days is idle and leaves the queue count. Ships that never berth are still in the all-cargo headline count |
| 4 | Methods page and definitions crosswalk: UNCTAD wait rule, P50 and P90, `queue_share`, re-entry, minimum dwell, drifting, lay-ups, attribution; version every definition | partly adopted | `frontend/src/pages/MethodsPage.tsx`, `serving/glossary.py`, [ARCHITECTURE.md](ARCHITECTURE.md) | The rules and constants are written down, and the label rules carry one version as a whole (`rules_v3.2`). There is no crosswalk to Kpler, Xeneta or MARAD, and no single definition has a version |
| 5 | Validation scorecard on every official date for all seven series: r, bias, MAE, share within ±2 ships; LA-LB after 16 November 2021 as a known limit | partly adopted | `dockwise labels validate`, EXP-01 | Series, metrics and the LA-LB split are as recommended. All 131 official dates from January 2024 to September 2026 are compared (BTS has no queue counts between 30 September and 18 November 2025); 2021–23 has only the 61 sampled days |
| 6 | Per-port pages meeting table stakes T1–T5 | partly adopted | `frontend/src/pages/PortPage.tsx`, `/api/v3/ports/{port}` | Counts by class, median and P90 waits, status against the port's own year, UN/LOCODE keys and the data date are there. No map of the zones used, no CSV, and continuous history starts in 2024 |
| 7 | Tanker and dry-bulk queues at the shared-anchorage complexes; spot-check against BTS's 4 April 2025 tanker snapshot | partly adopted | `labels/port_day.py` (`waiting_tanker_mean`) | Tankers are counted per port. Bulk carriers cannot be split from other cargo, no complexes are defined, and the spot check is not done |
| 8 | Alerts on percentile breaches and fast rises, with cause hints from weather and PortWatch disruptions | partly adopted | `models/anomaly.py`, `frontend/src/pages/AlertsPage.tsx` | The served flags are percentile breaches, because the fast-rise detectors did not beat them in EXP-05. Each carries the name of any matching known event, PortWatch's included. No weather hints and no way to subscribe |
| 9 | Release forecasts only through the gate; publish the skill table whether or not it passes | adopted | `models/queue_forecast.py`, `/api/v3/models`, [EXP-03](experiments/EXP-03-queue-forecast.md) | The gate is stricter than proposed: per horizon and port-size group, against the best baseline, for the median and the interval separately. At ports whose normal queue is under 3 ships the model is served from day 2, and persistence inside the model's interval on day 1. At larger ports AR(1)'s median is served, inside the model's interval on days 1–12 and with its own on days 13–14. Every horizon is labelled with its method |
| 10 | Reframe per-vessel waits as the expected wait for a ship arriving now, by port and class (P50, P90) | adopted | `models/wait_time.py`, [EXP-04](experiments/EXP-04-wait-time.md) | Gate passed. [EXP-08](experiments/EXP-08-remaining-wait.md) adds an estimate for ships already waiting, as report 02 R10 asks |
| 11 | Grounded advisor: answer only from the published series, cite it and its date, say when data are stale or out of scope | adopted | `advisor/`, [EXP-07](experiments/EXP-07-nlp.md) | Detail under report 04 |
| Positioning | "The open reference series for ships waiting at US ports"; lead with the scorecard and crosswalk, not real-time claims | partly adopted | `serving/service.py` (`_freshness`) | Queue, forecast and wait answers say which date they describe. The tagline is not used and nothing is public |
| §5.4 | Do not compete on global or satellite coverage, vessel ETAs, rates, yard dwell or sub-hourly data | adopted | scope in [ARCHITECTURE.md](ARCHITECTURE.md) | None of these is built |
| Licensing | Do not republish Marine Exchange reports; use the public-domain BTS and NOAA data | adopted | `ingest/bts.py`, `ingest/noaa_ais.py` | No Marine Exchange material is used |
| Licensing | Confirm PortWatch's licence before redistributing; release derived data under a licence such as CC BY 4.0 | deferred | `LICENSE` (MIT, code only) | Nothing is published yet. The port registry and some event names come from PortWatch |
| Budget | One month of the Marine Exchange queue list for an internal LA-LB check | deferred | none | No spending approved |

## 02 Users and use cases

[research/02-users-and-use-cases.md](research/02-users-and-use-cases.md): §4
and §5 (requirements R1–R16 and the design notes).

| Rec. | Recommendation | Status | Where | Why |
|---|---|---|---|---|
| R1 | Daily per-port nowcast by class: ships waiting, at berth, queue share | partly adopted | `labels/port_day.py`, `/api/v3/ports/{port}/queue` | Every port-day row has counts by class. They describe the archive date, not today, until a live feed exists |
| R1 | Use cargo ships of 200 m and over as the container proxy | rejected | `labels/vessels.py`, EXP-01 | Replaced by the container-ship register: on held-out dates it correlates 0.94 with the national BTS count, against 0.71 for the proxy |
| R2 | Median and P90 of completed waits over a trailing window, plus the age of waits still open | partly adopted | `labels/port_day.py`, `/ports/{port}/vessels`, `/ports/{port}/wait-time` | Completed waits have a daily mean and P90 (the API serves the mean). Open waits show hours waited per ship and a median per port. No trailing-window median |
| R3 | Compare with normal: percentile over the trailing two years, the same week last year, and a stated threshold for a queue | partly adopted | `serving/snapshot.py`, `serving/glossary.py` | Status uses the 75th and 90th percentiles of the last 365 days. No same-week-last-year comparison |
| R4 | Freshness and provenance on every number; the quarterly backfill lands as versioned revisions with a changelog | partly adopted | `serving/service.py` (`_freshness`), `serving/snapshot.py` | Data date, age and source are on every data response except `/models`, and five snapshots are kept. No revision status or changelog |
| R5 | Coverage flags: queue beyond shore range, shared anchorage, inexact container proxy | partly adopted | `serving/glossary.py` (`limitations`), EXP-01 | The seven ports the archive does not cover have no figures instead of zeros, and their answers say why. The other limits are method notes the advisor can quote, not flags on a port, page or row |
| R6 | Public methods and validation page with failures and version history; a threshold change re-runs history | partly adopted | `frontend/src/pages/MethodsPage.tsx`, `dockwise labels rebuild` | The page shows the BTS comparison and the model cards, and history can be rebuilt. No version history, and it is not public |
| R7 | Open data: CSV or Parquet from 2015, read-only JSON API, schema, stable port IDs, citation text, licence | partly adopted | `api/app.py` (OpenAPI at `/docs`) | Local JSON API with slugs and UN/LOCODEs. No downloads, citation or data licence |
| R8 | Forecasts only for port and horizon pairs that pass the gate, with 80% and 95% intervals and published skill per port | partly adopted | `models/queue_forecast.py`, `serving/service.py`, EXP-03 | The gate is per horizon and port-size group, not per port; cells that fail serve the best baseline. The forecast names the method of each run of horizons and shows the backtest accuracy of the port's size group. Intervals are 80% only |
| R9 | Alerts by email, RSS or webhook on tier crossings, build-ups, collapsing arrivals and disruption events, with a published false-alarm rate | partly adopted | `models/anomaly.py`, `frontend/src/pages/AlertsPage.tsx`, EXP-05 | Detectors for build-ups and collapses in berth activity were built but did not beat a 95th-percentile threshold, which is served. EXP-05 publishes its alert rate: 3.65 alert episodes per port-year outside listed events, and 7.7% of episodes inside an event window. Flags are listed, not sent |
| R10 | Wait estimate per vessel by IMO or MMSI, with an interval and a published error in hours | partly adopted | `models/remaining_wait.py`, `/ports/{port}/vessels`, EXP-08 | Each ship waiting in the last observed hour gets hours waited and P(berth within 24 h); one that has waited over 14 days, is waiting again after a berth on the same visit, or is at a port the model does not cover gets a reason instead of a chance. No lookup by IMO or MMSI; scored by log loss and Brier, not hours |
| R11 | Weekly digest and embeddable charts | deferred | none | Nothing is public yet |
| R12 | Grounded advisor: rows from tool calls, port and date cited, coverage flags repeated, unanswerable questions declined | adopted | `advisor/`, EXP-07 | On the blind run 3 it refused all 4 out-of-scope questions, stated the data date in all 21 answers that needed it, and passed every check on 36 of 40 questions; the 4 failures were intent errors. Run 4, on the code after the review, also passed 36 of 40, but was not blind |
| R13–R16 | Emissions at anchor; cost-of-waiting calculator; tanker and grain commodity views; landside context as links | deferred | none | Not started. Tanker counts per port exist for R15 |
| §4 | Serve small and mid-size importers, journalists and agencies, and macro and commodity analysts first | unclear | none | No document records a choice of target users |
| §5.2 | Lead with waits; pair each number with its normal range; report complexes; plot BTS on the same chart | partly adopted | `serving/service.py`, `frontend/src/pages/` | Normal ranges are shown. BTS is plotted on the Methods page only, pages lead with counts, and there are no complexes |
| §5.3 | Horizons of 1, 3, 7 and 14 days | adopted | `/ports/{port}/forecast`, `advisor/offline.py` | Forecasts cover 1–14 days, and answers quote 1, 3, 7 and 14 |
| §5.4–§5.5 | Alerts and explanations say what changed, against what normal, how sure, and what the data cannot see; forecasts show drivers and skill | partly adopted | `models/anomaly.py` (`explain`), `/ports/{port}/forecast` | Flags state the observed and expected values; forecasts carry their backtest accuracy. No drivers and no digest |
| §5.6 | Read-only API with JSON and CSV, versioned schema, rate limits and attribution; derived aggregates only | partly adopted | `api/app.py` | Read-only JSON under `/api/v3`. No CSV, rate limits or attribution, and `/vessels` serves per-ship positions |
| §5.7 | Publish once a day at a fixed time; forecasts daily; quarterly backfill with revision notes | deferred | `dockwise serve publish` | Publishing is manual and local |

## 03 Methods literature

[research/03-methods-literature.md](research/03-methods-literature.md):
"Recommendations for this project", R0–R7. Each R0 item is merged with the
section that details it.

| Rec. | Recommendation | Status | Where | Why |
|---|---|---|---|---|
| R0.1, R1 | Baselines: persistence, seasonal naive, 7- and 28-day means, weekday profile, AR(1) toward the trailing mean | adopted | `models/queue_forecast.py` (`BASELINES`), EXP-03 | AR(1) is the best baseline at every horizon over all ports, and its median is served at ports whose normal queue is 3 ships or more. At smaller ports persistence is best on day 1, and is served there. No 28-day-mean or weekday-profile baseline |
| R0.1, R1 | Stock-flow queue balance: negative-binomial arrivals, capacity-limited berthing, Monte Carlo quantiles, scenarios | partly adopted | `queue_balance` in `models/queue_forecast.py`, EXP-03 | Built as a decay rate from wait lengths (Little's law and the remaining wait), within 1.6% of AR(1)'s MAE at every horizon. No simulation, so no scenarios |
| R0.2 | Validate on a container-only series on all overlapping dates, with bias and MAE | adopted | `labels/vessels.py`, `labels/validate.py`, EXP-01 | Done on the full build: 131 held-out dates, seven series; national bias +1.3 ships, r 0.94 |
| R0.3, R6.12 | Backfill training history to 2021–23 or earlier | partly adopted | `dockwise ingest noaa-ais` | January 2024 to September 2026 is complete. 2021–23 has only the sampled days used to set the label rules |
| R0.4, R2 | Model waiting time as survival, with censoring and competing outcomes | adopted | `models/remaining_wait.py`, EXP-08 | Detail in the R2 rows |
| R0.5, R3.5 | Build an independent event table; PortWatch's list is for comparison only | adopted | `models/data/port_disruptions.json`, `models/anomaly.py` (`independent_events`), EXP-05 | 112 events from January 2024 to September 2026, corrected after the review audited their sources. They are dated from USCG notices, NHC advisories, pilot logs, port and union statements and the trade press, never from AIS. PortWatch's list and the six curated 2024 events are kept for comparison. Only at Sabine-Neches (with a gap from May to November 2025) and Lake Charles, which have pilot logs, is every fog and wind closure above a set length listed; shorter ones are left out everywhere |
| R0.6 | Pilot a learned next-berth attribution against the gravity score | deferred | `labels/reference.py` | The gravity rule still assigns waits; ships at a berth go to the nearest port. The wait-time model uses the berth the ship reached instead (`port_final`), and the remaining-wait model the attributed port, the only one known while a ship waits |
| R0.6 | Start logging the live feed now, for ETA and destination features | deferred | none | No live feed |
| R1 step 0 | Fix the target and protocol: container-only and all-cargo series, complexes, daily mean and fixed-hour snapshot, features as of the origin | partly adopted | `models/features.py`, `tests/test_models.py` | Features use only the past (tested). The target is the all-cargo-and-tanker daily mean; no container-only target, complexes or snapshot |
| R1 | Count models: negative-binomial GLM or INGARCH, damped ETS | deferred | none | Not tried. The hybrid interval and the per-port-size gate EXP-03 proposed are built; count models would be new baselines in the next round |
| R1 | One pooled gradient-boosted model with 0.1, 0.5 and 0.9 quantiles, horizon as a feature, scaled target | adopted | `models/queue_forecast.py`, EXP-03 | scikit-learn's histogram GBM stands in for LightGBM, and the target is the log change from today. Served on days 2–14 at ports whose normal queue is under 3 ships, where its MAE is 3.8% to 5.0% better than AR(1)'s; on day 1 it does not beat persistence. At larger ports its median loses, and its interval is served around AR(1)'s median on days 1–12 |
| R1 | Zero-shot foundation models; median ensemble; DeepAR, TFT or GNN | deferred | none | Not tried. The deep models were conditional on cross-port features helping, which is untested |
| R1 | Calibration: ACI or AgACI; 80% and 95% coverage; weighted interval score; Brier of P(queue ≥ tier) | partly adopted | `models/queue_forecast.py`, EXP-03 | Conformalised quantile regression per horizon, with 80% coverage and width reported. Intervals are compared by their pinball loss at 0.1 and 0.9 (an interval score); the hybrid interval is gated on it. No 95% interval or tier Brier |
| R2 | Framing: waits as the unit, right-censoring, competing outcomes; total wait at arrival and remaining wait for ships waiting | adopted | `models/wait_time.py`, `models/remaining_wait.py`, EXP-04, EXP-08 | Both products are built. Leaving without a berth (20% of waits) is a competing outcome |
| R2 | Kaplan–Meier or Aalen–Johansen baseline by port, class and bin | adopted | `models/remaining_wait.py` (`LifeTable`) | Bands of hours waited replace queue-length bins, shrunk toward class-wide hazards |
| R2 | Discrete-time hazard on 6-hour intervals with time-varying covariates, multinomial for competing risks | adopted | `models/remaining_wait.py`, EXP-08 | Gate passed on the full build: log loss 2.9–3.3% below the life table. Queue position adds less than 0.1%; the third of the gain first credited to it was a leak, now fixed. No weather or port-event covariates |
| R2 | XGBoost AFT, random survival forests, conformal survival lower bounds | deferred | none | Not tried |
| R2 | Censored quantile regression where a P90 is the product | partly adopted | `models/wait_time.py` (`resolved`), EXP-04 | Plain quantile regression, trained only on resolved calls. On the development build that rule kept 90% of waits under the P90 without look-ahead; on the full build 91.5% are under it (EXP-04) |
| R2 | Evaluation: Uno's C, time-dependent AUC, integrated Brier, D-calibration, censoring-adjusted coverage, per port, rolling origins | partly adopted | EXP-08 | Interval log loss, landmark Brier and reliability are computed. The C-index and integrated Brier score are listed as still to do; one split, pooled across ports |
| R2 | Report container ships apart from tankers and bulk | partly adopted | `models/wait_time.py` (grid by class) | Cargo and tanker estimates are separate; container ships are not split out of cargo |
| R3.1 | Signals per port and class: arrivals, berthings, at-berth hours, waiting, departures, an all-traffic control | partly adopted | `models/anomaly.py` | Ships waiting and at berth, per port only. Ingest keeps only cargo ships and tankers, so there is no all-traffic control |
| R3.2 | Robust weekday-plus-trend baseline on 8–12 weeks, robust residuals | partly adopted | `models/anomaly.py` | Median and MAD of the previous 56 days; no weekday or trend term |
| R3.3 | Detectors: at least 20% below baseline for 2 days; below the 5th percentile of a predictive distribution | partly adopted | `berth_activity_drop` in `models/anomaly.py` | The drop rule uses half the 28-day median, set from the alert rate on quiet days. No predictive-distribution rule |
| R3.3 | CUSUM on residuals | adopted | `sustained_build_up`, `berth_activity_decline` in `models/anomaly.py` | Two one-sided CUSUMs, k = 1, h = 10 |
| R3.3 | BOCPD online; PELT to label start and end dates | deferred | none | Not tried |
| R3.4 | Interpretation layer: strike, closure, demand shock, weather, coverage outage | partly adopted | `models/anomaly.py` (`explain`, `attach_events`) | Each flag has a kind, a sentence and any matching known event. No rules across signals |
| R3.6 | Score per event: recall within a window, delay, alarm precision, false alarms per port-year, no point adjustment | adopted | `models/anomaly.py` (`evaluate`), EXP-05 | Window of −2 to +7 days; precision is a lower bound; no VUS-PR. On the 2025–26 test the detectors caught 31.2% of event-port pairs at 2.12 alert episodes per port-year outside events, the threshold 44.0% at 3.65 |
| R3.7 | Freeze thresholds on 2024 and test on 2025; per-event table with exact binomial intervals | adopted | `models/anomaly.py` (`evaluate`, `gate`, `event_table`), `evaluation/metrics.py` (`exact_binomial_ci`), EXP-05 | Thresholds set on January–May 2024; the test runs from January 2025 to September 2026, with Clopper-Pearson intervals and a per-event table. A gate added after the first run serves the threshold, because the detectors did not catch more |
| R4 | Features: current queue and trend, service capacity, vessel mix and size | adopted | `models/features.py`, `models/wait_time.py`, `models/remaining_wait.py` | In the feature sets. For the queue forecast every candidate set scored within 0.002 of pinball loss; a lean set without port identity was chosen |
| R4 | Calendar: weekday, US holidays, month | partly adopted | `models/features.py` | The queue forecast uses the target day's weekday and two day-of-year terms, the wait-time model the weekday and month. No holidays |
| R4 | Arrivals from approach zones now; declared ETA and destination later | deferred | none | No approach-zone feature; ETA and destination need the live feed |
| R4 | Weather, surge and NHC advisories; tide and draft windows | deferred | none | No weather or tide data is ingested |
| R4 | Neighbouring ports and chokepoints, only if an ablation shows skill | deferred | `ingest/portwatch.py` | Chokepoints gave no measurable gain in v2's port-call models ([EXP-02](experiments/EXP-02-v2-vs-baselines.md#results)); neither has been tried on the queue |
| R4 | Schedule reliability: skip unless a free proxy helps | adopted | none | Not used |
| R5 | If only the busiest ports pass the gate, report that; do not loosen the gate | adopted | EXP-03 | The opposite happened: the model passes at small ports, from day 2, and fails at the busiest. The report says so, the gate is split by port size rather than loosened, and its choices are scored on later refit windows |
| R6.1 | Get at least one non-AIS check | partly adopted | EXP-01 | BTS's LA-LB awaiting count comes from the Marine Exchange queue. CBP entrances and terminal line-ups are not used |
| R6.2 | Mark structural breaks such as LA-LB in November 2021; label outputs as the visible queue | partly adopted | EXP-01, `serving/glossary.py` | The break is reported on its own and the limit is in the method notes. Outputs are not labelled |
| R6.3 | Run the archive and the live feed side by side before switching | deferred | none | No live feed |
| R6.4 | Avoid leakage: publication lag, labels that use the eventual berth, future tier thresholds, tuning on test origins | partly adopted | EXP-03, EXP-04, EXP-08 | Status uses only past days, training is censored at the cutoff, and changes made after test results are disclosed. Labels using the eventual berth: the remaining-wait model now charges waits to the attributed port (its log loss at serving time is 6.9–7.5% lower than when trained on berth ports, EXP-08) and the wait-time model counts arrivals at the port known on arrival (EXP-04). The review found one more leak, in the remaining-wait model's queue count, and it is fixed. Publication lag is not simulated: backtests assume a live feed |
| R6.5 | Report container and non-container waits apart; commercial waiting is not congestion | partly adopted | EXP-01, EXP-08 | The container count is served next to all cargo, and leaving without a berth is its own outcome. The wait models are not split |
| R6.6 | Report complexes where anchorages are shared; carry the attribution uncertainty | deferred | none | No complexes are defined |
| R6.7 | Low counts: never MAPE; prefer probabilistic scores; report per port | adopted | `evaluation/metrics.py`, EXP-03 | MAPE is excluded by design; pinball, Brier and log loss are used; wins per port and by port size are reported |
| R6.8 | Pre-register primary horizons and metrics; DM or HLN tests; origin-block bootstrap | partly adopted | `evaluation/metrics.py` (`block_bootstrap_ci`) | The bootstrap resamples circular blocks of 28 consecutive origins or days. Nothing was formally pre-registered: EXP-05's gate was written after its first run, and the review revised scoring rules after the first results. No DM or HLN tests |
| R6.9 | Validate the thresholds tuned on Savannah at other ports and coasts | adopted | EXP-01 | All seven BTS series, on held-out dates. EXP-06 halves and doubles each threshold. The port radius matters most for the BTS check: 30 nm loses 17% of all waiting ships and nearly all of Savannah's container queue. The 100 m length limit matters most for the counts of all ships: ships at berth rise 22% at 50 m and fall 55% at 200 m. No other change moves those counts by more than about 4% |
| R6.10 | Do not mistake coverage outages for closures | adopted | `labels/port_day.py` (`hour_coverage`) | Hours carrying less than half the median hour's vessel-hours are feed gaps; daily means are taken over the other hours, and `hours_observed` counts them. Sixteen days had such gaps, the worst 2024-11-17 and 2026-06-04 |
| R7 | Ground truth already available: BTS awaiting and anchored series; PortWatch events for comparison | adopted | `ingest/bts.py`, `models/anomaly.py` | Both feed EXP-01 and the anomaly scoring |
| R7 | Other datasets: BTS capacity and dwell, CBP entrances, USACE statistics and LPMS, CPPI, UNCTAD, GFW, CyPort, Verschuur, MarTREC, NHC and USCG timing | deferred | none | Not ingested; the curated event dates come from public reporting |

## 04 LLMs and NLP

[research/04-llm-nlp-maritime.md](research/04-llm-nlp-maritime.md): executive
summary, §6 (recommended advisor architecture) and §7 (evaluation plan).

| Rec. | Recommendation | Status | Where | Why |
|---|---|---|---|---|
| Exec 3 | Code computes the numbers; the model only routes, extracts or narrates | adopted | `advisor/agent.py`, `advisor/offline.py` | A template answer is always drafted, and no model is called unless one is configured |
| Exec 6, §3.1 | Fixed, typed tools over the dashboard's tables; no text-to-SQL; no retrieval for numbers | adopted | `advisor/tools.py` over `serving/service.py` | The ten tools call the same functions as the API |
| Exec 4, §6.6 | Change the Groq default from the retired `llama-3.3-70b-versatile` | adopted | `advisor/providers.py` | The default is now `openai/gpt-oss-120b`. `legacy/backend/` still hard-codes the old model in three files |
| §6.5 step 1 | Check whether the deployed advisor has been failing silently since 16 August 2026 | unclear | none | Nothing in the repository records such a check |
| §6.6 | Default the Anthropic provider to Haiku 5.5 and let the tests decide | deferred | `advisor/providers.py` | The default is still `claude-opus-5-5`, following the guidance current when the provider was written to default to the most capable model; `DOCKWISE_LLM_MODEL` overrides it. The comparison the report asks for needs a paid run, which waits for an API key and a spending decision |
| §6.6 | Leave `tool_choice` out for Ollama, or use its native tool calling | deferred | `advisor/providers.py` | Still sent as `auto`; never run against a live Ollama |
| §6.6, §3.2 | Bind each number to an evidence field and check its port | partly adopted | `advisor/grounding.py`, EXP-07 | The unit rule ties a number to a field of the same kind. It removed up to 52% of the collisions on the development snapshot, 9–38% in run 3 and 6–29% in run 4, after the review. No field or port binding |
| §6.6, §6.3 | Check numbers written as words, ranges and dates | deferred | `advisor/grounding.py` | Only digits are checked, and dates are skipped; the prompt asks for digits |
| §6.6 | Accept a number from the question only when the answer attributes it to the user | deferred | `advisor/grounding.py` | Numbers in the question still count as support, so a false premise can pass |
| Exec 8, §2.1 | Match AIS destinations to UN/LOCODE with rules, aliases and edit distance; abstain when unsure | partly adopted | `nlp/ports.py`, EXP-07 | Built for questions: F1 0.934 on the first blind run and 0.981 on the second, ambiguity reported instead of guessed (2 of 3 names on the second). There are no destination strings to parse until a live feed exists |
| Exec 8, §2.3 | Parse NWS and USCG notices | deferred | none | Not ingested |
| Exec 8, §2.2 | Do not feed raw GDELT news to the advisor | adopted | none | No news text is used |
| Exec 9, §6.5 step 2 | Start archiving NWS alerts, NAVCEN port status and AIS destination and ETA strings now | deferred | none | Not started. The NWS API keeps 7 days, so that history is being lost |
| §6.1 [1] | Guard: per-IP rate limit, length cap, daily spend cap | partly adopted | `api/app.py` (`ChatRequest`) | Questions are capped at 2,000 characters. No rate limit or spend cap |
| §6.1 [2] | Router: ports and rules first, an LLM intent classifier when unclear, a refusal template | partly adopted | `nlp/intent.py`, `advisor/agent.py` | TF-IDF and logistic regression with keyword and guard rules, no LLM; when neither is sure, the advisor asks. Intent accuracy 0.848 on the second blind set; refusals passed 4 of 4 there |
| §6.1 [3] | A fixed tool plan per intent; the model only fills in arguments | partly adopted | `advisor/agent.py`, `advisor/offline.py` | The template route follows a fixed plan; the model route may call any tool |
| §6.1 [4] | Tools for alerts, vessel waits, coverage and method notes | partly adopted | `advisor/tools.py` | `get_anomalies` returns the flagged periods and `list_ports` the ports covered, and method notes are a glossary search. Ships already waiting are summarised in `get_wait_estimate`, not listed. No tool for weather or Coast Guard alerts, which are not ingested |
| §6.2 | Evidence envelopes: id, values with units, `as_of`, source, status | partly adopted | `serving/service.py` (`_freshness`), `advisor/tools.py` | Most results carry the data date and a source note, and errors come back as data. No ids, units or ok/stale/no-coverage status |
| §6.1 [5], §6.2 | The model returns JSON claims with evidence ids and placeholders | deferred | none | The model writes text, which the number check then tests ([ARCHITECTURE.md](ARCHITECTURE.md#advisor)) |
| §6.3 rule 2 | Every port and vessel named must occur in the evidence | deferred | none | Not checked |
| §6.3 rules 3–4, §6.4 | Code inserts the caveats; a forecast always comes with its interval | partly adopted | `advisor/offline.py`, `advisor/agent.py` (`SYSTEM_PROMPT`) | Templates do both. For a model answer the prompt asks, and nothing checks |
| §6.3 rule 5 | No routing instructions, and no causal verbs without a tool that gives the cause | deferred | none | Not implemented |
| §6.3 rule 6 | One repair round, then the template | adopted | `advisor/agent.py` | The fallback reason is returned with the answer |
| §6.1 [9] | Log question, intent, tools, check result, latency and tokens, kept 30 days | deferred | none | Only provider and tool errors are logged |
| §6.4 | Privacy: a provider that does not train on inputs, short retention, no personal data in prompts | partly adopted | `advisor/agent.py` | Memory is per session and nothing is stored. No provider has been chosen |
| §6.5 step 3 | Build the envelopes, the check, the templates and seeded-error tests before writing prompts | adopted | `advisor/grounding.py`, `advisor/offline.py`, EXP-07 | Done, apart from the envelope fields above |
| §6.5 step 4, §7.1 | A 50-question first test set, 200 before launch, nine categories and paraphrase groups | partly adopted | `tests/data/nlp_eval*`, EXP-07 | 60 and 40 advisor questions, written blind by separate agents, each run once before anyone looked at its errors. No paraphrase groups |
| §7.1 | Four frozen fixtures (ordinary, congested, hurricane, outage) with gold labels computed by code | deferred | `tests/conftest.py` | Tests use one synthetic four-port snapshot; EXP-07 used the development snapshot (runs 1 and 2) and the full build before the review (run 3) and after it (run 4), with hand-written labels |
| §7.1 | A seeded-error suite of at least 200 answers, with untouched answers as controls | adopted | EXP-07 | 316 perturbed answers on the development snapshot, 300 in run 3 and 304 in run 4, a rounding control and invented sentences |
| Exec 10, §7.2 | Release gates: no unverified numbers, all seeded errors caught, ≤2% false alarms, ≥95% tool choice and refusals, ≥90% key facts | partly adopted | EXP-07 | Model answers must pass the check, and no correct answer was flagged. 80–92% of seeded errors are caught on the development snapshot, 75–88% in run 3 and 78–89% in run 4 (the misses equal other evidence values); key facts are not measured; no gate is adopted |
| §7.3 | No paid calls in CI: replay recorded outputs, run a local model nightly | partly adopted | `tests/test_advisor.py`, `.github/workflows/ci.yml` | The provider loops are tested against scripted responses. No nightly local-model run |
| §7.4 | Wilson intervals, release-to-release comparison, versioned test set, published verification rate | partly adopted | EXP-07, [experiments/results/](experiments/results/) | Bootstrap intervals; runs 1, 2 and 4 compared on the first set and runs 3 and 4 on the second, with frozen reports. Nothing published |
| §6.5 step 5, §7.3 | Choose the model by running the tests on a local and a hosted candidate; read 30 transcripts per release | deferred | EXP-07 §10 | Needs an API key and a spending decision by the owner |

## 05 Scope expansion

[research/05-scope-expansion.md](research/05-scope-expansion.md): executive
summary, §2.5 and the §5 roadmap.

| Rec. | Recommendation | Status | Where | Why |
|---|---|---|---|---|
| Exec 1, §2.5 | Secure the US live feed first; get Open Waters' written answer on AISHub after 1 January 2027; price one receiver | partly adopted | [research note 07](research/07-live-ais-services.md) | Answered on 17 December: Open Waters loses AISHub and aisstream on 1 January 2027. A receiver has been priced; whether to install one is the owner's decision (PLAN.md §12) |
| #1 | Disruption alerts with subscriptions: queue above the 80th percentile, USCG port status, NWS marine warnings, NHC cone; archive status changes | deferred | `models/anomaly.py` | Queue flags and a percentile status exist (report 02 R9). No federal notices, archive or subscriptions |
| #2 | Read-only public API and CSV or RSS of derived metrics | partly adopted | `api/app.py` | A JSON API on localhost only; no CSV or RSS |
| #3 | Carbon-at-anchor estimates by the EPA method, with low, central and high values | deferred | none | The waiting hours exist; no emissions code |
| #4 | Nordic pilot: test the classifier on Danish and Finnish data against official port calls | deferred | none | Not started |
| #5 | Expected arrivals into the queue over the next 24–72 hours | deferred | none | Needs 3–6 months of archived live data |
| #6 | Time-to-berth and berth-window prediction | partly adopted | `models/remaining_wait.py`, EXP-08 | P(berth within 6–48 h) for ships already waiting, from NOAA history. No berth windows and no outside check |
| #7 | Scenario simulator for strikes and closures | deferred | none | Needs a stock-flow model; `queue_balance` is only a decay rate |
| #8 | Chokepoint context: Panama, Suez and Bab el-Mandeb | deferred | `ingest/portwatch.py` | Not shown and not a model input; only the v2 comparison (EXP-02) reads the series |
| #9–#11 | Landside context; inland lock queues; Canada's west coast | deferred | none | Not started |
| #12–#13 | Offshore queue visibility for US ports; global coverage | deferred | none | Needs satellite AIS or paid tiers. The offshore blind spot is stated in EXP-01 and the method notes |
| #14 | Advisor over the new tables | deferred | `advisor/tools.py` | The weather and Coast Guard alert, emissions and scenario tables do not exist |
| Exec 10 | Publish derived aggregates only; carry attribution; keep non-commercial sources out of anything sold | partly adopted | `serving/service.py` (`vessels`), `frontend/src/components/maps/` | Only free sources are used and nothing is public. But `/vessels` and the maps show per-ship positions, which the rule bars: NOAA's public-domain terms allow it, a live feed's may not |
| §5 funding | Commercial live-AIS rights, receivers, satellite AIS, Open-Meteo's commercial plan, ACP or IMF permission, a GFW licence | deferred | none | No spending or commercial use is approved |

## 06 Implementation patterns

[research/06-implementation-patterns.md](research/06-implementation-patterns.md):
executive summary and the practices of §8 (numbered 1–61).

| Rec. | Recommendation | Status | Where | Why |
|---|---|---|---|---|
| Exec 1 | Batch first; streaming only where the product is the live feed | adopted | `cli.py` | Every stage is a `dockwise` command over files |
| Exec 7, #22 | Parquet as the only interchange format; DuckDB in memory, no shared `.duckdb` files | adopted | `ingest/noaa_ais.py`, `labels/states.py`, `labels/episodes.py` | DuckDB connections are in memory, and every output is Parquet |
| #24 | Partition by date only; sort inside files | adopted | `data/interim/*/date=YYYY-MM-DD.parquet` | One file per day |
| #21 | Pin DuckDB to a minor series; `uv sync --locked`; record the version in each run manifest | partly adopted | `uv.lock`, `.github/workflows/ci.yml` | The lockfile pins it and CI installs with `--frozen`. `pyproject.toml` allows any `duckdb>=1.1`, and no manifest records versions |
| #27 | Run the NOAA backfill on a laptop; upload only the filtered outputs | partly adopted | `dockwise ingest noaa-ais` | 2024 to September 2026 ran locally, and raw files are deleted after reduction. Nothing is uploaded |
| Exec 9, #33 | A run manifest for every job | partly adopted | `models/common.py` (`card.json`), `serving/snapshot.py` (`manifest.json`) | Model runs and snapshots record what they used; ingest and label jobs do not |
| #34 | Vintage stamps on every revisable input and label | partly adopted | `ingest/portwatch.py` | PortWatch pulls are kept as vintages. BTS pulls overwrite, and labels are rebuilt in place |
| #37 | An automated weekly gate, port by port, against naive baselines and the champion | partly adopted | each model's `card.json` | Every model run writes its gate decision, per horizon and port-size group for the queue forecast. It is not scheduled, and it is not per port |
| #38 | SQL assertions and Pandera schemas that fail the job | partly adopted | `ingest/bts.py`, `ingest/portwatch.py` | Empty pulls raise; there are no schema checks |
| #42 | The API reads precomputed tables only | adopted | `serving/snapshot.py`, `api/app.py` | It reads one frozen snapshot |
| #43 | Version in the path, with a written deprecation window | partly adopted | `api/app.py` (`/api/v3`) | Versioned path; no deprecation policy |
| #46 | `as_of`, `source`, `label_version` and `complete` on every row | partly adopted | `serving/service.py` | Most responses carry a freshness block. No label version or completeness flag |
| #49 | Four or five typed, read-only LLM tools that share the REST functions; units, `as_of` and caveats in results; validation, rate limits, token caps, call logs | partly adopted | `advisor/tools.py`, `advisor/providers.py` | Ten typed tools over `serving/service.py`, most results dated, arguments checked against each tool's schema and errors returned as data; tool loops stop after 6 steps. No units, rate limits or call logs |
| #1–#12 | Collector, planned on Open Waters `/v1` (the source is now open, see [note 07](research/07-live-ais-services.md)): a minimal receive loop, jittered backoff, silence watchdog, session log, two timestamps, idempotent uploads, one process per token | deferred | none | No live feed. The legacy consumer has not been rewritten |
| #13–#19 | Live processing: NOAA's grain with a `source` column, trailing rebuilds, dedup, static joins, coverage flags, live checked against NOAA, hysteresis | deferred | `labels/episodes.py` | Waits for the collector. Episodes have gap and jump rules but no separate enter and exit thresholds |
| #20, #23 | DuckDB's spatial join; `geometry_always_xy` | deferred | `labels/reference.py` | Geometry uses shapely and a BallTree, not DuckDB GEOMETRY |
| #25–#26, #29 | Supabase as a projection rebuilt from Parquet; connection poolers; monthly partitions | deferred | [PLAN.md](PLAN.md) §8, [ARCHITECTURE.md](ARCHITECTURE.md#where-it-runs) | There is no database: the API serves a Parquet snapshot, which is also what would be copied to object storage. A database projection waits for a hosting decision and for features that need one (accounts, saved alerts) |
| #28, #30–#32 | Monthly compaction; R2 lifecycle rule; GeoParquet; DuckLake | deferred | none | No object storage yet |
| #35 | Production schedules on Cloud Scheduler; GitHub Actions for CI | partly adopted | `.github/workflows/ci.yml` | CI runs lint, tests and the frontend build. There is no production schedule |
| #36 | Champion and challenger aliases, the challenger scored in shadow | deferred | none | No daily scoring job yet |
| #39–#41 | MLflow, DVC or lakeFS, Evidently | deferred | none | Marked "later" in the report; model cards suffice |
| #44–#45 | ETags and Cache-Control; page tokens on list endpoints | deferred | `api/app.py` | Local use only so far |
| #47 | Public products as aggregates: no AISHub, volunteer or aisstream positions; attribution strings | deferred | `serving/service.py` (`vessels`) | Nothing is public. `/vessels` serves NOAA per-ship positions, to review before any launch |
| #48, #50–#52 | GeoJSON layers; PMTiles; H3 grids; an MCP server | deferred | none | Not needed for local use |
| #53–#61 | Cloud Scheduler triggers, healthchecks, a $10 budget alert, instance caps, JSON logs, Sentry, UptimeRobot, spend caps, an own receiver | deferred | none | Nothing is deployed until the owner approves it |

## Most important deferred items

1. **A live AIS feed** (01 #1; 03 R0.6, R6.3; 05 exec 1; 06 #1–#19). Needs the
   owner to choose a source from
   [research note 07](research/07-live-ais-services.md); the best free one
   needs a receiver near a busy port. Then a collector built to report 06 §8, a period of live
   and NOAA labels side by side, and a check of live counts against NOAA
   before any live number is shown. It is the only route to today's queue,
   inbound ships, destinations and ETAs.
2. **The next model round, on refit windows after September 2026** (03 R1;
   EXP-03, EXP-08). A gate that pools neighbouring horizons, count-model
   baselines, and arrival information for the large ports, where AR(1)'s
   median still wins. Deciding these on the current test windows would spend
   them.
3. **An hourly closure signal** (03 R3.1, R3.3; EXP-05). Most 2025–26
   disruptions were fog and short storm closures that a daily mean barely
   moves for. Hourly arrivals at the pilot station and ships slowing offshore
   could see them; Sabine-Neches and Lake Charles, which have pilot logs, are
   where to score it first. The detectors are retested through
   the same gate on the October–December 2026 AIS release.
4. **Survival scoring and recalibration** (03 R2, EXP-08). Uno's C, the
   integrated Brier score over 6–48 hours and D-calibration, plus isotonic
   recalibration of P(berth within 24 h), which runs 0.8–2.4 points low
   between 0.1 and 0.6, is right between 0.6 and 0.7, and runs about 4 points
   high between 0.7 and 0.9 (2% of forecasts). Code only, in
   `models/remaining_wait.py`; no new data.
5. **Advisor hardening before any provider is switched on** (04 §6.1 [1], §6.3,
   §6.6). A per-IP rate limit and spend cap, port- and field-bound number
   checks, the false-premise rule and logs. Then a provider run against
   report 04's §7.2 gates, which needs an API key and a spending decision.
6. **Open data and a public scorecard** (01 #4–#6; 02 R6–R7; 05 #2). CSV
   downloads, a data licence and citation text, a definitions crosswalk and a
   confirmed PortWatch licence. Needs the owner's approval to publish.
7. **Weather, notices and port complexes** (03 R4, R6.6; 04 §6.5 step 2;
   05 #1). NWS alerts must be archived as they are issued, because the API
   keeps 7 days. Complexes need a definition in `ports/registry.py` and a rule
   for charging waits to them.
8. **The 2021–23 backfill** (03 R0.3; 01 #5). The congested years, for training
   and for the full BTS scorecard. Needs another `dockwise ingest noaa-ais`
   run over those years.
