"""Command line entry point: `dockwise <group> <command>`.

Every scheduled job in production is one of these commands, so a job can be
reproduced on a laptop with the same invocation the scheduler uses.
"""

from __future__ import annotations

import logging
from datetime import date, datetime
from typing import Annotated

import typer

app = typer.Typer(no_args_is_help=True, add_completion=False, help=__doc__)
ingest_app = typer.Typer(no_args_is_help=True, help="Pull source data into the raw zone.")
labels_app = typer.Typer(no_args_is_help=True, help="Build ground-truth congestion labels.")
eval_app = typer.Typer(no_args_is_help=True, help="Backtests and evaluation reports.")
ports_app = typer.Typer(no_args_is_help=True, help="The port registry.")
serve_app = typer.Typer(no_args_is_help=True, help="Serving snapshots and the HTTP API.")
models_app = typer.Typer(no_args_is_help=True, help="Train, backtest and publish the models.")
advisor_app = typer.Typer(no_args_is_help=True, help="The question-answering advisor.")
app.add_typer(ingest_app, name="ingest")
app.add_typer(serve_app, name="serve")
app.add_typer(models_app, name="models")
app.add_typer(advisor_app, name="advisor")
app.add_typer(labels_app, name="labels")
app.add_typer(eval_app, name="eval")
app.add_typer(ports_app, name="ports")


@app.callback()
def _main(verbose: bool = typer.Option(False, "--verbose", "-v")) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        datefmt="%H:%M:%S",
    )
    logging.getLogger("httpx").setLevel(logging.WARNING)


def _parse_day(value: str) -> date:
    return datetime.strptime(value, "%Y-%m-%d").date()


# ── ready-made data ───────────────────────────────────────────────────────────

SOURCE_HELP = "A folder or base URL to read the archive from, instead of the GitHub release."


@app.command("demo")
def demo(
    force: bool = typer.Option(False, help="Serve the demo even if you have a snapshot of your own."),
    source: str = typer.Option(None, help=SOURCE_HELP),
) -> None:
    """Install a ready-made snapshot (about 2 MB), so the API and frontend run without a build."""
    from dockwise import downloads

    try:
        path = downloads.install_demo(source, force=force)
    except (downloads.DownloadError, downloads.ExistingDataError) as exc:
        typer.echo(str(exc), err=True)
        raise typer.Exit(1) from exc
    typer.echo(f"{path} is installed. Next: `dockwise serve api`, then `npm run dev` in frontend/.")


@app.command("data-pack")
def data_pack(
    force: bool = typer.Option(False, help="Overwrite label tables that are already there."),
    source: str = typer.Option(None, help=SOURCE_HELP),
) -> None:
    """Install the label tables (about 12 MB) and fetch PortWatch's port list, to work on models."""
    from dockwise import downloads
    from dockwise.ingest import portwatch

    try:
        written = downloads.install_data_pack(source, force=force)
    except (downloads.DownloadError, downloads.ExistingDataError) as exc:
        typer.echo(str(exc), err=True)
        raise typer.Exit(1) from exc
    for path in written:
        typer.echo(path)
    if not portwatch.PORTS_DB_FILE.exists() or force:
        typer.echo(portwatch.pull_ports_database())
    if not portwatch.DISRUPTIONS_FILE.exists() or force:
        typer.echo(portwatch.pull_disruptions())
    typer.echo("Next: `dockwise models run`, then `dockwise models compare`.")


# ── ingest ────────────────────────────────────────────────────────────────────


@ingest_app.command("portwatch")
def ingest_portwatch(
    full: bool = typer.Option(False, help="Re-pull all history instead of the trailing window."),
    lookback_days: int = typer.Option(45, help="Trailing days to re-pull, to capture revisions."),
) -> None:
    """IMF PortWatch daily port calls and chokepoint transits (new vintage each run)."""
    from dockwise.ingest import portwatch

    typer.echo(portwatch.pull_daily_ports(full=full, lookback_days=lookback_days))
    typer.echo(portwatch.pull_daily_chokepoints(full=full, lookback_days=lookback_days))
    typer.echo(portwatch.pull_ports_database())
    typer.echo(portwatch.pull_disruptions())


@ingest_app.command("neighbour-ports")
def ingest_neighbour_ports() -> None:
    """PortWatch ports of the neighbouring countries: ships bound for them count at no US port."""
    from dockwise.ingest import portwatch

    typer.echo(portwatch.pull_neighbour_ports())


@ingest_app.command("geofences")
def ingest_geofences() -> None:
    """NOAA anchorage polygons and USACE dock points."""
    from dockwise.ingest import geofences

    for path in geofences.pull_all():
        typer.echo(path)


@ingest_app.command("countries")
def ingest_countries() -> None:
    """Natural Earth outlines of the US and its neighbours, to tell US waters from foreign ones."""
    from dockwise.ingest import geofences

    typer.echo(geofences.pull_countries())


@ingest_app.command("bts")
def ingest_bts() -> None:
    """BTS freight indicators: containerships awaiting berth, anchored, monthly TEU."""
    from dockwise.ingest import bts

    typer.echo(bts.pull())


@ingest_app.command("noaa-ais")
def ingest_noaa_ais(
    start: str = typer.Argument(..., help="First day, YYYY-MM-DD."),
    end: str = typer.Argument(None, help="Last day inclusive. Defaults to the first day."),
    keep_raw: bool = typer.Option(False, help="Keep the downloaded .csv.zst after filtering."),
    every: int = typer.Option(1, help="Take every Nth day of the range (sparse sampling)."),
    workers: int = typer.Option(3, help="Days downloaded at once."),
) -> None:
    """Download NOAA AIS day files and keep only cargo and tanker positions."""
    from dockwise.ingest import noaa_ais

    first = _parse_day(start)
    last = _parse_day(end) if end else first
    failed = []
    for result in noaa_ais.ingest_range(first, last, keep_raw=keep_raw, every=every, workers=workers):
        if result.error:
            failed.append(result)
        else:
            typer.echo(result.path)
    if failed:
        typer.echo(f"{len(failed)} day(s) failed; re-run the same command to retry them:", err=True)
        for result in failed:
            typer.echo(f"  {result.day}: {result.error}", err=True)
        raise typer.Exit(1)


# ── ports ─────────────────────────────────────────────────────────────────────


@ports_app.command("export")
def ports_export(
    out: str = typer.Argument(..., help="Where to write the JSON file."),
) -> None:
    """Write the port registry as JSON for the frontend."""
    from pathlib import Path

    from dockwise.ports import registry

    typer.echo(registry.export_json(Path(out)))


# ── labels ────────────────────────────────────────────────────────────────────


@labels_app.command("build")
def labels_build(
    start: str = typer.Argument(..., help="First day, YYYY-MM-DD."),
    end: str = typer.Argument(None, help="Last day inclusive. Defaults to the first day."),
) -> None:
    """Turn filtered AIS positions into stop events and port-day queue metrics."""
    from dockwise.labels import port_day

    first = _parse_day(start)
    last = _parse_day(end) if end else first
    typer.echo(port_day.build_range(first, last))


@labels_app.command("rebuild")
def labels_rebuild() -> None:
    """Rebuild the ship register and the port-day table from the days already classified."""
    from dockwise.labels import port_day

    typer.echo(port_day.rebuild())


@labels_app.command("validate")
def labels_validate() -> None:
    """Compare AIS-derived queue counts with the seven BTS container-ship series."""
    from dockwise.labels import validate

    typer.echo(validate.report())


# ── eval ──────────────────────────────────────────────────────────────────────


@eval_app.command("backtest")
def eval_backtest(
    origins: int = typer.Option(52, help="Number of weekly forecast origins."),
    horizon: int = typer.Option(7, help="Days ahead to forecast."),
    lag_days: int = typer.Option(0, help="Publication lag: days of history hidden at each origin."),
    top_ports: int = typer.Option(0, help="Restrict to the N busiest ports (0 = all)."),
    legacy: bool = typer.Option(False, help="Also run the v2 Prophet / XGBoost / ensemble models."),
    legacy_ports: int = typer.Option(20, help="Busiest ports the v2 models are run on."),
    legacy_origins: int = typer.Option(26, help="Most recent origins the v2 models are run on."),
    tag: str = typer.Option("default", help="Name for this run's output files."),
) -> None:
    """Rolling-origin backtest of baselines (and optionally the v2 models)."""
    from dockwise.evaluation import run

    typer.echo(
        run.backtest(
            n_origins=origins,
            horizon=horizon,
            lag_days=lag_days,
            top_ports=top_ports,
            legacy=legacy,
            legacy_ports=legacy_ports,
            legacy_origins=legacy_origins,
            tag=tag,
        )
    )


@eval_app.command("nlp")
def eval_nlp(
    eval_dir: Annotated[str | None, typer.Option(help="Test-set folder (default tests/data/nlp_eval).")] = None,
    out: Annotated[str | None, typer.Option(help="Report folder (default data/processed/eval/nlp).")] = None,
    note: Annotated[str, typer.Option(help="Put at the top of the report: was the test set still unseen?")] = "",
) -> None:
    """Held-out evaluation of the port resolver, intent models, advisor and number check."""
    from pathlib import Path

    from dockwise.nlp import evaluate

    typer.echo(evaluate.run(Path(eval_dir) if eval_dir else evaluate.EVAL_DIR,
                            Path(out) if out else evaluate.REPORT_DIR, note))


# ── models ────────────────────────────────────────────────────────────────────

MODEL_STEPS = ("labels", "queue", "wait", "remaining", "anomaly")
MODEL_STEPS_HELP = "Any of labels, queue, wait, remaining, anomaly; default all."


@models_app.command("run")
def models_run(
    which: Annotated[list[str] | None, typer.Argument(help=MODEL_STEPS_HELP)] = None,
    n_boot: int = typer.Option(500, help="Bootstrap resamples for confidence intervals."),
) -> None:
    """Backtest each model, apply its release gate and write its serving output and card."""
    from dockwise.models import (
        anomaly,
        common,
        labels_card,
        queue_forecast,
        remaining_wait,
        wait_time,
    )

    steps = which or list(MODEL_STEPS)
    unknown = sorted(set(steps) - set(MODEL_STEPS))
    if unknown:
        raise typer.BadParameter(f"unknown model(s): {', '.join(unknown)}")
    panel = common.daily_panel() if set(steps) - {"labels"} else None
    for step in steps:
        if step == "labels":
            path = labels_card.run()
        elif step == "queue":
            path = queue_forecast.run(panel, n_boot=n_boot)
        elif step == "wait":
            path = wait_time.run(panel, n_boot=n_boot)
        elif step == "remaining":
            path = remaining_wait.run(panel, n_boot=n_boot)
        else:
            path = anomaly.run(panel)
        card = common.read_card(path.parent.name)
        typer.echo(f"{step}: {path}\n  {card.get('summary', '')}")


@models_app.command("compare")
def models_compare(
    rows: int = typer.Option(15, help="Differences listed per model."),
) -> None:
    """List where your model run differs from the published one (needs `dockwise data-pack`)."""
    from dockwise.models import common, compare

    try:
        results = compare.compare(common.MODELS_DIR)
    except FileNotFoundError as exc:
        typer.echo(str(exc), err=True)
        raise typer.Exit(1) from exc
    for name, diff in results.items():
        if diff is None:
            typer.echo(f"{name}: not run yet")
        elif diff.empty:
            typer.echo(f"{name}: same as the reference")
        else:
            typer.echo(f"{name}: {len(diff)} numbers differ\n{common.md_table(diff.head(rows), digits=4)}")


# ── serve ─────────────────────────────────────────────────────────────────────


@serve_app.command("publish")
def serve_publish(
    as_of: str = typer.Option(None, help="Data date to publish, YYYY-MM-DD. Defaults to the latest built day."),
) -> None:
    """Freeze the latest labels and model outputs into a new serving snapshot."""
    from dockwise.serving import snapshot

    typer.echo(snapshot.publish(_parse_day(as_of) if as_of else None))


@serve_app.command("api")
def serve_api(
    host: str = typer.Option("127.0.0.1", help="Interface to bind. Keep the default to stay local."),
    port: int = typer.Option(8000),
    reload: bool = typer.Option(False, help="Restart on code changes (development)."),
) -> None:
    """Run the HTTP API (docs at /docs)."""
    import uvicorn

    uvicorn.run("dockwise.api.app:app", host=host, port=port, reload=reload)


# ── advisor ───────────────────────────────────────────────────────────────────


@advisor_app.command("ask")
def advisor_ask(
    question: str = typer.Argument(..., help="The question, in quotes."),
    show_tools: bool = typer.Option(False, help="Print the tool calls and the grounding check."),
) -> None:
    """Answer one question. Uses DOCKWISE_LLM_PROVIDER (default: offline templates)."""
    import json

    from dockwise.advisor import agent

    result = agent.default_advisor().answer(question)
    typer.echo(result.answer)
    if show_tools:
        typer.echo(json.dumps({"intent": result.intent, "ports": result.ports, "provider": result.provider,
                               "tool_calls": result.tool_calls, "grounding": result.grounding}, indent=1))


if __name__ == "__main__":
    app()
