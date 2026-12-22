# DockWise v3 architecture

How the system is put together, from the raw AIS files to the answer on the
screen. The high-level view comes first, then each stage in detail: what goes in,
what comes out, the rules and their constants, the command that runs it and the
code that implements it. The reasons behind the design are in
[PLAN.md](PLAN.md); the measurements that test each part are in
[experiments/](experiments/README.md).

Everything runs on one laptop today. Nothing is deployed yet (section
[Where it runs](#where-it-runs)).

---

## The short version

DockWise measures how many cargo ships and tankers are **waiting for a berth**
at each US port, every day, from public AIS positions. It forecasts that queue,
estimates how long a ship arriving now would wait, flags unusual days, and
answers questions about all of it in plain English without inventing numbers.

```
 public sources                       batch pipeline (CLI)                                serving
 ──────────────                       ────────────────────                                ───────
 NOAA AIS daily files ─┐
 USACE docks ──────────┤  ingest ──> labels ──────────────> models ──────────────> snapshot ──> API ──> frontend
 NOAA anchorages ──────┤   │         │ hourly states        │ queue forecast        │ (one       │      (React)
 IMF PortWatch ports ──┤   │         │ episodes             │ waiting time          │  data      │
 BTS official counts ──┘   │         │ port-day panel       │ anomaly flags         │  date)     └──> advisor
                           │         │ validation vs BTS    │ model cards + gates   │                 (intents,
                           v         v                      v                       v                  ports, tools,
                      data/raw   data/interim          data/processed/models   data/processed/      number check,
                                 data/processed/labels                         serving/snapshots     optional LLM)
```

Four ideas hold it together:

1. **The target is the queue, measured, not predicted.** A port is congested
   when ships cannot get a berth and wait. v2 scored "congestion" as more
   arrivals than usual, which is a different thing (PLAN.md section 3).
2. **Every model must beat a trivial baseline to be served.** Each model writes
   a card with its backtest and a gate decision; the API shows only what passed,
   and says so when nothing did.
3. **The serving layer reads one frozen snapshot.** The API, the advisor and
   the frontend never touch the pipeline's working files, so they always agree
   on one data date, and the snapshot folder can be copied to object storage
   as is.
4. **Numbers come from code; language comes last.** The advisor answers from
   typed tool calls over the snapshot. A template writes the answer, or an
   optional language model does; in both cases every number is checked against
   the tool results before it is shown.

---

## Where it runs

| Part | Today | Planned (PLAN.md section 7) |
|---|---|---|
| Batch pipeline | laptop, `uv run dockwise ...` | a scheduled job (GitHub Actions or a small VM) |
| Raw and interim data (about 260 GB of downloads for 2024 to September 2026, reduced to about 12 MB a day) | `data/` on the laptop | object storage (R2 or S3); raw files can be re-downloaded |
| Snapshot | `data/processed/serving/` | the same folder in object storage |
| API | `uv run dockwise serve api` on 127.0.0.1 | one container (Cloud Run or similar), max instances capped |
| Frontend | `npm run dev` on localhost | static hosting |
| Language model | off (template answers) | opt-in: Anthropic, Groq or a local Ollama; no paid call is made unless configured |

The data directory can be moved with `DOCKWISE_DATA_DIR`. The API binds to
127.0.0.1 by default and allows CORS only from localhost origins
(`DOCKWISE_CORS_ORIGINS` changes that).

---

## Code map

```
src/dockwise/
  cli.py            every job is a command: dockwise <group> <command>
  config.py         data directories
  ingest/           downloads: noaa_ais, portwatch, geofences (USACE docks, NOAA anchorages, country outlines), bts, http, arcgis
  ports/registry.py the 118 PortWatch US ports, with fixes (misspellings, wrong states) and regions
  labels/           states.py (hourly), vessels.py (container-ship register), episodes.py, port_day.py, reference.py (geometry), validate.py (vs BTS)
  models/           common.py (panel, cards), features.py, queue_forecast.py, wait_time.py, remaining_wait.py, anomaly.py, labels_card.py
  evaluation/       metrics.py, baselines.py, tiers.py, run.py (v2 against baselines), legacy.py (v2 code runner)
  serving/          snapshot.py (publish, load), service.py (every read the API and advisor make), glossary.py
  api/app.py        FastAPI, /api/v3
  advisor/          agent.py (dialogue), tools.py, offline.py (templates), grounding.py, providers.py
  nlp/              ports.py (port resolver), intent.py (intent models), evaluate.py (held-out evaluation)
frontend/           Vite + React 19 + TypeScript, reads only the API
tests/              pytest, on synthetic data; tests/data/nlp_eval* are the held-out NLP test sets
legacy/             the v2 backend and frontend, kept for comparison
docs/               PLAN.md, this file, experiments/, research/
```

---

## Ingest

| Source | Command | Writes | Notes |
|---|---|---|---|
| NOAA MarineCadastre AIS, one file per day for US waters | `dockwise ingest noaa-ais START END --workers 4` | `data/raw/noaa_ais/` (deleted after reduction), `data/interim/ais_positions/date=YYYY-MM-DD.parquet` | about 250 MB a day in, about 12 MB out: cargo (AIS types 70-79) and tanker (80-89) positions only. Tries 4 times. DuckDB in memory, 2.5 GB and 2 threads per day |
| IMF PortWatch | `dockwise ingest portwatch` | `data/raw/portwatch/` (ports database, daily port calls, daily chokepoints, disruptions) | the port list; its disruption events name matching flags and give a comparison score (they are AIS-derived, so they are not the test) |
| IMF PortWatch, ports of the neighbouring countries | `dockwise ingest neighbour-ports` | `data/raw/portwatch/ports_database_neighbours.parquet` | 99 ports in Canada, Mexico, the Bahamas, Cuba, the Dominican Republic and the British Virgin Islands. US shore receivers see ships bound for them, and those ships are not in a US queue |
| USACE docks, NOAA anchorages | `dockwise ingest geofences` | `data/raw/geofences/docks.parquet`, `anchorages.parquet` | berth and anchorage geometry |
| Natural Earth country outlines | `dockwise ingest countries` | `data/raw/geofences/countries.parquet` | whose waters a position is in |
| BTS freight indicators | `dockwise ingest bts` | `data/raw/bts/freight_indicators.parquet` | the only official count of port queues: container ships awaiting berth at LA-LB, at Savannah, at all other ports and in all, and anchored off each coast |

The archive is published quarterly, so the newest day available is about two and
a half to five months old. Every answer says which day it describes (see
[Freshness](#freshness)). A live feed (`docs/research/06-implementation-patterns.md`,
section 3) is the planned way to close that gap; its source is still open
([PLAN.md, section 12](PLAN.md#12-open-decisions)).

---

## Labels

The ground truth: what each ship was doing, every hour, and what that adds up to
per port and day. Run with `dockwise labels build START END`; check against the
official series with `dockwise labels validate`.

### Hourly states

`labels/states.py` writes `data/interim/vessel_hours/` (one file per day), one
row per ship per hour it was seen. Ships known to be shorter than
`MIN_LENGTH_M` = 100 m are left out: supply vessels, dredges and other local
craft carry cargo and tanker AIS types too, and sit in one place for months.
Ships that never report a length are kept.

| State | Rule (constants in `states.py` and `labels/reference.py`) |
|---|---|
| `berth` | stationary (median speed in the hour at most `STILL_KN` = 0.5 kn) and either within `BERTH_DOCK_M` = 500 m of a USACE dock or reporting navigation status "moored". Inside a NOAA anchorage polygon "moored" does not count, and neither does a dock if the ship reports "at anchor" |
| `waiting` | within `PORT_RADIUS_NM` = 60 nm of a port and going nowhere: stationary inside a NOAA anchorage polygon, or at most `LOITER_KN` = 3 kn while covering at most `LOITER_NM_PER_HOUR` = 1.25 nm per hour over the 2 hours either side (drifting ships that never anchor) |
| `moving` | everything else |

**Which port** (`labels/reference.py`). A ship at a berth is at the nearest port.
A waiting ship is charged to the port it is most plausibly waiting for: among
ports within 60 nm, the one with the most calls by that vessel class divided by
distance squared. The nearest port is wrong for waiting ships exactly when it
matters: in 2021 the container ships drifting off Los Angeles were nearer the El
Segundo oil terminal.

Two rules keep foreign queues out of the US counts, and a ship caught by either
is charged to no port:

* The 98 ports of neighbouring countries are candidates too (the file has 99, but
  lists Port Angeles, Washington, as Canadian). A ship at a foreign
  berth, or waiting for a foreign port, is not counted, unless it is waiting
  inside a US anchorage.
* A ship in foreign waters is never charged to a US port. Its position is tested
  against the country outlines, and in the Salish Sea against the treaty
  boundary. Within 500 m of a USACE dock the ship is at a US dock whatever the
  outline says, because the outlines are too coarse for the Detroit and St.
  Clair rivers.

`large` marks ships of 200 m and over. It is only a
rough proxy for container ships, because AIS types 70-79 lump all cargo ships
together; the ship register below does the job properly.

Columns: `mmsi, hour, n_points, lat, lon, sog, nav_status, vessel_type,
length_m, draft_m, vessel_name, imo, span_h, extent_nm, vessel_class (cargo |
tanker), large, dock_m, anchorage_id, state, port, port_nm, near_port`. `near_port`
is true when the ship is within 60 nm of a US port, whatever it was doing. The
tests for feed gaps and for port coverage count those hours.

### Container ships

`labels/vessels.py` writes `data/processed/labels/vessels.parquet`, one row per
cargo ship seen at a berth, with a `container` tag. The official queue counts
are of container ships only, so this tag is what makes the AIS count comparable.

The USACE dock list's purpose text cannot be used for this: it is stale for many
container berths (a Tacoma container terminal is listed for lumber) and missing
for others. Instead the docks are scored from the ships that use them:

1. Each cargo-ship berth hour is assigned to the nearest USACE dock point within
   `DOCK_RADIUS_M` = 1 km.
2. Ships whose names carry a container-line brand (MSC, MAERSK, CMA CGM, COSCO,
   EVER, ONE and others in `LINER_NAME`) are weak labels.
3. A dock's score is the liner-named share of its berth hours, with
   `PRIOR_HOURS` = 24 added to the denominator so a dock seen once cannot score
   1.0. Docks scoring at least a dock share are container docks.
4. A ship is a container ship when at least a ship share of its berth hours
   near a dock are at container docks.
5. The two shares are chosen at every build from `THRESHOLD_GRID`: the setting
   that finds the most held-out liner-named ships (below) while tagging at most
   `MAX_OTHER_TAGGED` = 1% of ships named as car carriers or bulkers. On the
   full build that is a dock share of 0.15 and a ship share of 0.5. BTS data
   never enter the choice.

`vessels.check()` grades the rule without using a ship's own label: docks are
scored with a fifth of the liner-named ships held out, and those ships are then
tagged from the other four fifths. The result goes to
`data/processed/labels/vessels_check.json` and the labels card. A ship that has
never berthed in the built data is not tagged, so isolated sample days
undercount.

### Episodes

`labels/episodes.py` joins consecutive hours of the same state into spells and
links each wait to the berth that follows it. It writes
`data/processed/labels/episodes.parquet`.

* A spell survives a gap of up to `MAX_GAP_HOURS` = 12 (repositioning, lost
  reception), but not a jump of more than 5 nm at berth or 20 nm while waiting.
* A wait is linked to a berth that starts within `LINK_HOURS` = 24 after it ends.
  The berth's port becomes the wait's `port_final`: the port the ship was really
  waiting for. About 30% of finished waits berth at a port other than the one
  their anchorage was attributed to, mostly gateway anchorages (Port Aransas
  for Corpus Christi, Sabine Pass for Beaumont, Galveston for Houston). The
  wait-time model uses `port_final`, because the asker names the destination.
  The remaining-wait model does not, because a ship still waiting has no
  berth port yet (EXP-08).
* A ship that has waited more than `MAX_WAIT_DAYS` = 30 days is `idle`, laid up or
  awaiting orders, and no longer in the queue. The rule uses only the time
  already waited, so it can be applied on the day. Only 0.10% of the waits that
  end at a berth last that long.
* Spells touching the edge of the built data are flagged `left_censored` or
  `right_censored`, because their true length is unknown. Treating them as
  complete would make waits look shortest exactly when queues are longest.
* Built in `MMSI_PARTITIONS` = 8 slices of ships once 31 or more days in a row
  are built, so memory stays bounded on a 16 GB laptop for years of data.

Columns: `mmsi, state, start, end, hours, observed_hours, lat, lon, port,
anchorage_id, vessel_class, large, length_m, vessel_name, left_censored,
right_censored, next_berth_port, next_berth_start, wait_hours_before,
wait_left_censored, port_final, idle, run_start, run_end`.

### Port-day panel

`labels/port_day.py` writes `data/processed/labels/port_day.parquet`, one row per
port per built day, with explicit zeros where nothing was waiting (missing means
"not built" or "not covered", never "zero"):

| Column | Meaning |
|---|---|
| `waiting_mean`, `waiting_max` | ships waiting: mean and maximum of the hourly counts, without idle ships. **The headline number.** |
| `waiting_cargo_mean`, `waiting_large_cargo_mean`, `waiting_tanker_mean` | the same by class and size |
| `waiting_container_mean` | ships tagged as container ships (see above); the like-for-like comparison with BTS. NaN until the register is built |
| `at_berth_mean` | ships at berth, mean of the hourly counts |
| `queue_share` | waiting / (waiting + at berth) |
| `hours_observed` | hours of the day the feed covered (below), a coverage check |
| `covered` | whether the shore receivers reach the port at all (below). Where they do not, every other column is missing |
| `berth_arrivals`, `arrivals_that_waited` | flows: ships that started a berth that day, and how many of them had waited |
| `wait_hours_mean`, `wait_hours_p90`, `waits_left_censored` | how long those ships had waited |
| `waits_ended`, `wait_days_ended`, `wait_days_sq_ended` | waits that left the queue that day, at the port where the waiting hours were counted: number, total length in days, and total squared length. A wait leaves when it ends, or on day 30 when the ship becomes idle, and its length is capped there. Only waits whose whole length is known |

Occupancy columns are valid for any single built day; flow columns need
consecutive days (they come from episodes) and are missing on the days that the
edges of a run of built days cut into.

**Feed gaps** (`hour_coverage`). NOAA's daily file is sometimes incomplete for
part of a day (on 2026-06-04 it holds about ten ships an hour after 14:00
UTC, against some 1,650 before). Averaged over 24 hours that would read as a
sudden drop at every port. An hour counts only if it carries at least
`THIN_HOUR_SHARE` = 0.5 of the median hour's vessel-hours near the ports in the block of
`CHUNK_DAYS` = 31 built days being processed (when the median hour has at
least `MIN_FEED_VESSELS` = 100 ships; with fewer the feed cannot be judged and
every hour counts). Means divide by the hours that count, and
`hours_observed` is their number. On the full build the rule drops 53 hours
on 16 days, none of them a run longer than the 12 hours a spell survives
(EXP-01).

**Ports the feed does not reach** (`with_coverage`). A port is covered when the
archive shows at least `MIN_COVERAGE_HOURS` = 10 vessel-hours a day within 60 nm,
averaged over the build. Seven are not: the five in Alaska, Sydney in Nova Scotia,
and Hilo. Their figures are missing, not zero, and the API says why.

### Validation

`labels/validate.py` compares the panel with all seven BTS container-ship
series: ships awaiting a berth at LA-LB, at Savannah, at all other ports and at
all U.S. container ports, and ships anchored off the East, Gulf and West coasts.
Each series is matched to one port or to the sum over every covered US port in the
registry on that coast, or in the country (`members()`). For each series, period (tuning
before 2024, held out after) and AIS count it reports days, both means, bias,
mean absolute difference, the share of dates within 2 ships, and Pearson and
Spearman correlation. It writes `data/processed/labels/validation_bts.parquet`
and `.md`. `dockwise labels rebuild` rebuilds the register and the panel
without reclassifying days. Results are in
[EXP-01](experiments/EXP-01-label-validation.md).

---

## Models

The models share the **daily panel** (`models/common.py: daily_panel()`): the
longest continuous run of built days, ports with at least one ship present on
average in 2024 (a choice made before the test periods begin), plus region and
integer codes for ports and regions. The queue forecast and the anomaly flags
run on it directly. The two wait models train on port calls built from
`episodes.parquet`, and take their ports, their days and each port's recent
queue and berth activity from the panel.

Each of these four writes to `data/processed/models/<name>/`: its scored test
rows (`backtest.parquet`; `events.parquet` and `runs.parquet` for the anomaly
flags), the latest outputs, a `report.md`, and `card.json` (what was trained, on
which dates, how it scored against its baselines, and whether it passed its
gate). The label rules have a card too, with their thresholds and the comparison
with BTS, but no gate. Run with
`dockwise models run [labels|queue|wait|remaining|anomaly]`.

### Queue forecast

`models/queue_forecast.py`. For each modelled port, ships waiting (daily mean)
1 to 14 days ahead, with an 80% interval.

* **Baselines**: persistence (tomorrow equals today), seasonal naive (same
  weekday last week), 7-day mean, AR(1), and queue balance. In the last two,
  today's deviation from the 28-day mean shrinks by a per-port factor φ each
  day. AR(1) fits φ to the queue. Queue balance fits nothing to the queue: φ =
  exp(−1/R), where R = E[W²]/2E[W] is the mean remaining wait of a ship found
  in the queue, from the lengths W of the waits that ended on the training
  days. The card's `decay_rates` table puts the two side by side with the
  naive turnover rate exp(−1/E[W]). Each baseline gets an interval from its
  own residual quantiles on a calibration window.
* **Model**: one pooled gradient-boosted regressor
  (`HistGradientBoostingRegressor`, quantile loss at 0.1, 0.5 and 0.9) across all
  ports and horizons, predicting `log1p(y[t+h]) - log1p(anchor)`. The anchor is
  today's value or the AR(1) forecast. The served model uses today's value and
  15 features (`models/features.py`): the queue today, 1 and 6 days ago, its 7-
  and 28-day means and 7-day trend, the port's normal median and 90th
  percentile, ships at berth today and their 7-day mean, the horizon, the target
  day's weekday, the queue on that weekday last week, and two day-of-year terms.
  Larger sets were tried, with more lags, queue and class shares, arrivals,
  recent waits, and port and region codes. They did no better on the validation
  window.
* **Intervals**: conformalised quantile regression, widened per horizon on the
  91 days before each refit, so that 80% of calibration outcomes fall inside.
* **Protocol**: rolling origins from the test start (1 July 2025 when a year of
  training exists), refit every 91 days on data that would have been available,
  with candidates (feature sets, regularisation, anchors) chosen on a validation
  window before the first test origin.
* **Gate, per horizon and port size** (`decide`): forecasts are split by the
  port's normal queue at the origin (under `LARGE_QUEUE_SHIPS` = 3 ships, or
  more). In each cell the model's median is served if its MAE skill against
  the best baseline has a 95% interval above zero (circular block bootstrap over
  origins, in 28-day blocks, because days next to each other are alike) and
  it wins at `GATE_MIN_PORTS` = 10 ports or more. Otherwise the baseline's
  median is served, inside the model's interval stretched to contain it, if
  that interval's pinball loss at 0.1 and 0.9 beats the baseline's own with a
  95% interval above zero, and inside the baseline's interval if not. Each
  horizon of a served forecast is labelled with its method, for example
  `baseline:ar1 with gbm_quantile_cqr_v1 interval`.
* **Out-of-sample check** (`served_score`): the gate is also decided on the
  first `DECIDE_ON_REFITS` = 3 refit windows only, on targets that were known
  before the fourth refit, and scored on the later ones. The card's `served_out_of_sample` is the accuracy to expect. Its
  `serving_accuracy` is what the forecast API shows: accuracy per size group and
  horizon on those later windows, while the method itself was chosen on the whole
  backtest.

Results: [EXP-03](experiments/EXP-03-queue-forecast.md).

### Waiting time

`models/wait_time.py`. For a ship of a given class and length arriving at a port
tomorrow: the chance it waits at least 2 hours, and the median and 90th
percentile of its wait.

* **Unit**: a call, one visit of one ship to one port. Episodes less than 24
  hours apart at the same port are one call, so a ship shifting between docks on
  a river is not a new arrival that "did not wait". Calls that never reach a
  berth, or began before the data, are not training examples. A wait is capped at
  the 30 days after which a ship is idle. Longer waits are not dropped, because
  on arrival nobody knows how long a wait will be. A call's wait is
  charged to the port where the ship then berthed (`port_final`).
* **Features known on the day**: the queue and berth counts charge ships to
  their attributed ports, and recent arrivals are counted at the port each call
  was attributed to on arrival (`arrival_port`), never at a berth port that
  was still in the future.
* **Model**: a hurdle. A gradient-boosted classifier gives `p_wait`; quantile
  regressions of `log1p(hours)` on the ships that waited give the conditional
  distribution; the mixture gives unconditional quantiles. A Poisson regression
  gives the mean, to compare with Little's law.
* **Baselines**: the training-period share and quantiles per port and class, the
  last 90 days' share, and Little's law (mean wait = 24 x ships waiting / calls
  per day).
* **Training rule**: only resolved calls (`resolved`): arrived at least 14 days
  before the cutoff and berthed by it. This avoids both look-ahead and the
  censoring bias of dropping the latest long waits.
* **Gate**: lower Brier score and lower p50 and p90 pinball loss than the history
  baseline, each with a 95% interval above zero, resampling arrival days in 28-day
  blocks.
* **Output**: `grid_latest.parquet` with estimates for 120, 200, 280 and 360 m
  ships, per port and class with at least 30 past calls.

Results: [EXP-04](experiments/EXP-04-wait-time.md).

### Remaining wait

`models/remaining_wait.py`. For a ship already waiting: the chance its wait
ends at a berth within 6, 12, 24 and 48 hours, given how long it has waited,
and the hours after which that chance passes one half.

* **Unit**: a wait, meaning a call that begins with time at anchor before its
  first berth. It ends in a berth, in leaving without one (a fifth of waits),
  or is still open when the data stops (censored).
* **Port**: the port the wait's anchorage was attributed to, in training as at
  serving (`attributed`). The berth that ends the wait counts there even if
  it is at a neighbouring port. Training this way scores a 6.9-7.5% lower log
  loss at serving time than training on the berth ports (EXP-08).
* **Model**: a discrete-time competing-risks hazard on 6-hour intervals. A
  gradient-boosted multinomial classifier (continue, berth, leave) is applied
  to each interval of each wait, followed for 14 days at most. Censored waits
  contribute only their complete intervals. Features: hours waited, port,
  region, class, length, queue position (ships of the same class waiting now,
  itself included, and how many began first, by an exact Fenwick-tree sweep;
  a ship stops counting once it is idle), the port's queue
  and berth activity the day before, hour and weekday. P(berth within u hours)
  is the cumulative incidence, with the queue held at its current value.
* **Baseline**: a life table per port × class × band of hours waited, shrunk
  toward the class-wide hazards (grouped Kaplan–Meier / Aalen–Johansen).
* **Gate**: interval log loss below the life table with a 95% interval above
  zero, resampling the days waits began in 28-day blocks. Training waits are
  censored at the test start.
* **Output**: `latest.parquet`, one row per wait still open at the end of the
  data (seen within its last 12 hours). It is joined to the ships waiting in the
  last observed hour in the snapshot's vessels table (`waited_hours`,
  `p_berth_24h`, `hours_to_even`) and summarised in the wait estimate
  (`waiting_now`). A ship with two open waits gets the newer one. Waits are
  followed for 14 days in training, so a chance whose window ends later than
  that is not served. Ships waiting again after a berth, or at a port the model
  does not cover, have no row: they get the length of their wait and no chance.
  `no_estimate_reason` says why in each case. Idle ships get no estimate.

Results: [EXP-08](experiments/EXP-08-remaining-wait.md).

### Anomaly flags

`models/anomaly.py`. Causal (each day judged only on earlier days) flags per
port-day. Four detectors, with thresholds set on January to May 2024:

| Kind | Rule |
|---|---|
| `queue_surge` | robust z (median and MAD of the previous 56 days, with floors) at least 4, and at least 2 ships above the median |
| `berth_activity_drop` | ships at berth below 50% of the 28-day median, for 2 days or more, where that median is at least 5 ships; Great Lakes ports skip January to March (the locks close) |
| `sustained_build_up` | upward CUSUM on the clipped queue z, k = 1, h = 10 |
| `berth_activity_decline` | downward CUSUM on berth occupancy |

and one baseline, `p95_rule`: ships waiting above the port's 95th percentile of
the previous 365 days (from 56 days of history), and at least 2 ships.
Consecutive flagged days of one kind become a run, described at its peak with
the observed value, the expected one and a sentence.

* **Events.** `models/data/port_disruptions.json` holds 112 US port
  disruptions from January 2024 to September 2026, each with its ports, start
  and end day, kind, severity, confidence in the dates and the evidence and
  sources, none of them AIS-derived. `independent_events()` loads and checks
  it; its notes file says how it was compiled and where coverage is thin. A
  curated list of six 2024 events and PortWatch's disruption database are kept
  for comparison, since PortWatch derives its events from AIS.
* **Scoring** (`evaluate`): an (event, port) pair is detected if a flag is on
  at that port from 2 days before the event to 7 days after it. Per detector:
  recall with an exact binomial interval, median delay, alert episodes per
  port-year outside every event window, and the share of episodes inside one. The
  delay counts from the day the alert could first be raised (`raised_date`), not
  from the first day of the run. Alert volume is counted in episodes: runs fewer
  than `EPISODE_GAP_DAYS` = 7 quiet days apart are one.
  Demand shifts mark windows but are not scored. Events from 1 January 2025
  are the test; 2024 is reported apart.
* **Gate** (`gate`): the detectors are served only if they catch more test
  pairs than the baseline, by an exact McNemar test at the 5% level.
  Otherwise the baseline's runs are served, with the kind
  `queue_above_95th_percentile`. On the full build the baseline is served:
  the detectors caught 34 of 109 test pairs and the threshold 48
  ([EXP-05](experiments/EXP-05-anomalies.md)).
* **Outputs** under `data/processed/models/anomaly/`: `anomalies.parquet` (the
  served runs, each with the name of any matching event), `events.parquet`
  (every pair, per detector and period), `runs.parquet` (every detector's runs),
  `report.md` (with a per-event table)
  and the card.

### Label card

`models/labels_card.py` turns the validation results into a card, so the
advisor can say how trustworthy the measurement itself is. It headlines the
container-ship count on the held-out dates for LA-LB, Savannah and the national
total, and carries the register's cross-fitted check.

---

## Serving

`dockwise serve publish [--as-of DATE]` gathers the latest labels and model
outputs into one immutable folder and points
`data/processed/serving/current.json` at it. The five most recently built
snapshots are kept, and the current one whatever its age.

Nothing later than the data date gets in, so publishing `--as-of` a past day shows
what was known on that day: queue, flagged periods and validation rows are cut at
it, and forecasts and waiting-time estimates are published only if they were
issued for that very day. The model cards are copied whole, and the manifest
records the last day each model was trained on (`trained_through`).

```
data/processed/serving/snapshots/<as_of>_<built>/
  manifest.json      data date, build time, sources, model versions, row counts per table
  ports.parquet      registry + monitored flag + normal levels + current status
  queue.parquet      port-day metrics, every built day up to as_of
  forecasts.parquet  the latest queue forecast per modelled port and horizon
  wait_grid.parquet  waiting-time estimates by port, class and length
  anomalies.parquet  flagged periods
  vessels.parquet    ships waiting, idle or at berth in the last observed hour, with the remaining-wait estimate for those waiting
  validation.parquet AIS-derived counts next to the official BTS series
  models.json        the model cards
```

A missing model output is not an error: its table is empty, the manifest gives the
reason (`tables.<name>.reason`), and the API reports it instead of failing.

**Status** (`snapshot.status_of`): a port's queue today is `high` at or above the
90th percentile of its own 365 days up to the data date (and at least 2 ships), `elevated`
at or above the 75th percentile (and at least 1 ship), otherwise `normal`.
Ports with less than one ship present on average over the trailing year, and
ports the feed does not reach, are listed but not monitored, and have no status.

**Monitored and modelled ports are two sets.** Monitored ports (76) are chosen
from the trailing year at every publish. Modelled ports (73) are chosen once,
from 2024, so that the choice uses nothing from the test periods. A monitored port
that is not modelled has a status and a history but no forecast.

### Freshness

Every service response that reports data carries `freshness`: the data date
(`data_through`), its age in days, whether a live feed is connected, and a
sentence saying that the figures describe that date, not today. The model cards do
not. They carry the date they were written, and all but the label rules' card
the range of the data. The advisor's templates repeat the data date in every
answer that shows data.

`serving/service.py` holds every read the API and the advisor make (port status,
history, forecast, wait estimate, compare, rank, anomalies, models, validation,
glossary search), so the two always return the same numbers.

---

## API

FastAPI, `src/dockwise/api/app.py`, prefix `/api/v3`, OpenAPI docs at `/docs`.

| Method and path | Returns |
|---|---|
| `GET /health` | `ok` with the data date, or `no_snapshot` |
| `GET /meta` | the snapshot manifest |
| `GET /ports?monitored=&region=` | the registry with monitored flag and current status |
| `GET /ports/{port}` | one port's status, its normal levels and recent change |
| `GET /ports/{port}/queue?days=` | the daily history |
| `GET /ports/{port}/forecast` | 1-14 day forecast with interval, or why there is none |
| `GET /ports/{port}/wait-time?vessel_class=&length_m=` | waiting-time estimate |
| `GET /ports/{port}/vessels`, `GET /vessels` | ships waiting, idle or at berth in the last observed hour, or why there are none |
| `GET /anomalies?port=&region=&since=&limit=&offset=` | flagged periods still running on or after `since`; `total` counts all that fit |
| `GET /compare?ports=a,b` | side by side |
| `GET /rank?metric=&region=&n=&ascending=` | top or bottom ports |
| `GET /models` | model cards and gate decisions |
| `GET /validation` | the comparison with BTS |
| `GET /explain?topic=` | the glossary entry that answers a "what does X mean" question |
| `POST /advisor/chat` | `{message, session_id}` to an answer, its tool calls and its number check |

`{port}` accepts a name, slug, alias or UN/LOCODE. An ambiguous name returns 404
with the candidates ("portland" gives Maine and Oregon). A bad parameter gives
422 with a sentence saying what is wrong. No snapshot gives 503; file paths go to
the log, never to the client.

---

## Advisor

`src/dockwise/advisor/`. One question in, one answer out, with the tools it used
and a report of the number check.

```
question
  │
  ├─ port resolver (nlp/ports.py) ──── which ports, and of what kind: one port, ambiguous, group, area
  ├─ places not covered (nlp/ports.py) ─ "Rotterdam", "Springfield": say so, answer for no other port
  ├─ intent model (nlp/intent.py) ──── status | forecast | wait_time | compare | history | disruption |
  │                                     explain | model_quality | coverage | smalltalk | out_of_scope
  │                                     (unsure and no rule decides: "unclear", ask what is wanted)
  ├─ dialogue state ─────────────────── "and next week?" carries the last ports and intent
  │
  ├─ template route (offline.py): intent -> tool call(s) -> sentences built from the results
  │     always runs; it is the answer when no language model is configured
  │
  ├─ model route (providers.py), only if DOCKWISE_LLM_PROVIDER is set:
  │     the model gets the question, a note (intent guess, resolved ports, ambiguity) and the
  │     ten tools; it calls them and writes the answer
  │
  └─ number check (grounding.py) on whichever answer is used:
        every number must match a numeric field of a tool result, a method note
        or the question
        model answer fails -> one retry with the bad numbers listed -> template answer
```

### Port resolver

`nlp/ports.py`, `PortResolver.extract(text)`. Matches in passes: UN/LOCODEs
("USHOU", "US-PEF"), exact aliases from the registry and a curated list (longest
first; slash-joined names split), then typos within a small edit distance with
the same word count and first letter. Each mention is then checked against its
context: words that are also ordinary words need capitals ("mobile app" is not
Mobile), phrases such as "Lake Erie" or "Norfolk Southern" are blocked, a place
written after the name settles or rules it out ("Wilmington, NC", "Aberdeen,
Scotland"), and a following "says" or "from our team" makes it a person. Results
are typed: one port, ambiguous ("Portland": ask which), group ("NWSA", "the two
Portlands": all of them) or area ("Puget Sound", "Hampton Roads": a region holding
these ports); a question about a group or an area is answered for every port in
it. A name that is no US port is reported as a place that is not covered, and a
value made only of general words ("harbor", "texas ports") resolves to nothing
rather than to the nearest name. The default resolver is built from the snapshot's port table, so
the API needs nothing but the snapshot.

### Intent model

`nlp/intent.py`. TF-IDF on words and character n-grams, logistic regression,
trained on `nlp/data/intents_train.jsonl` (295 examples) with port names and
numbers masked. Guard rules refuse weather-only and ship-schedule questions even
when a port is named. When the classifier's confidence is under `UNSURE_BELOW` =
0.40, keyword rules decide if one fires. If none does, the advisor asks what the
user wants (intent "unclear") instead of acting on a guess.

### Tools

`advisor/tools.py`: `get_port_status`, `get_queue_history`, `get_forecast`,
`get_wait_estimate`, `compare_ports`, `rank_ports`, `get_anomalies`,
`list_ports`, `explain_method`, `get_model_quality`. Each is a typed, read-only
wrapper over `serving/service.py`. Arguments are checked against the tool's own
schema first. Errors come back as data (`{"error", "candidates"}`), so the model
can ask which port was meant, and nothing a tool does can raise out of the call.

### Number check

`advisor/grounding.py`. Every number written in digits (not dates, years or list
markers) must equal some evidence value after the rounding the answer uses, a
dropped sign, a share written as a percentage, or hours written as days.

* **Evidence** is the numeric fields of the tool results, the user's question,
  and the method notes that `explain_method` returns, which this code base writes
  itself. Other text inside a tool result is not evidence: port, ship and event
  names come from downloaded data, and a number hidden in one must not vouch for
  a claim. Nor are the model's own tool arguments.
* **Units.** A number with a unit must match a field of that kind (`FIELD_KINDS`):
  "18 hours" an hours field, "62%" a probability or share, "12 ships" a count of
  ships, never a latitude or a length.
* **Quoted text.** What a template copies verbatim, such as an event's name, is
  blanked before the check: its numbers are the data's words, not claims.

Measured in [EXP-07](experiments/EXP-07-nlp.md).

### Providers

`advisor/providers.py`, chosen by `DOCKWISE_LLM_PROVIDER`:

| Value | Provider |
|---|---|
| unset, `offline` | none: template answers only (the default) |
| `anthropic` | Claude Messages API with a manual tool loop; model `DOCKWISE_LLM_MODEL` (default `claude-opus-5-5`), effort `DOCKWISE_LLM_EFFORT` (default medium), server-side refusal fallback enabled. Credentials from `ant auth login` or `ANTHROPIC_API_KEY`. The question goes in the user turn; the classifier's note is a mid-conversation system message |
| `groq` | OpenAI-compatible chat completions; default model `openai/gpt-oss-120b` (Groq retired the Llama 3.3 70B default in August 2026); `GROQ_API_KEY` |
| `ollama` | a local server at `OLLAMA_BASE_URL`; default model `llama3.1` |

No provider has been called live in this work; the loops are tested against
recorded responses.

---

## Frontend

`frontend/`, Vite + React 19 + strict TypeScript, React Router, TanStack Query and
Leaflet; the charts are plain SVG. Pages: national overview with a map, a way to find
a port, one page per port (queue history, forecast, waiting time, ships present),
comparison, flagged days, the advisor, and a methods page. The look is written down in
`docs/DESIGN.md`. It computes no figure or status itself; the
data date and its age come from the API's freshness block. `npm test` runs the unit
tests; `DOCKWISE_LIVE_API=<url> npm run test:live` checks the contract against a
running API. See `frontend/README.md`.

---

## Testing and CI

* `uv run pytest`: unit tests on synthetic data (a 4-port snapshot in
  `tests/conftest.py`, synthetic panels for the models), so a clean checkout needs
  no downloads. An autouse fixture clears the process-wide caches between tests.
* `uv run ruff check src tests`: lint.
* `.github/workflows/ci.yml` runs the Python lint and tests, compiles the
  legacy backend, and type-checks, lints, tests and builds the frontend. It is
  set to run on every pull request and on pushes to `main`.
* The NLP test sets in `tests/data/nlp_eval*` were written by separate agents
  that never saw the code; they are not used for training (see EXP-07 for which
  runs were blind).

## Reproduce the numbers

```sh
uv sync
uv run dockwise ingest portwatch && uv run dockwise ingest neighbour-ports
uv run dockwise ingest geofences && uv run dockwise ingest countries && uv run dockwise ingest bts
uv run dockwise ingest noaa-ais 2024-01-01 2026-09-30 --workers 4     # about 260 GB of downloads
uv run dockwise labels build 2024-01-01 2026-09-30
uv run dockwise labels validate
uv run dockwise models run                                            # labels, queue, wait, remaining, anomaly
uv run dockwise serve publish
uv run dockwise eval nlp --note "..."                                 # say whether the test set was unseen
uv run dockwise serve api                                             # http://127.0.0.1:8000/docs
```
