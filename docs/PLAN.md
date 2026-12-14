# DockWise v3: audit, evidence and plan

Written 10 December 2026 on branch `v3-foundation` of the fork. Nothing on this
branch has been committed or pushed yet.

Every number below marked *measured* was produced by code in this branch and can
be reproduced with the commands in [Appendix A](#appendix-a-reproduce-everything).
Hosting prices and third-party terms were researched this week and should be
re-checked before money is committed.

---

## 1. The short version

1. **v2 does not measure congestion.** Its "congestion score" is how many ships
   *arrived* at a port compared with what a model expected. Arrivals are demand.
   Congestion is ships that cannot get a berth and have to wait.
2. **v2's forecasting models add nothing over a trivial average.** On the 20
   busiest ports, a plain weekday average has the lowest error; the deployed
   Ensemble is worse than either of its own two components (*measured*).
3. **The reported accuracy does not survive a baseline.** Scored exactly the way
   v2 scores itself, the Ensemble gets 65.6% of tiers right. Answering "MEDIUM"
   every time gets 66.4% (*measured*).
4. **The reason is the data, not the modelling.** Daily port calls behave like
   random arrivals around a slowly moving average. The best models are already
   at the error that pure chance would leave. There is no daily signal left to
   find, at any port.
5. **Real congestion can be measured, for free.** From NOAA's public AIS archive
   I built a pipeline that counts ships waiting at each US port. It tracks the
   official US DOT queue count with a correlation of **0.95 at Los Angeles-Long
   Beach** (while that queue was visible from shore) and **0.985 at Savannah**
   over 20 months, and **0.97 at Savannah on 2024-2025 days held back** until
   every threshold was fixed (*measured*).
6. **The live vessel feed is about to disappear.** aisstream.io, which powers
   the live map, has announced it shuts down on **31 December 2026** and has
   stopped issuing keys. A replacement must be wired in this month.
7. **Recommendation.** Change the target from "arrivals vs forecast" to "ships
   waiting and hours waited", keep PortWatch as demand context, serve
   precomputed results from Postgres with history in Parquet, and run it on the
   Google Cloud footprint the project already has for roughly $0-5 a month.

What is already built on this branch is listed in [section 11](#11-roadmap).

---

## 2. What exists today (v2)

| Part | What it is |
|---|---|
| Data | IMF PortWatch daily port calls for 118 US ports and 28 chokepoints, 2019 onward, in Supabase Postgres |
| Models | Prophet, XGBoost, ARIMA and an "Ensemble" (0.6 Prophet + 0.4 XGBoost + momentum), fitted inside API requests |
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
* `model_comparison.py` never evaluates the Ensemble, the default model.
* `feature_engineering.py` is not used by any model.
* Twelve chokepoint features were added to XGBoost with no ablation; their
  correlations with the target are below 0.15 and three different Suez lags are
  used in three places.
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
* Variance divided by mean is 0.93-1.0. That is the signature of Poisson
  arrivals: independent random events around an average rate.

### 4.2 v2 models against trivial baselines

Rolling-origin backtest, 20 busiest ports, 26 weekly origins, 7 days ahead,
3,640 predictions, every model given exactly the same history. v2's models are
imported from `legacy/backend/forecasting.py` unchanged.

![v2 models against trivial baselines](img/v2_vs_baselines.png)

| Model | RMSE | MASE | Skill vs "same weekday last week" |
|---|---|---|---|
| Weekday average (trivial) | **2.307** | 0.719 | 0.467 |
| v2 XGBoost | 2.316 | 0.725 | 0.464 |
| v2 Prophet | 2.317 | 0.729 | 0.463 |
| 90-day mean (trivial) | 2.341 | 0.746 | 0.452 |
| v2 Ensemble (the deployed default) | 2.404 | 0.756 | 0.422 |
| Same weekday last week | 3.162 | 0.967 | 0 |

Paired differences in RMSE, with 95% intervals from resampling whole origins:

| Comparison | Difference | 95% interval | Reading |
|---|---|---|---|
| v2 Prophet − weekday average | +0.010 | −0.022 to +0.036 | indistinguishable |
| v2 XGBoost − weekday average | +0.009 | −0.028 to +0.042 | indistinguishable |
| v2 Ensemble − weekday average | +0.097 | +0.052 to +0.147 | Ensemble is worse |
| v2 Ensemble − v2 Prophet | +0.087 | +0.060 to +0.119 | Ensemble is worse than its own main component |

The momentum term the Ensemble adds is fitted to noise, and it costs accuracy.

Across all 118 ports and 104 weekly origins the same picture holds: the best
model's RMSE is 1.224, a forecaster that already knows the surrounding 4-week
average gets 1.250, and pure Poisson noise would give 1.326. Hiding the most
recent 7 days of data (the real publication lag) changes the error from 0.738
to 0.740 MAE. Nothing recent carries information, because there is none to carry.

### 4.3 Tier accuracy on v2's own label

| Predictor | Tier accuracy | Kappa (agreement beyond chance) |
|---|---|---|
| Always answer MEDIUM | **66.4%** | 0.000 |
| v2 XGBoost | 66.5% | 0.032 |
| v2 Prophet | 66.2% | 0.006 |
| v2 Ensemble | 65.6% | 0.019 |

HIGH days are the ones that matter. The Ensemble catches 4% of them.

With a label that does not depend on any model (next week's total against the
port's own 20th and 80th percentile over the previous year), no forecaster
beats "always MEDIUM" on accuracy either, and the best weighted kappa is 0.16.

### 4.4 What follows

* More modelling effort on daily port calls cannot pay off. The ceiling has been
  reached by an average.
* The project needs a different quantity to predict: one that has persistence
  and that means congestion. A queue is both.

---

## 5. The new approach

### 5.1 Target: the queue

For each port and day:

| Metric | Meaning |
|---|---|
| `waiting_mean`, `waiting_max` | average and peak number of cargo ships and tankers waiting |
| `waiting_cargo_mean`, `waiting_large_cargo_mean`, `waiting_tanker_mean` | the same by class (large = 200 m and over, the nearest free proxy for container ships) |
| `at_berth_mean` | ships alongside |
| `queue_share` | waiting / (waiting + at berth) |
| `berth_arrivals`, `wait_hours_mean`, `wait_hours_p90` | ships that got a berth that day and how long they had waited |

### 5.2 How it is measured

Source: NOAA MarineCadastre AIS, one file per day for US waters (Alaska excluded), 2015 to
September 2026, public domain. Each 250 MB file is reduced to cargo and tanker
positions (10 MB) in about two seconds. Then, per vessel per hour:

* **berth**: stationary within 500 m of a USACE dock, or stationary and
  reporting "moored";
* **waiting**: within 60 nm of a port and going nowhere, either stationary in a
  NOAA anchorage polygon or covering less than 1.25 nm per hour over a 4-hour
  window (this catches ships drifting offshore without anchoring);
* **moving**: everything else.

A waiting ship is charged to the port it is most plausibly waiting for: among
ports within 60 nm, the one with the most calls by that vessel class divided by
distance squared. "Nearest port" is wrong in exactly the important case: the
container ships drifting off Los Angeles in 2021 were nearer to the El Segundo
oil terminal.

### 5.3 Does it measure the right thing?

The US DOT Bureau of Transportation Statistics publishes "containerships
awaiting berth" for LA-LB and Savannah, counted by the local marine exchanges.
It is the only independent measurement of this quantity.

![AIS-derived queue against the official count](img/queue_validation.png)

| Port and period | Days compared | Official mean | This pipeline | Correlation | Mean gap |
|---|---|---|---|---|---|
| LA-LB, July to mid-November 2021 | 20 | 57.7 | 61.0 | **0.953** | 5.5 ships |
| Savannah, July 2021 to March 2023 | 56 | 17.0 | 18.6 | **0.985** | 2.2 ships |
| LA-LB after 16 November 2021 | 36 | 30.8 | 15.9 | 0.651 | 18.9 ships |
| **Held out:** Savannah, October 2024 to March 2025 | 11 | 9.5 | 11.7 | **0.969** | 2.3 ships |
| **Held out:** LA-LB, October 2024 to March 2025 (no queue) | 11 | 0.7 | 3.8 | not meaningful | 3.2 ships |

The last two rows are days from 2024-2025 that were downloaded only after every
threshold was fixed. Savannah's February 2025 spike (official 20) is reproduced
at 20 large cargo ships. At LA-LB, where the official count was 0-2 throughout,
the pipeline reads 1-7: a background of bulk carriers and other non-container
cargo ships at anchor, which the official container-only series does not count.

What should be said plainly about these numbers:

* The rules were first set by inspecting a single day (19 October 2021). The
  60 nm radius was then widened from 40 nm after seeing that Savannah's 2022
  queue anchored further out than the rule allowed. That one parameter was
  therefore tuned on the Savannah series; the LA-LB result did not move.
* From 16 November 2021 LA-LB ships were told to wait far offshore. Shore
  receivers cannot see them, so NOAA-based counts fall while the official count
  keeps rising. This is a limit of the source, visible in the figure, and the
  reason a satellite-capable live feed matters for that one port.
* The pipeline counts all cargo ships; the official series counts container
  ships. Levels agree only because at these two ports the queue was almost all
  container ships.
* Flow metrics (arrivals, hours waited) are implemented but only checked on
  nine consecutive days. Berth arrivals are over-counted where ships shift
  between docks on a river. They need the merge rule in Phase 1 before use.
* In nine consecutive days, 78% of waits that ended in a berth berthed at the
  port the attribution rule chose. Most of the rest are shared anchorages
  (Galveston Bay serving Houston, Texas City and Galveston).

### 5.4 Products and scope

| Product | Ports | Source | Status of the evidence |
|---|---|---|---|
| **Queue monitor**: ships waiting, at berth, hours waited, now and historically | the 25-30 ports and port complexes where queues occur | NOAA AIS for history, a live AIS stream for today, same classifier | Validated against the official series |
| **Queue outlook**, 1 to 14 days | same | queue history, berth occupancy, inbound ships, weather | To be proven in Phase 2. Ships only if it beats "tomorrow equals today" |
| **Demand context**: is traffic above or below normal | the 18 ports with at least 3 calls a day | PortWatch | Weekly level only. No daily "forecast" |
| **Advisor** | all of the above | the tables, not free text | Rebuilt on tool calls, section 5.7 |

The other 90 ports are shown with their data and the label "too little traffic
to forecast". Saying so is more useful than a score.

Shared anchorages are reported as a complex (Galveston Bay, Lower Mississippi,
Puget Sound, Sabine-Neches, Columbia River, Delaware River), because the data
cannot say which berth a waiting ship is for until it moves.

### 5.5 Modelling plan

1. **Baselines first.** For a queue, "tomorrow equals today" is strong. Also a
   7-day mean and a weekday profile. These are the bar.
2. **A queue-balance model.** Queue tomorrow = queue today + arrivals − ships
   taken to berth. Arrivals from the weekday profile, service from recent berth
   throughput. A few parameters per port, easy to explain.
3. **One pooled gradient-boosted model** across ports with quantile loss, so
   small ports borrow strength from large ones. Features: queue level and
   change, berth occupancy, recent arrivals, PortWatch calls, wind and wave
   forecasts (pilotage stops above thresholds), holidays, and from the live
   feed, ships inbound with a declared destination.
4. **Chokepoint features only if an ablation shows a gain.**
5. **Tiers from the port's own history**: HIGH is above the 80th percentile of
   that port's queue over the trailing two years. No model in the definition.

### 5.6 Evaluation protocol

Implemented in `src/dockwise/evaluation` and used for every number in section 4.

* Rolling origins on every weekday, with the real publication lag hidden.
* Every model and baseline sees identical history; comparisons are paired.
* Metrics: MAE, RMSE, WAPE, MASE, pinball loss and interval coverage. No MAPE,
  which is undefined on zero days.
* Skill is reported against the best trivial baseline with a 95% interval from
  resampling whole origins.
* Tiers: accuracy next to "always the most common tier", plus weighted kappa.

**Release gate.** A model is deployed only if its skill against the best
baseline is positive with an interval that excludes zero, at horizons of 3 days
or more, on at least 10 ports. Otherwise the product shows the measured queue
and no forecast, and says so.

### 5.7 The advisor

* Replace the hand-built context string and keyword router with tool calls
  against the same tables the dashboard reads (`get_port_queue`,
  `get_port_history`, `compare_ports`, `get_weather`). Every number in an answer
  then has a source row.
* The three "agents" are deterministic functions with fixed weights. Call them
  what they are: one risk calculation plus one LLM summary. If weights are
  wanted, fit them against observed queue changes.
* Per-session memory (done), a rate limit per IP, and a daily spend cap.
* Keep Groq: the weakness was grounding, not the model.

---

## 6. Data sources

**Use now**

| Source | Gives | Cadence | Cost / licence | State |
|---|---|---|---|---|
| NOAA MarineCadastre AIS | ground-truth queue labels, 2015 on, US waters except Alaska | quarterly, 3-5 months behind | free, public domain | ingested and validated |
| NOAA anchorage areas | 679 polygons | static | free | ingested |
| USACE docks | 9,491 berth points (of 20,573 facilities) | static | free | ingested |
| BTS Supply Chain and Freight Indicators | official queue counts for LA-LB and Savannah, anchored ships by coast, monthly TEU for 9 ports | weekly | free | ingested |
| IMF PortWatch | daily calls and tonnage, chokepoint transits, 132 disruption events | weekly, about 6 days behind | free | ingested with revision history |

**Add next**

| Source | Gives | Notes |
|---|---|---|
| Open Waters AIS | live positions, destination and ETA; replaces aisstream.io | free personal tier: 2 streams, 400 square degrees each, 50 messages a second. I have confirmed the documented endpoints and limits, not a live connection: that needs a token (section 12) |
| Open-Meteo | wind, waves, visibility; history and forecast | free for non-commercial use, 10,000 calls a day |
| NOAA CO-OPS, NDBC, NWS alerts, NHC | water levels, buoys, port closures, storms | free |
| Global Fishing Watch port visits | an independent set of port-visit events to cross-check berth detection | free, non-commercial, 72-hour delay |

**Considered and set aside**

| Source | Reason |
|---|---|
| Kpler, MarineTraffic, Spire | enterprise pricing |
| AISHub | requires contributing your own receiver |
| Port of LA Signal, Marine Exchange of Southern California | login and bot protection |
| BTS dwell-time datasets | national only, end in 2023 |
| Census port-level trade | monthly, two months late; useful for a report, not for operations |

**One thing to start immediately.** NOAA's archive has no destination or ETA.
Those exist only in the live stream, and a stream that is not stored cannot be
backfilled. Archiving the live feed from the first day is what makes
"ships inbound to this port" a usable feature six months from now.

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
| Serving database | Supabase Postgres, free tier (500 MB) | already in use; PostGIS available |
| History and model files | Cloudflare R2 (10 GB free, no egress fees) | Parquet, read with DuckDB |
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

Two stores, each doing what it is good at.

**Object storage (Parquet): everything historical and everything large**

```
raw/        portwatch/daily_ports/vintage=<UTC stamp>.parquet    every pull kept
            bts/, geofences/
interim/    ais_positions/date=YYYY-MM-DD.parquet                11 MB a day
            vessel_hours/date=YYYY-MM-DD.parquet                 1.5 MB a day
processed/  labels/port_day.parquet, labels/episodes.parquet
            backtests/<tag>/, forecasts/run=<stamp>/, models/<name>/<version>/
```

* A year of filtered positions is about 4 GB; a year of hourly states is 0.55 GB.
* **Pulls are never overwritten.** v2 inserted new rows and ignored conflicts,
  so when PortWatch revised a number the old one stayed forever. Here each pull
  is a new file stamped with its time; readers take the latest value per port
  and date, and can ask for the data "as of" any past moment. That is what makes
  an honest backtest possible.

**Postgres: only what the API serves**

| Table | Rows | Notes |
|---|---|---|
| `ports` | 118 | the registry, generated from PortWatch |
| `port_daily_metrics` | about 350,000 | calls, queue metrics, tier; one wide row per port-day |
| `forecast_runs`, `forecasts` | small | every published forecast kept, so it can be scored later |
| `port_visits`, `anchorage_waits` | grows | partitioned by month, BRIN index on time |
| `vessel_latest` | about 5,000 | one row per ship in view, upserted by the collector |
| `job_runs` | small | what ran, when, how many rows, pass or fail |

Postgres stays far below 500 MB because positions never enter it.

**Why not something else.** Timescale is no longer offered on Supabase's
current Postgres and native partitioning is enough at this size. DynamoDB and
MongoDB give up SQL and PostGIS for scale this project does not have. A
warehouse (BigQuery, Snowflake) is a larger bill for the same queries DuckDB
runs on a laptop.

Schema changes go through migration files in the repo (Alembic or plain SQL),
not ad-hoc statements.

---

## 9. Operating it

**Jobs.** Each is one `dockwise` command, so a failure in production can be
re-run on a laptop unchanged.

| Job | When | Command |
|---|---|---|
| PortWatch pull (45-day window to catch revisions) | daily | `dockwise ingest portwatch` |
| BTS pull | weekly | `dockwise ingest bts` |
| Hourly states and port-day from the live archive | hourly | `dockwise labels build` |
| NOAA backfill and reconciliation with live-derived labels | quarterly | `dockwise ingest noaa-ais`, `dockwise labels build` |
| Forecast | daily | to be added in Phase 2 |
| Score past forecasts against actuals | daily | to be added in Phase 2 |
| Backtest and retrain | monthly, or when the scored error drifts | `dockwise eval backtest` |

**Knowing when it breaks**

* Each job pings a dead-man's switch (healthchecks.io) on success. Silence
  raises the alarm. This also covers the job that never started, which an
  error email cannot.
* Data checks that fail the job: row count against the source's own count
  (already done for PortWatch), no gaps in dates, freshness limits, AIS hours
  observed per day, ports with zero vessels.
* Sentry for exceptions in the API and collector; an uptime check on the API.
* A `/status` page fed by `job_runs`: last success and data freshness per
  source. The dashboard shows "data as of" on every panel.
* Ingest errors are loud. v2 logged and continued, which is how a broken weekly
  job went unnoticed.

**Change control.** CI on every push runs lint and tests (added on this
branch). Deploys only from `main`. Model files are versioned with the backtest
report that justified them; rollback is pointing the API at the previous
version.

**Cost guard.** Budget alert at $10. LLM spend cap. R2 lifecycle rule moving
raw files older than a year to infrequent access.

**Upkeep, realistically.** A quarterly hour for the NOAA backfill, a monthly
look at the scored forecasts, and dependency updates. GitHub disables scheduled
workflows after 60 days without a commit, which is one more reason to move the
schedule to Cloud Scheduler.

---

## 10. Other design changes

**Backend**

* No model fitting in request handlers. Jobs write results; the API reads rows.
  Responses become fast, cacheable and identical for every user.
* One package (`src/dockwise`) with a CLI, replacing loose scripts that import
  each other by path. `uv` with a lockfile replaces unpinned requirements.
* One port registry (`dockwise ports export` writes the JSON the frontend
  imports). This removes the 36 coordinate mismatches and the duplicate alias
  lists, and carries a display-name override for PortWatch's mislabelled
  Freeport.
* Destination text resolved by UN/LOCODE and exact aliases, not substrings.
* Typed responses that distinguish "no data", "stale" and "error" from real values.
* Authentication on anything that costs money or changes state; a rate limit
  everywhere else.

**Frontend**

* Vite and TypeScript in place of Create React App (no longer maintained).
* Split `App.jsx` by route; data fetching through TanStack Query (cancellation,
  caching, retries, stale handling) in place of the hand-written `useFetch`.
* Live map: send changes instead of the full list, render markers on canvas.
* Tier thresholds, colours and labels in one module.
* Every panel shows its "as of" time and an explicit unavailable state. A
  failure must never look like a calm port.
* An error boundary, and a few end-to-end tests on the main flows.

**Repository**

* Done: the directory named `venv2` was the application, not a virtual
  environment. The v2 backend now lives in `legacy/backend/` and the React app
  in `frontend/`. Delete `legacy/` once v3 serves traffic.
* Remove the tracked `.bak` file and the dead component.
* Rewrite the results sections of `REPORT.md` and `TECHNICAL_REPORT.md` from the
  backtest reports. The current accuracy claims cannot be reproduced.

---

## 11. Roadmap

**Phase 0. Foundation (done on this branch)**

- [x] Audit of backend, frontend, evaluation and operations
- [x] `dockwise` package, CLI, lockfile, 34 tests, lint, CI workflow
- [x] Ingest: PortWatch with revision history, BTS, NOAA AIS, anchorages, docks
- [x] Evaluation harness; v2 models reproduced and compared with baselines
- [x] Queue labels from AIS, validated against the official series
- [x] Port registry
- [x] Eight defects fixed in the existing app (section 3.3)

**Phase 1. Live feed and label history (now; hard deadline 31 December 2026)**

- [ ] Open Waters token; confirm the stream format against `ais_consumer.py`;
      re-draw the subscription as port-approach boxes (the current five boxes
      total about 890 square degrees, over the free tier's 800)
- [ ] Collector writes hourly Parquet and `vessel_latest`; nothing held only in memory
- [ ] Backfill NOAA 2019 to September 2026: about 700 GB transferred at roughly
      1 GB a minute, 12 hours unattended, 30 GB kept
- [ ] Learn attribution from observed wait-then-berth sequences; define port
      complexes; add a proper maritime-boundary layer
- [ ] Berth merge rule; validate port calls against PortWatch counts

*Exit:* live map works on 1 January; correlation with BTS holds across the full
2021-2026 overlap, not only the 74 days sampled so far; port-day table complete
for 2019 onward.

**Phase 2. Queue outlook**

- [ ] Baselines, queue-balance model, pooled quantile model
- [ ] Backtest report per port and horizon; apply the release gate
- [ ] Daily forecast job and daily scoring job

*Exit:* a written go or no-go per port, from the gate in section 5.6.

**Phase 3. Serving**

- [ ] Postgres schema and migrations; loader jobs
- [ ] v3 API (read-only, typed, cached) and `/status`
- [ ] Advisor on tool calls with rate limit and spend cap

**Phase 4. Frontend**

- [ ] Vite and TypeScript, routes, shared registry, honest empty and error states
- [ ] Queue monitor view (map of waiting ships, queue history, hours waited)

**Phase 5. Operations**

- [ ] Infrastructure as code; Cloud Scheduler and Cloud Run Jobs; VM for the collector
- [ ] Dead-man's switches, Sentry, budget alerts, runbook

**Phase 6. Write-up**

- [ ] Replace the results in the two reports with reproducible ones, including
      the negative result on arrivals forecasting. It is a real finding and a
      stronger capstone story than the original claim.

---

## 12. What I need from you

| Decision | My recommendation |
|---|---|
| **AIS provider token.** Sign-up is in your name, so I cannot do it | Open Waters free personal tier, this week. Everything else in Phase 1 can proceed in parallel |
| **Cloud** | Stay on Google Cloud (section 7). Say so if AWS experience is the goal and I will build the lean AWS variant instead |
| **Commit and push** | Nothing is committed. I suggest three commits on `v3-foundation` (legacy fixes, v3 package, docs) and a pull request to your fork's `main` |
| **Telling the team** | The fixes in section 3.3 and the aisstream deadline affect the upstream repo too. A pull request upstream for those is worth sending soon |
| **Scope** | Confirm the reduction from 118 forecast ports to the queue ports plus 18 demand ports |

---

## Appendix A. Reproduce everything

```bash
uv sync                                   # Python 3.11+, creates .venv
uv run pytest -q                          # 34 tests
uv run dockwise ingest portwatch --full   # 341,610 rows, about 10 s
uv run dockwise ingest geofences
uv run dockwise ingest bts

# section 4: baselines on all ports, then v2 models on the 20 busiest (2.5 min)
uv run dockwise eval backtest --origins 104 --tag baselines_lag0
uv run dockwise eval backtest --origins 104 --lag-days 7 --tag baselines_lag7
uv run --extra legacy dockwise eval backtest --origins 104 --legacy --tag v2_vs_baselines_lag0

# section 5: queue labels and the comparison with the official series
uv run dockwise ingest noaa-ais 2021-10-16 2021-10-24                 # nine consecutive days
uv run dockwise ingest noaa-ais 2021-07-27 2021-11-23 --every 7       # Tuesdays
uv run dockwise ingest noaa-ais 2021-12-07 2023-03-28 --every 14
uv run dockwise ingest noaa-ais 2024-10-01 2024-12-24 --every 14      # held-out days
uv run dockwise ingest noaa-ais 2025-01-07 2025-03-25 --every 14
uv run dockwise labels build 2021-07-01 2025-03-31                    # about 40 s
uv run dockwise labels validate
uv run --extra legacy python docs/make_figures.py .                   # the two figures
```

Reports are written under `data/processed/` (not tracked by git).

## Appendix B. Map of the new code

| Path | Purpose |
|---|---|
| `src/dockwise/ingest/` | `portwatch`, `bts`, `noaa_ais`, `geofences`, plus the ArcGIS and HTTP helpers |
| `src/dockwise/ports/registry.py` | the single port table |
| `src/dockwise/labels/` | `states` (hourly classification), `episodes` (waits and berths), `port_day` (the label table), `validate` (against BTS), `reference` (geography) |
| `src/dockwise/evaluation/` | `metrics`, `baselines`, `tiers`, `legacy` (runs v2's own models), `run` (the backtest) |
| `src/dockwise/cli.py` | every job as a command |
| `tests/` | metrics, baselines, label rules, ingest |
| `.github/workflows/ci.yml` | lint, tests, legacy compile check |
