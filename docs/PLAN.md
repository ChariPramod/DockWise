# DockWise v3: audit, evidence and plan

Written 10 December 2026 and brought up to date on 22 December 2026. The work is
on the `v3` branch of a local repository with no remote. It is committed, but
nothing has been pushed, deployed or made public, and nothing will be until
the owner approves it (section 12).

Sections 2 to 4 are the audit of v2 as written on 10 December. Sections 5 to 11
describe v3 as it is now. Where a measurement changed the plan, the section
says what changed and why. The design in detail is in
[ARCHITECTURE.md](ARCHITECTURE.md), the measurements in
[experiments/](experiments/README.md), and what was taken from the six
research notes in [RESEARCH.md](RESEARCH.md).

Every number below marked *measured* was produced by code in this repository and
can be reproduced with the commands in [Appendix A](#appendix-a-reproduce-everything).
Hosting prices and third-party terms were researched in December 2026 and should
be re-checked before money is committed.

---

## 1. The short version

1. **v2 does not measure congestion.** Its "congestion score" is how many ships
   *arrived* at a port compared with what a model expected. Arrivals are demand.
   Congestion is ships that cannot get a berth and have to wait.
2. **v2's forecasting models add nothing over a simple weekday rule.** On the 20
   busiest ports, the best of them ties with that rule. The version behind the
   score v2's page showed has an 11% larger error than the rule, because it
   carries the last three days' change forward (*measured*).
3. **The reported accuracy does not survive a baseline.** Scored exactly the way
   v2 scored itself, the Ensemble gets 65.6% of tiers right. Answering "MEDIUM"
   every time gets 66.4% (*measured*).
4. **The reason is the data, not the modelling.** Daily port calls behave like
   random arrivals around a slowly moving average. The best models are already
   at about the error that pure chance would leave. There is little daily signal
   left to find.
5. **Real congestion can be measured, for free.** From NOAA's public AIS archive
   v3 counts the ships waiting at each US port, hour by hour. On 131 dates from
   January 2024 to September 2026 whose official counts set no rule, its count
   of container ships awaiting a berth tracks the official US DOT national
   count with a correlation of **0.94** and a bias of +1.3 ships, and
   Savannah's with a correlation of **0.95** and a bias of +0.2 (*measured*,
   [EXP-01](experiments/EXP-01-label-validation.md)).
6. **The free live vessel feeds are about to thin out.** aisstream.io, which
   feeds v2's live map, has stopped issuing keys, and Open Waters reports that
   it closes on **31 December 2026** (aisstream's own site shows no date).
   Open Waters, which this plan first named as the replacement,
   announced on 17 December that on 1 January it loses aisstream and AISHub
   too, which leaves its US coverage to volunteers. The best source left is
   AISHub itself, which is free but gives access only to people who run a
   receiver near a busy port
   ([research note 07](research/07-live-ais-services.md)).
7. **Recommendation.** Change the target from "arrivals vs forecast" to "ships
   waiting and hours waited", keep PortWatch for the port list and its
   disruption records, serve precomputed results from one Parquet snapshot (no
   database is needed at this size), and run it on the Google Cloud footprint
   the project already has for roughly $0-5 a month.

**Where v3 stands on 22 December** (details in [section 11](#11-roadmap)):

* **Labels:** every day from 1 January 2024 to 30 September 2026 is built, plus
  61 sampled days from 2021-2023 for the comparison with the official counts.
  76 ports are monitored and 73 of them modelled (section 5.4). About 260 GB of
  NOAA files were downloaded and reduced to about 12 MB a day.
* **Models**, each served only where it beats a simple rule, and each with an
  experiment write-up: the queue 1 to 14 days ahead
  ([EXP-03](experiments/EXP-03-queue-forecast.md)), the wait of a ship arriving
  tomorrow ([EXP-04](experiments/EXP-04-wait-time.md)), the remaining wait of a
  ship already waiting ([EXP-08](experiments/EXP-08-remaining-wait.md)) and
  unusual-day flags ([EXP-05](experiments/EXP-05-anomalies.md)). For the flags
  the four purpose-built detectors did not beat the simple rule: on 2025-26
  disruptions dated from sources other than AIS they caught 34 of 109
  event-port pairs, and a 95th-percentile threshold on the queue 48. The
  threshold is served.
* **Serving:** one frozen snapshot, a read-only API, a React frontend, and an
  advisor that answers from tool calls and checks every number it writes
  ([EXP-07](experiments/EXP-07-nlp.md)). It runs on a laptop; no language
  model is called unless one is configured.
* **Waiting on the owner:** the live-feed account, the cloud, approval to push
  and publish, and whether to pay for a language model (section 12).

**The December 2026 review.** Independent reviewers audited v3 and found defects
in the labels, the models, the advisor's checks and the disruption table. Those
defects were fixed, and the labels, models and experiments were rebuilt. Every
figure for v3 in this plan is from the build after the review, unless the text
names an earlier run. The rules were therefore revised after the first held-out
results had been seen. The changes came from the reviewers' findings, not from
the scores. [REVIEW.md](REVIEW.md) lists the defects.

---

## 2. What exists today (v2)

| Part | What it is |
|---|---|
| Data | IMF PortWatch daily port calls for 118 ports and 28 chokepoints, 2019 onward, in Supabase Postgres |
| Models | Prophet, XGBoost, ARIMA and an "Ensemble" (0.6 Prophet + 0.4 XGBoost; momentum only in the congestion score, the backtest and the saved predictions), fitted inside API requests |
| Score | z-score of arrivals against the model, mapped to 0-100, tiers at 33 and 67 |
| Live vessels | a second service holding an aisstream.io WebSocket, vessels kept in memory, pushed to the browser every 5 s |
| Agents | a LangGraph pipeline (weather, congestion, vessel, orchestrator) that runs in a fixed order with fixed weights 0.40 / 0.25 / 0.35 |
| Advisor | Groq LLaMA 3.3 70B with a hand-built context string |
| Frontend | Create React App, one 1,961-line `App.jsx`, Leaflet map, Recharts |
| Hosting | two Cloud Run services, Cloud Build, a GitHub Actions cron that calls `/admin/*` endpoints |

---

## 3. Audit findings

### 3.1 Conceptual

| Finding | Why it matters |
|---|---|
| The target is arrivals, not waiting | A port working flat out with no queue scores HIGH; a port with 40 ships at anchor and few berthing scores LOW |
| The label depends on the model being graded | "Actual tier" is computed from the model's own expected value and spread, so changing the model changes the truth |
| Prophet's 80% interval is read as 95% (`/3.92`) | It shrinks the spread by a third, which moves the tier boundaries. The same forecasts score 49% or 66% for "always MEDIUM" depending only on which spread defines the label (*measured*), so the reported V1 to V2 gain is a change of label, not of skill |
| 118 ports are forecast, 73 of them average under one call a day | For 61 ports more than half of all days are zero. There is nothing to forecast |
| The 7-day forecast starts at the last data date, not today | PortWatch was 6 days behind when pulled on 10 December, so most of the "forecast" is already in the past |
| A real disruption reads as LOW / "Clear" | A blocked chokepoint means fewer transits, which the score maps to low congestion |

### 3.2 Evaluation

* All test origins are Fridays, and consecutive days from one origin are treated
  as independent, which makes the confidence intervals too narrow.
* The evaluated configuration is not the deployed one (different floors on the
  spread: 1.0 in the scripts, 2.0 in `api.py`; V2 scoring applied to only the
  top 20 ports).
* `model_comparison.py`, which picks the model the page switches to, never
  evaluates the Ensemble, the model the page opens on.
* `feature_engineering.py` is not used by any model.
* Twelve chokepoint features were added to XGBoost with no ablation. EXP-02 has
  since run one and found no measurable gain. Their correlations with the target
  are below 0.15, and three different Suez lags are used in three places.
* The technical report states that the largest ports handle 60-100 calls a day.
  The data shows Houston at 20.2, then New Orleans 14.8, New York-New Jersey 10.5
  and LA-LB 10.4 (*measured*). Only four ports exceed 10.

### 3.3 Defects

Fixed on this branch:

| Where | Defect | Fix |
|---|---|---|
| `llm.py` | One module-level chat history shared by every visitor, so each user's questions were fed into other users' prompts | History keyed by session id; no session id means no memory |
| `App.jsx`, `useApi.js` | "New chat" cleared the screen but never reset server memory | Each tab has its own session; "New chat" starts a new one |
| `api.py` admin endpoints | Open to anyone whenever `CRON_SECRET` was unset | Fail closed (503) and constant-time comparison |
| `api.py` `/api/forecast-validation` | `validate(DATA_FILE)`: undefined name, error on every call | `validate()` |
| `api.py` weekly model comparison | `run_comparison(top_n=5)` omitted a required argument, so the weekly job failed every run | Passes the argument |
| `api.py` `/api/chat` | Read `row["date"]` where the column is `ds`, inside a bare `except`; the advisor never received a forecast | Reads `ds`, logs failures |
| `ais_consumer.py` | Stream URL hardcoded to a service that is shutting down | URL and key are configuration (`AIS_WSS_URL`, `AIS_API_KEY`) |
| `daily_pipeline.yml` | A teammate's personal email address hardcoded in a public repo | Moved to a secret (`NOTIFY_EMAIL_TO`) |

Found and not yet fixed (they go away with the v3 API and frontend, section 10):

* Models are fitted inside request handlers; two agents reload the whole dataset
  per request.
* No authentication or rate limit on the LLM endpoints (anyone can spend the key).
* `useFetch` has no abort or stale-response guard; the SSE reconnect leaks
  connections; the full vessel list (about 1 MB) is re-sent and re-rendered
  every 5 seconds.
* Failed requests render as healthy states: score 0 "Normal Flow", "Supply
  Chain Clear", 50 / MEDIUM.
* Destination matching is by substring: BALBOA, ATLANTA and CALLAO resolve to
  LA-LB; BUSAN is flagged as a US port; Vancouver BC becomes Vancouver WA.
* Port coordinates are typed twice (Python and JavaScript) and disagree for 36
  ports. Tier thresholds are repeated at 30+ places in the frontend.
* PortWatch itself mislabels one port: "Freeport (US-FL)" sits at 28.94 N,
  95.33 W, which is Freeport, Texas.
* Node 18 base image (end of life), no tests, no lint, no types, dead code
  (`ScenarioSimulator.jsx`), a tracked `.bak` file.

---

## 4. Evidence

### 4.1 The data

*Measured* from a full pull on 10 December 2026: 118 ports, 2019-01-01 to
2026-12-04, 341,610 rows, no gaps, no nulls.

* The median port has 0.62 calls a day. 73 ports have fewer than one.
* 18 ports have at least 3 calls a day. 4 have at least 10.
* Variance divided by mean is 0.95 over all ports and 1.0 at the busy ones. That
  is the signature of Poisson arrivals: independent random events around an
  average rate.

### 4.2 v2 models against trivial baselines

Rolling-origin backtest, 20 busiest ports, 26 weekly origins, 7 days ahead,
3,640 predictions, every model given exactly the same history. v2's models are
imported from `legacy/backend/forecasting.py` unchanged.

![v2 models against trivial baselines](img/v2_vs_baselines.png)

| Model | RMSE | MASE | Skill vs "same weekday last week" |
|---|---|---|---|
| v2 Ensemble, its API's call forecast | **2.302** | 0.721 | 0.470 |
| Weekday profile (trivial) | 2.307 | **0.719** | 0.467 |
| v2 Prophet | 2.317 | 0.729 | 0.463 |
| v2 ARIMA | 2.334 | 0.735 | 0.455 |
| v2 XGBoost | 2.338 | 0.727 | 0.453 |
| 90-day mean (trivial) | 2.341 | 0.746 | 0.452 |
| v2 Ensemble, as its backtest scored it | 2.404 | 0.756 | 0.422 |
| v2 Ensemble, behind the page's score | 2.565 | 0.808 | 0.342 |
| Same weekday last week | 3.162 | 0.967 | 0 |

Paired differences in RMSE, with 95% intervals from resampling whole origins:

| Comparison | Difference | 95% interval | Reading |
|---|---|---|---|
| Ensemble, API forecast − weekday profile | −0.005 | −0.033 to +0.021 | indistinguishable |
| v2 Prophet − weekday profile | +0.010 | −0.022 to +0.038 | indistinguishable |
| v2 ARIMA − weekday profile | +0.027 | −0.014 to +0.088 | indistinguishable |
| v2 XGBoost − weekday profile | +0.031 | −0.003 to +0.061 | indistinguishable |
| Ensemble, API forecast − v2 Prophet | −0.015 | −0.025 to −0.004 | the blend is slightly better |
| Ensemble, as its backtest scored it − weekday profile | +0.097 | +0.053 to +0.145 | worse |
| Ensemble, behind the page's score − weekday profile | +0.258 | +0.197 to +0.323 | worse |

The weekday profile is the last 28 days' level times each weekday's usual share
over the last year. v2's API returned 0.6 Prophet + 0.4 XGBoost as its call
forecast. Its page did not show that number: it showed a score made from it plus
momentum, the mean daily change over the last three days. v2's backtest used a
third version. Momentum follows noise and costs accuracy. Until 22 December this
section gave only the backtest's version and called it the deployed one
([EXP-02](experiments/EXP-02-v2-vs-baselines.md#a-correction)).

Across all 118 ports and 104 weekly origins the same picture holds: the best
model's RMSE is 1.224, a forecaster that already knows the surrounding 4-week
average gets 1.250, and pure Poisson noise would give 1.326. Hiding the most
recent 7 days of data (the real publication lag) changes the error from 0.738
to 0.740 MAE. The most recent week adds almost nothing.

### 4.3 Tier accuracy on v2's own label

| Predictor | Tier accuracy | Kappa (agreement beyond chance) |
|---|---|---|
| Always answer MEDIUM | 66.4% | 0.000 |
| v2 XGBoost | **66.7%** | 0.036 |
| v2 Ensemble, its API's call forecast | 66.3% | 0.007 |
| v2 Prophet | 66.2% | 0.006 |
| v2 ARIMA | 66.0% | 0.001 |
| v2 Ensemble, as its backtest scored it | 65.6% | 0.019 |

HIGH days are the ones that matter. These models catch 0% to 5% of them. The
tiers v2's page showed were centred on the 90-day mean instead. There the
Ensemble is right 73.2% of the time and "always MEDIUM" 74.5%.

With a label that does not depend on any model (next week's total against the
port's own 20th and 80th percentile over the previous year), no forecaster
beats "always MEDIUM" on accuracy either, and the best weighted kappa is 0.16.

### 4.4 What follows

* More modelling effort on daily port calls is unlikely to pay off. A simple rule
  already does as well as knowing the 4-week average would.
* The project needs a different quantity to predict: one that has persistence
  and that means congestion. A queue is both.

---

## 5. The new approach

### 5.1 Target: the queue

For each port and day:

| Metric | Meaning |
|---|---|
| `waiting_mean`, `waiting_max` | average and peak number of cargo ships and tankers waiting: the headline number |
| `waiting_cargo_mean`, `waiting_large_cargo_mean`, `waiting_tanker_mean` | the same by class (large = 200 m and over) |
| `waiting_container_mean` | ships tagged as container ships by the docks they use: the like-for-like count for the official series |
| `at_berth_mean` | ships alongside |
| `queue_share` | waiting / (waiting + at berth) |
| `berth_arrivals`, `wait_hours_mean`, `wait_hours_p90` | ships that got a berth that day and how long they had waited |
| `hours_observed` | hours of the day the feed covered, a coverage check |

The full list of columns is in
[ARCHITECTURE.md](ARCHITECTURE.md#port-day-panel).

### 5.2 How it is measured

Source: NOAA MarineCadastre AIS, one file per day for US waters (Alaska excluded), 2015 to
September 2026, public domain. Each 250 MB file is reduced to cargo and tanker
positions (11 MB) in about two seconds. Ships known to be under 100 m are left
out: they are mostly supply vessels and harbour craft that report the same AIS
types. Then, per vessel per hour:

* **berth**: stationary within 500 m of a USACE dock, or stationary and
  reporting "moored";
* **waiting**: within 60 nm of a port and going nowhere: either stationary in a
  NOAA anchorage polygon, or at 3 knots or less and covering less than 1.25 nm
  per hour over a 4-hour window (this catches ships drifting offshore without
  anchoring);
* **moving**: everything else.

A ship at a berth is charged to the nearest port. A waiting ship is charged to
the port it is most plausibly waiting for: among ports within 60 nm, the one
with the most calls by that vessel class divided by distance squared. "Nearest
port" is wrong for waiting ships in exactly the important case: the container
ships drifting off Los Angeles in 2021 were nearer to the El Segundo oil
terminal.

Three rules were added once the first results were in:

* **Container ships are tagged by the docks they use.** AIS types 70-79 lump
  all cargo ships together, and the dock list's own purpose text is stale.
  A dock is a container dock when ships named for container lines (MSC,
  MAERSK, COSCO and so on) make up enough of its berth hours; a ship is a
  container ship when enough of its berth hours are at such docks. The two
  thresholds are chosen at every build by a written rule: the most named
  liners found in cross-fitting, with at most 1% of named car carriers and
  bulkers tagged. On the full build that finds 95.0% of held-out liner ships
  and tags 0.5% of the car carriers and bulkers. The register holds 2,700
  ships, 1,082 of them with no brand in their name.
* **Hours the feed missed do not count as empty.** On 16 days NOAA's file is
  missing part of the day (on 4 June 2026 only the first 14 hours are
  complete, and counted over 24 hours the ports would show about 59% of
  normal). An hour counts only if it holds at least half as many ships near the
  ports as the median hour of the block of 31 built days it is processed with,
  and the daily means divide by the hours that count.
* **Waits are charged to the port that is known when the question is asked.**
  30% of the waits that end at a berth end at a different port from the one
  their anchorage was charged to (Port Aransas for Corpus Christi,
  Sabine Pass for Beaumont, Galveston for Houston). The wait of a ship
  arriving tomorrow is charged to the port where it then berthed, because
  the asker names the destination. The remaining wait of a ship already at
  anchor is charged to its anchorage's port, because its berth is not known
  yet ([EXP-08](experiments/EXP-08-remaining-wait.md)).

The December 2026 review corrected errors of geography and ship size. Besides
the nearest-port rule for berths and the 100 m limit above:

* **Foreign queues do not count.** Ports of neighbouring countries compete for
  ships, and a ship in foreign waters is charged to no US port. Before, ships
  off the Bahamas were charged to Port Everglades and Palm Beach, and ships off
  Ensenada, Mexico, to San Diego.
* **A ship that has waited 30 days is idle**, not in a queue, and is no longer
  counted. The rule uses only the time already waited, so it works on the day.
* **Ports the receivers do not reach have no figures, not zeros.** There are
  seven: five in Alaska, Hilo, and Sydney, Nova Scotia, which PortWatch lists
  as a US port.

### 5.3 Does it measure the right thing?

The US DOT Bureau of Transportation Statistics publishes weekly counts of
container ships awaiting a berth (at LA-LB, at Savannah, at other ports and in
total) and of container ships anchored off each coast. They are the only
independent measurement of this quantity. All seven series are compared with
the AIS count of container ships
([EXP-01](experiments/EXP-01-label-validation.md)).

![AIS-derived queue against the official count](img/queue_validation.png)

**Held out: 131 dates, 2 January 2024 to 22 September 2026.** No rule was chosen
by its agreement with the official counts on these dates.

| Series | Official mean | AIS container count (bias) | Correlation | Within 2 ships |
|---|---|---|---|---|
| All U.S. ports awaiting berth | 14.3 | 15.6 (+1.3) | **0.94** | 57% |
| LA-LB awaiting berth | 0.9 | 0.9 (+0.1) | 0.81 | 100% |
| Savannah awaiting berth | 4.2 | 4.4 (+0.2) | **0.95** | 97% |
| Other ports awaiting berth | 9.2 | 10.3 (+1.1) | 0.93 | 62% |
| East Coast anchored | 10.3 | 10.8 (+0.6) | 0.94 | 68% |
| Gulf Coast anchored | 2.2 | 2.4 (+0.3) | 0.89 | 95% |
| West Coast anchored | 1.8 | 2.3 (+0.5) | 0.86 | 95% |

The national count is 2.2 ships away from the official one on an average date.

**Tuning period: 57 dates from 27 July 2021 to 28 March 2023**, when queues were
long. The rules were set while looking at some of these dates.

| Series | Dates | Official mean | AIS container count (bias) | Correlation |
|---|---|---|---|---|
| LA-LB, queue near shore (to 15 November 2021) | 20 | 57.7 | 46.7 (−11.0) | 0.94 |
| LA-LB, queue held offshore (from 16 November 2021) | 36 | 30.8 | 6.3 (−24.4) | 0.57 |
| Savannah | 56 | 17.0 | 16.7 (−0.2) | **0.99** |
| East Coast anchored | 53 | 32.8 | 31.3 (−1.5) | 0.99 |

Counting all cargo ships instead of container ships, as the plan first did,
gives a national correlation of 0.64 on the held-out dates and over-counts by
about 111 ships, because bulkers and car carriers waiting do not appear in the
container series. They are still real congestion for the ports they use, so
the headline queue stays all cargo ships and tankers. The container count is
the validated measurement and the like-for-like series; both are served.

What should be said plainly about these numbers:

* The held-out dates are not a blind test of the current rules. The review
  changed the rules after the first held-out results were known, and the 100 m
  and 30-day limits were set by looking at AIS data from 2024-2026. The changes
  cut the national bias from +1.9 to +1.3 ships and left the correlation at
  0.94.
* The rules were first set by inspecting a single day (19 October 2021). The
  60 nm radius was then widened from 40 nm after seeing that Savannah's 2022
  queue anchored further out than the rule allowed, so that one parameter was
  tuned on the Savannah series. Halving or doubling each of the other
  thresholds moves no series' bias by more than 0.4 ships, with two exceptions
  ([EXP-06](experiments/EXP-06-label-sensitivity.md)). The loitering area takes
  the national bias to −0.1 ships at half and +3.0 at double. The 100 m limit
  takes it to +0.2 at double, because container ships of 100 to 200 m drop out.
* From 16 November 2021 LA-LB ships were told to wait far offshore. Shore
  receivers cannot see them, so NOAA-based counts fall while the official count
  keeps rising. This is a limit of the source, visible in the figure, and the
  reason a satellite-capable feed matters for that kind of queue. Even before
  that date LA-LB is 11 ships short, most likely because ships in the drift
  and holding areas that BTS includes are not counted as waiting by the AIS
  rules (EXP-01 rules out the container tag as the cause).
* The rule that picks the container-tag thresholds was written down after the
  full build's LA-LB 2021 count had been seen. EXP-01 says so and shows that
  it makes the held-out national bias slightly larger (+1.3 ships against
  +1.1), not smaller.
* The over-count at other ports on held-out dates is +1.1 ships, down from +1.7
  before the review took out ships off the Bahamas and Mexico and small craft.
  The rest has not been traced.
* BTS counts at one moment on each date; the AIS counts are daily means.

### 5.4 Products and scope

Two sets of ports appear below, and they are chosen differently:

* **Monitored ports (76)** averaged at least one ship waiting or at berth a day
  over the year up to the data date. The set is chosen again at every publish.
  Only these ports have a status.
* **Modelled ports (73)** passed the same test over 2024. That year ends before
  every test period, so test-period traffic cannot decide which ports are
  scored. Today all 73 are also monitored. Three ports are monitored but not
  modelled (Ashtabula, Burns Harbor and Calcasieu Pass LNG): they have a status
  and a history, but no forecast, wait estimate or flags.

| Product | Ports | Source | State on 22 December |
|---|---|---|---|
| **Queue monitor**: ships waiting, at berth, hours waited, day by day | monitored ports | NOAA AIS | Built for 2024 to September 2026 and validated (5.3). Today's queue needs a live feed (section 6) |
| **Queue outlook**, 1 to 14 days, with an 80% interval | modelled ports | queue history, berth occupancy | Built. Per horizon and port size, the model or the best simple rule is served, whichever the gate in 5.6 picks |
| **Waiting time** of a ship arriving tomorrow, by class and length | modelled ports with at least 30 past calls of the class: 69 for cargo ships, 61 for tankers | calls built from the episodes | Built; beats each port's history: Brier score 8% lower, 90th-percentile loss 13% lower ([EXP-04](experiments/EXP-04-wait-time.md)). A question that gives no length gets the estimate for a typical ship, about 200 m, and the answer says so |
| **Remaining wait** of each ship at anchor | ships at modelled ports, in the last observed hour, waiting for the first berth of their visit | waits built from the episodes | Built; log loss 2.9-3.3% lower than a life table's ([EXP-08](experiments/EXP-08-remaining-wait.md)). No chance is given beyond the first 14 days of a wait |
| **Unusual days** | modelled ports | the port-day panel | Built and tested on 56 independent 2025-26 events, 109 event-port pairs. The four detectors caught 34 (31%) and a 95th-percentile threshold 48 (44%), so the threshold is served ([EXP-05](experiments/EXP-05-anomalies.md)) |
| **Demand context**: traffic above or below normal | the 18 ports with at least 3 calls a day | PortWatch | Not built. PortWatch supplies the port list and its disruption records |
| **Advisor** | all of the above | the snapshot, through tool calls | Built (5.7) |

The other 42 ports in the registry are listed with the words "not monitored":
no status, forecast or wait estimate. Saying so is more useful than a score. 35
of them show their daily figures; the seven the receivers do not reach have
none.

**Port complexes are not built yet.** The plan was to report shared
anchorages as complexes (Galveston Bay, Lower Mississippi, Puget Sound,
Sabine-Neches, Columbia River, Delaware River). What exists instead: each
model charges a wait to the port that is known when its question is asked
(5.2), and the advisor understands area names such as "Puget Sound" or
"Hampton Roads" as the group of ports they contain. A complex still needs a
definition in the registry and a rule for charging waits to it.

### 5.5 Models

Every model writes a card with its backtest, its baselines and its gate
decision, and the API serves only what passed (details in
[ARCHITECTURE.md](ARCHITECTURE.md#models)).

1. **Baselines first.** For the queue: tomorrow equals today, the same weekday
   last week, the 7-day mean, AR(1) towards the 28-day mean, and a
   queue-balance rule. The last is the plan's queue-balance model in its
   simplest form: today's gap to the 28-day mean shrinks each day by
   φ = exp(−1/R), where R is the mean remaining wait of a ship found in the
   queue, taken from the lengths of finished waits. Nothing is fitted to the
   queue itself.
2. **One pooled gradient-boosted model** across all ports and horizons, with
   quantile loss and conformal calibration of its 80% interval. Features: the
   queue's level and change, the port's normal level, berth occupancy, the
   target weekday and the time of year. Recent arrivals and waits, the class
   mix and port codes were in other candidates. All six candidates came within
   0.002 of the best on the validation loss, and the best was taken. Not yet in
   it: weather, PortWatch calls and ships inbound with a declared destination.
   Weather needs a source that is not ingested, and inbound ships need the live
   feed.
3. **Chokepoint features: not used.** The rule in the plan is to use them only if
   an ablation shows a gain. On v2's port calls they gave none
   ([EXP-02](experiments/EXP-02-v2-vs-baselines.md#results)), and they have not
   been tried on the queue.
4. **Waiting time**: a hurdle model. A classifier gives the chance of waiting
   at least 2 hours; quantile regressions give the length of the waits; the
   mixture gives the median and the 90th percentile. One call is one visit:
   episodes less than 24 hours apart at the same port are merged, so a ship
   shifting between docks is not a new arrival. A wait counts for at most 30
   days.
5. **Remaining wait**: a discrete-time competing-risks model on 6-hour
   intervals (berth, leave without a berth, or keep waiting). The ship's place
   in the queue is one of its inputs, but it lowers the log loss by less than
   0.1%, too little to matter. The earlier claim that it helped came from a leak
   that the review found.
6. **Unusual days**: causal rules per port (a robust z-score surge, berth
   activity dropping or declining, a CUSUM build-up), each run of flagged days
   matched to known events. On independent events from 2025-26 they caught
   fewer than a threshold on the queue did (above the 95th percentile of the
   port's previous 365 days, and at least 2 ships), which is served instead.
   They are still computed, so that later data can test them again through the
   same gate ([EXP-05](experiments/EXP-05-anomalies.md)).
7. **Status from the port's own history**: `high` when today's queue is at or
   above the 90th percentile of the port's 365 days up to the data date (and
   at least 2 ships), `elevated` at or above the 75th percentile (and at least
   1 ship), otherwise `normal`. No model is involved, and the floors make a
   `high` day a real queue, not 0.4 ships. Only monitored ports have a status.
   The plan said the 80th percentile over two years; the two windows have not
   been compared.

### 5.6 Evaluation protocol

Implemented in `src/dockwise/evaluation` (section 4) and in each model's
backtest.

* Each model is scored on days after the ones it learned from. Section 4 uses
  weekly rolling origins, and a second run of the baselines hides the last 7
  days, the real publication lag. The queue forecast uses daily rolling origins
  and is refitted every 91 days on the data available by then. For their
  backtest the two wait models are trained once, on waits before 1 July 2025,
  and scored on those that began later. The flags' thresholds were set on
  January to May 2024 and are scored on events from 1 January 2025.
* Every model and baseline sees identical history; comparisons are paired.
* Metrics: MAE, RMSE, WAPE, MASE, pinball loss and interval coverage for
  quantities; Brier score, log loss and AUC for chances. No MAPE, which is
  undefined on zero days.
* Skill is reported against the best baseline with a 95% interval from
  resampling blocks of 28 consecutive origins (or of the days on which ships
  arrived or began to wait, for the wait models). Days next to each other are
  alike, so resampling them one at a time makes intervals too narrow; the
  review found that fault. Section 4 resamples whole weekly origins.

**The gate, as built.** The plan's rule was one decision for the whole
forecast: skill above zero with an interval that excludes zero, at horizons of
3 days or more, on at least 10 ports. Applied to the full build, it would have
served nothing, and that would have hidden the structure in the results. The
pooled model loses to AR(1) by 4.9% at 1 day ahead and is level with it from 2
days on, because it wins at ports with small queues and loses at large ones.
So the gate decides per horizon and per port-size group (normal queue under 3
ships, or 3 and more):

* the model's median is served where its MAE skill has a 95% interval above
  zero and it wins at 10 ports or more. That holds on days 2-14 for the
  small-queue ports (+3.8% to +5.0%), and nowhere for the large-queue ones;
* otherwise the best baseline's median is served. It goes inside the model's
  interval, stretched to contain it, when that interval's pinball loss beats
  the baseline's own with a 95% interval above zero; otherwise inside the
  baseline's own interval. At small-queue ports this gives "same as today" for
  day 1, inside the model's interval. At large-queue ports it gives AR(1)'s
  median inside the model's interval on days 1-12 (6% to 11% better than
  AR(1)'s own), and AR(1) alone on days 13 and 14;
* to see what this choice is worth on data it did not see, the gate is also
  decided on the first three refit windows only, from targets known before the
  fourth refit, and scored on the last two windows. There the served forecast's
  error is 1.2% to 1.9% below AR(1)'s on days 2-11, 13 and 14, and no different
  on days 1 and 12. Its interval loss is 9% to 14% lower on days 1-5 and 3% to
  4% lower from day 6 ([EXP-03](experiments/EXP-03-queue-forecast.md)).

Each served horizon carries its method in the API, for example
`baseline:ar1 with gbm_quantile_cqr_v1 interval`, and the frontend shows it.

The wait models have a gate of the same kind: lower loss than the baseline
with a 95% interval above zero. For a ship arriving tomorrow it covers the Brier
score and the losses of the median and the 90th percentile. For the remaining
wait it covers the interval log loss. Both pass on the full build.

The unusual-day flags got a gate only after their first test, in the same
form: the four detectors are served only if they catch more test event-ports
than the 95th-percentile threshold, by an exact paired (McNemar) test at the 5%
level. They caught fewer (34 of 109 against 48, p = 0.029), so the threshold is
served. That does not prove the threshold the better detector: it also raises
more alerts, and cut to the detectors' number of alerts it catches 38, which is
not a significant lead (p = 0.56, [EXP-05](experiments/EXP-05-anomalies.md)).

### 5.7 The advisor

Built as planned, and measured on question sets that its code was never tuned
on ([EXP-07](experiments/EXP-07-nlp.md)):

* **Tool calls, not a context string.** Ten typed, read-only tools over the
  same service the API uses (`get_port_status`, `get_queue_history`,
  `get_forecast`, `get_wait_estimate`, `compare_ports`, `rank_ports`,
  `get_anomalies`, `list_ports`, `explain_method`, `get_model_quality`), so
  every number in an answer has a source row.
* **A port resolver and an intent model** in front of them. The resolver reads
  UN/LOCODEs, aliases and typos, asks when a name is ambiguous ("Portland"),
  and says so when a place is not covered ("Rotterdam"). The intent model is
  TF-IDF with logistic regression on 295 examples, with keyword rules as a
  fallback. When neither is sure, the advisor asks what is wanted.
* **Template answers by default.** With no language model configured, which is
  the default, a template writes the answer from the tool results. A model is
  used only when `DOCKWISE_LLM_PROVIDER` is set: Anthropic (Claude Opus 5.5 by
  default), Groq (`openai/gpt-oss-120b`, since Groq retired Llama 3.3 70B in
  August 2026) or a local Ollama.
* **A number check on every answer.** Each number written must match a numeric
  field of a tool result, or a number in the question or in a glossary entry the
  answer draws on. A number with a unit must match a field of that unit; one
  without can match any field except a coordinate. A model answer that fails
  gets one retry, then the template answer is used.
* **Per-session memory** (done). The v2 "agents" are not carried over: they
  were fixed-weight functions, and the tools replace them.
* **Measured on the second blind question set** (EXP-07 run 3, template
  route, on the code before the review): port names found with F1 0.98, the
  intent right for 85% of 165 questions, and 36 of 40 advisor questions passing
  every check. The four failures are intent errors, three of them on two-part
  questions. The number check flagged no correct answer and caught every changed
  number that did not equal another number in the evidence.
* **Measured again after the review** (run 4, no longer blind): the same scores
  on ports, intents and advisor questions. The number check is stricter: it
  caught an invented sentence in 303 of 304 answers (99.7%, against 93.7% in
  run 3) and still flagged no correct answer.
* **Not built yet: a rate limit per IP and a daily spend cap.** They are not
  needed while the API runs on a laptop with no model configured, and they
  must exist before either changes.

The plan said "keep Groq". With the number check in place, grounding no longer
depends on the provider, so the choice is about cost, terms and quality.
No provider has been called live in this work; the provider loops are tested
against recorded responses. A live run against the gates in research note 04
needs a key and a spending limit from the owner.

---

## 6. Data sources

**Use now**

| Source | Gives | Cadence | Cost / licence | State |
|---|---|---|---|---|
| NOAA MarineCadastre AIS | ground-truth queue labels, 2015 on, US waters except Alaska | quarterly, 3-5 months behind | free, public domain | every day from 1 January 2024 to 30 September 2026, plus 61 sampled days from 2021-2023; validated (5.3) |
| NOAA anchorage areas | 679 polygons | static | free | ingested |
| USACE docks | 9,491 berth points (of 20,573 facilities) | static | free | ingested |
| Natural Earth country outlines | whose waters a ship is in, for the US and its neighbours | static | free, public domain | ingested |
| BTS Supply Chain and Freight Indicators | official counts of container ships awaiting berth (LA-LB, Savannah, other ports, total) and anchored by coast; monthly TEU for 9 ports | weekly | free | ingested; all seven queue series are used for validation |
| IMF PortWatch | daily calls and tonnage, chokepoint transits, 132 disruption events | weekly, about 6 days behind | free | ingested with revision history; v3 uses the port list, the disruption records and the 99 ports listed for neighbouring countries, 98 of which compete for ships (5.2); the other lies in US waters |

**Add next**

| Source | Gives | Notes |
|---|---|---|
| AISHub | live positions, status, type, size, draught, destination and ETA; the widest free US coverage found | free, commercial use included, for members whose own receiver hears 10 or more ships at 90% uptime. One request a minute. Its terms allow maps and derived counts with credit and forbid passing raw positions on ([research note 07](research/07-live-ais-services.md)) |
| AIS-catcher community network | live positions with status, type, length and destination | free for people who run a station and feed it for two weeks; 30 requests an hour, enough for about one pass over the ports an hour |
| Open Waters AIS | the only feed of the three that works without a receiver | free personal tier, for non-commercial use. Loses AISHub and aisstream on 1 January 2027; measured that month's likely US coverage in [research note 07](research/07-live-ais-services.md). Useful as one source among several, not as the base |
| Open-Meteo | wind, waves, visibility; history and forecast | free for non-commercial use, 10,000 calls a day |
| NOAA CO-OPS, NDBC, NWS alerts, NHC | water levels, buoys, port closures, storms | free |
| Global Fishing Watch port visits | an independent set of port-visit events to cross-check berth detection | free, non-commercial, 72-hour delay |

**Considered and set aside**

| Source | Reason |
|---|---|
| Kpler, MarineTraffic, Spire | enterprise pricing |
| Port of LA Signal, Marine Exchange of Southern California | login and bot protection |
| BTS dwell-time datasets | national only, end in 2023 |
| Census port-level trade | monthly, two months late; useful for a report, not for operations |

**One thing to start as soon as there is a token.** NOAA's archive has no
destination or ETA. Those exist only in the live stream, and a stream that is
not stored cannot be backfilled. Archiving the live feed from the first day is
what makes "ships inbound to this port" a usable feature six months later. The
collector also needs a period of running beside NOAA, so that live counts are
checked against NOAA labels for the same days before any live number is
shown.

---

## 7. Where to run it

You asked whether this should go on AWS. At this size it should not, unless the
goal is AWS experience.

**Recommended: stay on Google Cloud, minimal footprint, about $0-5 a month**

| Piece | Service | Why |
|---|---|---|
| AIS collector and live stream to browsers | one e2-micro VM (always-free tier) | It needs a socket open 24 hours a day. Cloud Run and Lambda bill for that or drop it |
| REST API | Cloud Run, scale to zero | already in use; serves precomputed rows, so cold starts are short |
| Batch jobs | Cloud Run Jobs triggered by Cloud Scheduler | replaces GitHub Actions calling `/admin/*` over HTTP |
| Serving snapshot | the snapshot folder in R2, or copied into the API image | a few MB of Parquet that the API loads into memory; no database (section 8) |
| History and model files | Cloudflare R2 (10 GB free, no egress fees) | Parquet: 14 GB today for the 1,065 days built, so the reduced positions would go past the free tier; the hourly states (1.5 GB) and everything after them fit |
| Frontend | Cloudflare Pages | free static hosting and CDN |

**If AWS is wanted**

| Option | Monthly | Notes |
|---|---|---|
| Lean: one t4g.small or Lightsail instance, S3, EventBridge Scheduler starting Fargate tasks | $7-18 | simple and adequate |
| Native: two Fargate services, load balancer, RDS | $58-60 | new-account credits ($100-200) last about three months |

App Runner is closed to new customers, and Lambda cannot hold a permanent
socket. On either cloud the design is the same: one small always-on box for the
socket, everything else on demand.

Whatever the choice: infrastructure as code (OpenTofu or Terraform), one
environment, secrets in the platform's secret manager and not in `.env` files.

---

## 8. Storage design

**Parquet files, and no database.** The plan put the served tables in Postgres.
What was built serves one immutable snapshot folder of Parquet files instead,
and that is enough at this size: the API loads it into memory and never writes.

```
data/raw/        portwatch/ (every pull of the daily series kept, stamped with its time), bts/,
                 geofences/ (docks, anchorages, country outlines)
                 noaa_ais/ (each day's file is deleted once reduced)
data/interim/    ais_positions/date=YYYY-MM-DD.parquet     cargo and tanker positions, about 12 MB a day
                 vessel_hours/date=YYYY-MM-DD.parquet      one row per ship per hour, about 1.4 MB a day
data/processed/  labels/       port_day, episodes, vessels (the container register), validation_bts
                 models/<name>/ backtest, latest outputs, report.md, card.json
                 backtests/, eval/
                 serving/snapshots/<as_of>_<built>/        what the API reads (ARCHITECTURE.md, Serving)
                 serving/current.json                      points at the snapshot in use
```

* Measured on the full build: 12 GB of reduced positions, 1.5 GB of hourly
  states, 14 MB of labels and 47 MB of model outputs. The snapshot itself is
  about 2 MB.
* **Pulls of PortWatch's daily series are never overwritten.** v2 inserted new
  rows and ignored conflicts, so when PortWatch revised a number the old one
  stayed forever. Here each pull is a new file stamped with its time; readers
  take the latest value per port and date, and can ask for the data "as of" any
  past moment. That is what makes an honest backtest possible.
* **The snapshot is the contract.** The pipeline writes a new folder and moves
  `current.json`; the API, the advisor and the frontend read only that
  folder, so they always agree on one data date. No data later than that date
  gets in, except through the model cards, which are copied whole; the manifest
  gives the last day each model was trained on. The five most recently built
  snapshots are kept, so going back is moving a pointer.

**When a database becomes worth it.** With a live feed, the collector will
update "ships in view" every minute and several API instances may need to
read the same state, and published forecasts should be kept so they can be
scored against what happened. That is the point to add Postgres, with the
tables the plan listed: `vessel_latest` (about 5,000 rows, upserted by the
collector), `forecast_runs` and `forecasts`, and `job_runs`. Even then,
history and positions stay in Parquet, so Postgres stays far below Supabase's
free 500 MB.

**Why not something else.** Timescale is no longer offered on Supabase's
current Postgres, and native partitioning is enough at this size. DynamoDB and
MongoDB give up SQL and PostGIS for scale this project does not have. A
warehouse (BigQuery, Snowflake) is a larger bill for the same queries DuckDB
runs on a laptop.

---

## 9. Operating it

**Jobs.** Each is one `dockwise` command, so a failure in production can be
re-run on a laptop unchanged.

| Job | When | Command |
|---|---|---|
| PortWatch pull (45-day window to catch revisions) | daily | `dockwise ingest portwatch` |
| BTS pull | weekly | `dockwise ingest bts` |
| Reference geography: docks, anchorages, foreign ports, country outlines | before the first label build, then when a source changes | `dockwise ingest geofences`, `dockwise ingest neighbour-ports`, `dockwise ingest countries` |
| NOAA days as they are published | quarterly | `dockwise ingest noaa-ais START END`, `dockwise labels build START END`, `dockwise labels validate` |
| Backtests, gates and latest outputs of every model | after each label build | `dockwise models run` |
| Publish the snapshot the API reads | after each model run | `dockwise serve publish` |
| Hourly states from the live archive | hourly | not built: needs the collector |
| Score published forecasts against what happened | daily | not built: needs the published forecasts kept (section 8) |

**Knowing when it breaks**

* Each job pings a dead-man's switch (healthchecks.io) on success. Silence
  raises the alarm. This also covers the job that never started, which an
  error email cannot.
* Data checks that fail the job: row count against the source's own count
  (already done for PortWatch), no gaps in dates, freshness limits, ports with
  zero vessels. AIS hours observed per day are recorded in the panel, and hours
  the feed missed are already left out of the means (5.2); a day with few
  hours left should also fail the job.
* Sentry for exceptions in the API and collector; an uptime check on the API.
* A `/status` page fed by `job_runs`: last success and data freshness per
  source (not built; `/health` and `/meta` give the snapshot's data date).
  API responses with port data already carry the data date and its age (an
  advisor answer, the date). Every page of the frontend shows both in its
  banner, and each panel shows the date it describes.
* Ingest errors are loud. v2 logged and continued, which is how a broken weekly
  job went unnoticed.

**Change control.** CI runs on pushes to `main` and the v3 branches, and on pull
requests: the Python lint and tests and the frontend's type check, lint, tests
and build (`.github/workflows/ci.yml`; it has not run on GitHub yet, because
nothing has been pushed). Deploys only from `main`. Each model's card records
its version, training dates and the backtest that passed its gate; rollback is
pointing `current.json` at the previous snapshot.

**Cost guard.** Budget alert at $10. LLM spend cap. R2 lifecycle rule moving
raw files older than a year to infrequent access.

**Upkeep, realistically.** A quarterly hour for the NOAA backfill, a monthly
look at the scored forecasts, and dependency updates. GitHub disables scheduled
workflows after 60 days without a commit, which is one more reason to move the
schedule to Cloud Scheduler.

---

## 10. Other design changes

Done unless marked otherwise.

**Backend**

* No model fitting in request handlers. Jobs write results; the API reads one
  snapshot. Responses are fast, cacheable and identical for every user.
* One package (`src/dockwise`) with a CLI, replacing loose scripts that import
  each other by path. `uv` with a lockfile replaces unpinned requirements.
* One port registry (`ports/registry.py`). Display names carry the fixes for
  PortWatch's own errors (its "Freeport (US-FL)" is Freeport, Texas), while
  PortWatch's names stay the join key. The frontend takes ports from the API,
  so the 36 coordinate mismatches cannot recur; `dockwise ports export` writes
  the registry as JSON for anything else.
* Port names in questions are resolved by UN/LOCODE, exact aliases and
  bounded typos, never by substring. (AIS destination text needs the live feed;
  NOAA's archive has none.)
* Responses that distinguish "not published", "not monitored", an ambiguous port
  and an error from real values. Those with port data carry the data date; model
  cards, method text and errors do not.
* The v3 API is read-only and has no admin endpoints. **Not built:** a rate
  limit, and authentication on the advisor once it can spend money.

**Frontend**

* Vite and TypeScript in place of Create React App (no longer maintained).
* One page per route; data fetching through TanStack Query (cancellation,
  caching, retries, stale handling) in place of the hand-written `useFetch`.
* Status labels, colours and their explanations in one module
  (`frontend/src/lib/display.ts`); the status itself comes from the API.
* Every panel shows the date it describes and an explicit unavailable state. A
  failure must never look like a calm port.
* An error boundary; unit tests, and a contract test run against a live API.
* **Not built:** the live map (it needs the live feed; the map shows the last
  observed hour of NOAA data) and end-to-end browser tests.

**Repository**

* The directory named `venv2` was the application, not a virtual environment.
  The v2 backend now lives in `legacy/backend/`, the v2 React app in
  `legacy/frontend/`, and the new frontend in `frontend/`. Delete `legacy/`
  once v3 serves traffic.
* **Not done:** removing the tracked `.bak` file and the dead component from
  `legacy/`, and rewriting the results of `legacy/REPORT.md` and
  `legacy/TECHNICAL_REPORT.md`, whose accuracy claims cannot be reproduced
  ([EXP-02](experiments/EXP-02-v2-vs-baselines.md)). Both now open with a note
  that says so.

---

## 11. Roadmap

**Phase 0. Foundation (done)**

- [x] Audit of backend, frontend, evaluation and operations
- [x] `dockwise` package, CLI, lockfile, tests, lint, CI workflow
- [x] Ingest: PortWatch with revision history, BTS, NOAA AIS, anchorages, docks,
      foreign ports and country outlines
- [x] Evaluation harness; v2 models reproduced and compared with baselines
      ([EXP-02](experiments/EXP-02-v2-vs-baselines.md))
- [x] Queue labels from AIS, validated against the official series
- [x] Port registry
- [x] Eight defects fixed in the existing app (section 3.3)

**Phase 1. Label history (done) and live feed (waiting on the owner)**

- [x] NOAA backfill for 1 January 2024 to 30 September 2026: about 260 GB
      downloaded, 14 GB kept
- [x] Container-ship register learned from the docks ships use, with a written
      threshold rule ([EXP-01](experiments/EXP-01-label-validation.md))
- [x] Validation on all seven BTS series, held-out dates separate
- [x] Berth merge rule: a call is one visit, episodes under 24 hours apart merged
      ([EXP-04](experiments/EXP-04-wait-time.md))
- [x] Attribution measured on observed wait-then-berth sequences: 30% of waits
      berth at another port ([EXP-08](experiments/EXP-08-remaining-wait.md))
- [x] Feed-gap rule: hours the NOAA feed missed are left out of the means
- [x] Label corrections from the December 2026 review: foreign ports and waters,
      craft under 100 m, idle ships, ports without coverage (section 5.2)
- [x] Fifteen live AIS services compared and their US port coverage measured
      ([research note 07](research/07-live-ais-services.md))
- [ ] Live source chosen and its access arranged (section 12)
- [ ] Collector that archives hourly Parquet and keeps nothing only in memory;
      a period of live and NOAA labels side by side
- [ ] Port complexes (section 5.4)
- [ ] Port calls checked against PortWatch's counts
- [ ] NOAA backfill for 2021-2023, the congested years

**Phase 2. Models (done; next round deferred)**

- [x] Baselines, the queue-balance rule, the pooled quantile model
      ([EXP-03](experiments/EXP-03-queue-forecast.md))
- [x] Backtest per port, horizon and size group; the gate, scored on later
      windows
- [x] Waiting time, remaining wait, unusual-day flags
- [x] EXP-05: the flags against an independent list of 2025-26 events, with
      thresholds frozen on 2024. The detectors did not beat the threshold
      baseline, which is served ([EXP-05](experiments/EXP-05-anomalies.md))
- [ ] An hourly closure signal for the Gulf ports with complete pilot logs;
      retest the detectors on the October-December 2026 AIS release
- [ ] Next model round on refit windows after September 2026: arrival
      information for the large ports, count-model baselines, a gate that pools
      neighbouring horizons, recalibration of the remaining-wait chances (they
      run 0.8-2.4 points low between 0.1 and 0.6, are right between 0.6 and 0.7,
      and run about 4 points high between 0.7 and 0.9, where 2% of the forecasts
      fall)
- [ ] A daily forecast job and a daily scoring job (they need a scheduler,
      section 12)

**Phase 3. Serving (done locally)**

- [x] One immutable Parquet snapshot in place of a Postgres schema (section 8)
- [x] v3 API: read-only; responses with port data carry the data date
- [x] Advisor on tool calls, with a number check
      ([EXP-07](experiments/EXP-07-nlp.md))
- [ ] A third blind question set, to score the advisor as it is after the
      review, and an answer to every part of a two-part question
- [ ] Rate limit and spend cap, before the API is public or a model is
      configured
- [ ] A `/status` page

**Phase 4. Frontend (done locally)**

- [x] Vite and TypeScript, routes, explicit empty and error states
- [x] National map, port pages (queue history, forecast, waiting time, ships
      present), comparison, flagged days, advisor, methods
- [ ] Live map (needs the live feed)

**Phase 5. Operations (waiting on the owner)**

- [ ] Infrastructure as code; scheduler and jobs; VM for the collector
- [ ] Dead-man's switches, Sentry, budget alerts, runbook

**Phase 6. Write-up**

- [x] Experiment write-ups EXP-01 to EXP-08, each with what, why, how, results,
      caveats and the code and command behind it. The files each one uses are in
      a "Where" section (EXP-03, 04 and 08), in the opening lines (EXP-01, 05 and
      06) or in the method (EXP-07); EXP-02 does not list them. EXP-02 includes
      the negative result on arrivals forecasting, which is a real finding and a
      stronger capstone story than the original claim, and EXP-05 one on the
      unusual-day detectors
- [x] [ARCHITECTURE.md](ARCHITECTURE.md), [RESEARCH.md](RESEARCH.md) and
      [REVIEW.md](REVIEW.md)

---

## 12. What I need from you

| Decision | My recommendation |
|---|---|
| **Live ship feed.** Sign-ups are in your name, so I cannot do them | Options, in [research note 07](research/07-live-ais-services.md): **(a)** put a receiver ($53-63 plus power, card and cable) where it hears a busy port, which opens AISHub, AIS-catcher and Open Waters' contributor tier; **(b)** use Open Waters' free token alone and show only the ports it still covers after 1 January; **(c)** pay for a commercial feed; **(d)** stay on NOAA's archive, 3 to 5 months behind. I would take (a) if a site exists, and (d) with a clear date label until then |
| **Cloud** | Google Cloud Run ($0 for the site, about $0-9 a month with a live collector), a static site only ($0, no live advisor), one small server (Lightsail $12, or Hetzner about €18), Fly.io (about $7-11), or stay local. I would take Cloud Run (section 7) |
| **Push and publish** | Everything is committed on the local `v3` branch, with no remote. Options: a private GitHub repository first, a branch and pull request on your fork, a new public repository, or no push yet. I would start private. Nothing goes on a cloud service before you approve it |
| **Language model** | The advisor works without one. Options: keep the template answers ($0, tested), a local model through Ollama ($0, needs a machine running), a small hosted model (about $1-2 per 1,000 questions), or a large one ($16-32). I would keep the templates for launch. If you choose a hosted model, set a monthly limit, and I will add the rate limit and spend cap first, then run the advisor's test set against it |
| **Telling the team** | The fixes in section 3.3 and the aisstream deadline affect the upstream repo too. A pull request upstream for those is worth sending soon |
| **Scope** | The 76 monitored ports have at least one large ship present on an average day. Options: 94 or 83 ports with a lower bar, 45 or 22 with a higher one, or port complexes that share an anchorage (section 5.4). I would keep 76 |
| **Unusual days** | The served rule is a 95th-percentile threshold on ships waiting. Options, with their recall and alert rates, are in [EXP-05](experiments/EXP-05-anomalies.md#other-rules-that-could-be-served) |
| **Downloaded data** | The 14 GB kept under `data/` can be rebuilt from public sources (about 260 GB of downloads). Keep it locally, or move it to object storage once a cloud is chosen |

---

## Appendix A. Reproduce everything

```bash
uv sync                                   # Python 3.11+, creates .venv
uv run pytest -q                          # 188 tests, offline, on synthetic data
uv run ruff check src tests
uv run dockwise ingest portwatch --full   # 341,610 rows on 10 December 2026, about 10 s
uv run dockwise ingest geofences          # docks and anchorages
uv run dockwise ingest neighbour-ports    # these two need the US port list from the first pull,
uv run dockwise ingest countries          # and the labels below need both
uv run dockwise ingest bts

# section 4 (EXP-02): baselines on all ports, then v2 models on the 20 busiest (2.5 min)
uv run dockwise eval backtest --origins 104 --tag baselines_lag0
uv run dockwise eval backtest --origins 104 --lag-days 7 --tag baselines_lag7
uv run --extra legacy dockwise eval backtest --origins 104 --legacy --tag v2_vs_baselines_lag0

# section 5: AIS days. The full build, then the 61 tuning-period days compared with BTS
uv run dockwise ingest noaa-ais 2024-01-01 2026-09-30 --workers 4     # about 260 GB downloaded, 12 GB kept
uv run dockwise ingest noaa-ais 2021-07-27 2021-11-23 --every 7       # Tuesdays
uv run dockwise ingest noaa-ais 2021-10-16 2021-10-24                 # nine consecutive days
uv run dockwise ingest noaa-ais 2021-12-07 2023-03-28 --every 14
uv run dockwise labels build 2021-07-01 2026-09-30                    # classifies every downloaded day
uv run dockwise labels validate

# the models, the experiment scripts and the figures
uv run dockwise models run                                            # labels, queue, wait, remaining, anomaly
uv run python docs/experiments/scripts/exp01_register.py              # each script names its experiment
uv run --with matplotlib python docs/make_figures.py .

# serving and the advisor's held-out test
uv run dockwise serve publish --as-of 2026-09-30
uv run dockwise eval nlp --eval-dir tests/data/nlp_eval_v2 --note "..."  # say whether the set was unseen
uv run dockwise serve api                                             # http://127.0.0.1:8000/docs
cd frontend && npm ci && npm test && npm run dev                      # 109 tests; the live contract tests need the API
```

Reports are written under `data/processed/` (not tracked by git); the ones
worth keeping are copied to [experiments/results/](experiments/results/).
Without the neighbour ports or the country outlines the label build still runs.
It logs a warning, and ships bound for foreign ports can then be charged to US
ones.

## Appendix B. Map of the new code

The full map, with what each module reads and writes, is in
[ARCHITECTURE.md](ARCHITECTURE.md#code-map).

| Path | Purpose |
|---|---|
| `src/dockwise/ingest/` | `portwatch`, `bts`, `noaa_ais`, `geofences`, plus the ArcGIS and HTTP helpers |
| `src/dockwise/ports/registry.py` | the single port table |
| `src/dockwise/labels/` | `states` (hourly classification), `vessels` (container register), `episodes` (waits and berths), `port_day` (the label table), `validate` (against BTS), `reference` (geography: docks, anchorages, foreign ports and waters) |
| `src/dockwise/models/` | `queue_forecast`, `wait_time`, `remaining_wait`, `anomaly`, `labels_card`, and the shared `common` and `features` |
| `src/dockwise/evaluation/` | `metrics`, `baselines`, `tiers`, `legacy` (runs v2's own models), `run` (the backtest) |
| `src/dockwise/serving/` | `snapshot` (publish and load), `service` (every read the API and advisor make), `glossary` |
| `src/dockwise/api/`, `advisor/`, `nlp/` | the HTTP API; the advisor's dialogue, tools, templates, number check and providers; the port resolver, intent model and NLP evaluation |
| `src/dockwise/cli.py` | every job as a command |
| `frontend/` | Vite, React 19 and TypeScript; reads only the API |
| `tests/` | pytest on synthetic data; `tests/data/nlp_eval*` are the held-out NLP test sets |
| `docs/experiments/` | the write-ups, their scripts, and kept results |
| `docs/REVIEW.md` | the defects the December 2026 review found, and their fixes |
| `.github/workflows/ci.yml` | Python lint and tests, legacy compile check, frontend type check, lint, tests and build |
