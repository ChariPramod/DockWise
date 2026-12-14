# DockWise v3: US port queue monitor

DockWise measures how many cargo ships and tankers are waiting for a berth at
each US seaport, how long they wait, and where that is heading. It works from
public data only: NOAA's nationwide AIS archive for ship positions, IMF
PortWatch for port calls, NOAA anchorage polygons and USACE dock locations for
geography, and the US DOT BTS "Containerships Awaiting Berths" series as an
independent check.

This repository is the v3 rebuild of the DockWise capstone project. The v2 app
(Prophet and XGBoost forecasts of daily port calls, a Groq-hosted chat advisor,
a live AIS map) is kept under [`legacy/`](legacy/) for comparison, and its React
frontend lives on in [`frontend/`](frontend/).

* Why v3 exists, the audit of v2 and the full plan: [docs/PLAN.md](docs/PLAN.md)

## Layout

```
src/dockwise/      Python package (CLI: `dockwise`)
  ingest/          connectors: NOAA AIS, PortWatch, BTS, geofences
  ports/           port registry
  labels/          AIS positions -> vessel states -> waits and berth calls -> port-day queue
  evaluation/      rolling-origin backtests, metrics, baselines, v2 re-runs
tests/             unit tests (no network)
docs/              plan, figures and reports
frontend/          React app
legacy/            the v2 backend, reports and deploy files
data/              local data lake, git-ignored, rebuilt from public sources
```

## Quick start

Requires [uv](https://docs.astral.sh/uv/) and Python 3.11 or newer.

```bash
uv sync                                    # create .venv with the locked dependencies
uv run pytest -q                           # unit tests, offline
uv run dockwise --help                     # every pipeline step is a CLI command

uv run dockwise ingest portwatch --full    # IMF PortWatch daily port calls
uv run dockwise ingest geofences           # NOAA anchorages, USACE docks
uv run dockwise ingest bts                 # BTS freight indicators
uv run dockwise ingest noaa-ais 2025-01-01 2025-01-31 --workers 4
uv run dockwise labels build 2025-01-01 2025-01-31
uv run dockwise labels validate            # agreement with the BTS series
```

Data is written under `data/` (or `$DOCKWISE_DATA_DIR`). One day of NOAA AIS is
about 250 MB to download and 11 MB once filtered; the raw file is deleted after
filtering.

## Status

Work in progress on the `v3` branch, local only. Nothing here is deployed.
