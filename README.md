# DockWise v3: US port queue monitor

DockWise measures how many cargo ships and tankers are waiting for a berth at
each US seaport, how long they wait, and where that is heading. It works from
public data only: NOAA's nationwide AIS archive for ship positions, NOAA
anchorage areas and USACE dock locations for geography, IMF PortWatch for the
port list and disruption records, and the US DOT BTS count of container ships
awaiting a berth as an independent check.

This is the v3 rebuild of the DockWise capstone project. v2 forecast daily port
*calls* and scored ports against that forecast. An audit found that its models
did no better than a simple weekday rule and that its tier accuracy matched
answering "MEDIUM" every time
([EXP-02](docs/experiments/EXP-02-v2-vs-baselines.md)). Calls measure demand,
not congestion, so v3 counts ships waiting instead. v2 is kept under
[`legacy/`](legacy/), with its security and correctness defects fixed.

## What it produces

Every result below is scored on data the models were not trained on: dates
whose official counts set no rule, days after the training period, or questions
written without access to the code. Each links to its write-up, which gives its
limits. In December 2026 a review found defects in the counts and the models;
they were fixed and everything was rebuilt, after the first results had been
seen ([REVIEW](docs/REVIEW.md)).

| Output | What it is | Measured |
|---|---|---|
| Queue counts | ships waiting and at berth, per port and day, for 76 monitored ports, every day from 1 January 2024 to 30 September 2026 | the count of container ships awaiting a berth tracks the official national count with a correlation of 0.94 on 131 dates, and Savannah's with 0.95 ([EXP-01](docs/experiments/EXP-01-label-validation.md)) |
| Queue forecast | ships waiting 1 to 14 days ahead, with an interval | served per horizon and port size only where it beats simple rules (the model's median at ports with small queues from day 2; a simple rule's median, mostly with the model's interval, elsewhere). Chosen on the first three refit windows and scored on the last two, the served forecast's error is 1.2-1.9% below that of AR(1), the best simple rule, on days 2 to 14 except day 12, and level with it on days 1 and 12. Its interval loss is 9-14% lower on days 1 to 5 and 3-4% lower after ([EXP-03](docs/experiments/EXP-03-queue-forecast.md)) |
| Wait for a ship arriving tomorrow | the chance that it waits, and the median and 90th-percentile wait | Brier score 0.171 against 0.186 for the port's history (7.7-8.5% better) ([EXP-04](docs/experiments/EXP-04-wait-time.md)) |
| Remaining wait | for a ship waiting for its first berth at one of the 73 modelled ports, the chance that it gets one within 24 hours, up to day 14 of the wait; other waiting ships get a reason instead | log loss 2.9-3.3% lower than a life table by port, class and hours waited ([EXP-08](docs/experiments/EXP-08-remaining-wait.md)) |
| Unusual days | days on which a port's queue is above the 95th percentile of its previous 365 days and at least 2 ships, each judged only on earlier days | on 56 disruptions from 2025-26 dated from non-AIS sources, the threshold caught 44.0% of event-port pairs and the four purpose-built detectors 31.2%, so the threshold is served and the detectors are kept only for retesting ([EXP-05](docs/experiments/EXP-05-anomalies.md)) |
| Advisor | answers questions from typed tool calls, with template answers by default, and checks every number it writes | on a second question set written without access to the code: port names found with F1 0.98, and 36 of 40 questions passing every check ([EXP-07](docs/experiments/EXP-07-nlp.md)) |

All of it is frozen into one Parquet snapshot, served by a read-only API and
shown by a React frontend. A port's status ("normal", "elevated", "high")
compares its queue with its own 75th and 90th percentiles over the 365 days up
to the data date.

## Layout

```
src/dockwise/      Python package (CLI: `dockwise`)
  ingest/          connectors: NOAA AIS, PortWatch, BTS, geofences
  ports/           port registry
  labels/          AIS positions -> vessel states -> waits and berth calls -> port-day panel; BTS validation
  models/          queue forecast, wait time, remaining wait, unusual-day flags, model cards
  evaluation/      rolling-origin backtests, metrics, baselines, v2 re-runs
  serving/         publish and load snapshots; the read service the API and advisor share
  api/             read-only HTTP API (FastAPI)
  advisor/         dialogue, tools, templates, number check, language-model providers
  nlp/             port resolver, intent model, NLP evaluation
tests/             unit tests on synthetic data (no network); held-out NLP test sets
docs/              plan, architecture, research ledger, experiments, figures
frontend/          v3 web app (Vite, React 19, TypeScript)
legacy/            v2: backend, frontend, reports and deploy files
data/              local data lake, git-ignored, rebuilt from public sources
```

## Quick start

Requires [uv](https://docs.astral.sh/uv/) and Python 3.11 or newer; the
frontend needs Node 22.12 or newer.

```bash
uv sync                                    # create .venv with the locked dependencies
uv run pytest -q                           # unit tests, offline
uv run dockwise --help                     # every pipeline step is a CLI command

# a small build: one month of AIS
uv run dockwise ingest portwatch --full    # IMF PortWatch daily port calls
uv run dockwise ingest geofences           # NOAA anchorages, USACE docks
uv run dockwise ingest neighbour-ports     # ports of Canada, Mexico and the Caribbean
uv run dockwise ingest countries           # country outlines, to leave out foreign waters
uv run dockwise ingest bts                 # BTS freight indicators
uv run dockwise ingest noaa-ais 2025-01-01 2025-01-31 --workers 4
uv run dockwise labels build 2025-01-01 2025-01-31
uv run dockwise labels validate            # agreement with the BTS series

# serve it
uv run dockwise serve publish --as-of 2025-01-31
uv run dockwise serve api                  # http://127.0.0.1:8000/docs
uv run dockwise advisor ask "How many ships are waiting at Savannah?"
cd frontend && npm install && npm run dev  # http://localhost:5173
```

The models need a long history: they are trained and gated with
`uv run dockwise models run` on the full build. A snapshot published without
them says so, and the API marks those outputs as not available. The commands
behind the current results are in
[docs/PLAN.md, Appendix A](docs/PLAN.md#appendix-a-reproduce-everything), and in
each write-up.

Data is written under `data/` (or `$DOCKWISE_DATA_DIR`). One day of NOAA AIS is
about 250 MB to download and about 11 MB once filtered; the raw file is deleted
after filtering. The full build downloaded about 260 GB.

The advisor calls no language model unless `DOCKWISE_LLM_PROVIDER` is set
(`anthropic`, `groq` or `ollama`; `DOCKWISE_LLM_MODEL` overrides the model).
The frontend's options, including the API's CORS setting
(`DOCKWISE_CORS_ORIGINS`), are in [frontend/README.md](frontend/README.md).

## Documentation

* [docs/PLAN.md](docs/PLAN.md): the audit of v2, the plan, what was built and
  the decisions still open.
* [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the design in detail and a map
  of the code.
* [docs/experiments/](docs/experiments/README.md): one write-up per question,
  with its method, results and limits.
* [docs/REVIEW.md](docs/REVIEW.md): the December 2026 review, finding by finding,
  with what each fix changed and what is still open.
* [docs/RESEARCH.md](docs/RESEARCH.md): what was taken from the research
  notes in [docs/research/](docs/research/) (similar services, users, methods,
  language models, scope and implementation).

## Status

Work in progress on the `v3` branch, local only. Nothing has been pushed,
deployed or made public. There is no live AIS feed yet: the
free sources thin out on 1 January 2027, and the options are compared in
[docs/research/07](docs/research/07-live-ais-services.md). There is no rate limit
or spend cap on the API, which must exist before it is public or a language
model is configured. The decisions waiting on the owner are listed in
[docs/PLAN.md, section 12](docs/PLAN.md#12-what-i-need-from-you).

## Licence

MIT; see [LICENSE](LICENSE). The data sources keep their own terms, listed in
[docs/PLAN.md, section 6](docs/PLAN.md#6-data-sources).
