"""Pieces shared by the model pipelines: the daily panel, output paths and model cards.

Every pipeline writes to `data/processed/models/<name>/`:

    card.json           what was trained, on which days, how it scored, what is served
    backtest.parquet    one row per scored prediction, so any number in a card can be recomputed
    *_latest.parquet    what the serving snapshot publishes

`dockwise serve publish` copies the latest outputs and all cards into a snapshot.
"""

from __future__ import annotations

import json
import logging
import math
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

from dockwise import config
from dockwise.labels import episodes, port_day
from dockwise.ports import registry

logger = logging.getLogger(__name__)

MODELS_DIR = config.PROCESSED / "models"
# The serving layer's threshold: a port is modelled when it averages at least one ship present
# (here over SELECT_PORTS_ON; the serving layer's "monitored" uses the last year).
MIN_SHIPS_PRESENT = 1.0
MIN_RUN_DAYS = 120
# The ports are chosen on the development year only. Every model's test period starts after it
# (the anomaly flags' on 1 January 2025, the others' on 1 July 2025), so test-period traffic
# cannot decide which ports are modelled.
SELECT_PORTS_ON = (date(2024, 1, 1), date(2024, 12, 31))
# A run with no day in that year falls back to its days before this share of its length, where
# the models' own fallback test periods start (`queue_forecast._test_start`, `wait_time._test_start`).
FALLBACK_SELECT_SHARE = 0.7


def model_dir(name: str) -> Path:
    path = MODELS_DIR / name
    path.mkdir(parents=True, exist_ok=True)
    return path


def finite(value):
    """The same structure with NaN and infinities replaced by None.

    Cards are served by the API, whose JSON encoder rejects non-finite numbers,
    so a single NaN in a card would make the whole endpoint fail.
    """
    if isinstance(value, dict):
        return {k: finite(v) for k, v in value.items()}
    if isinstance(value, list | tuple):
        return [finite(v) for v in value]
    if isinstance(value, float | np.floating) and not math.isfinite(value):
        return None
    return value


def write_card(name: str, card: dict) -> Path:
    card = {"name": name, "trained_at": datetime.now(UTC).isoformat(timespec="seconds"), **card}
    path = model_dir(name) / "card.json"
    path.write_text(json.dumps(finite(card), indent=1, default=_json_default, allow_nan=False) + "\n")
    logger.info("wrote %s", path)
    return path


def read_card(name: str) -> dict:
    path = MODELS_DIR / name / "card.json"
    return json.loads(path.read_text()) if path.exists() else {}


def _json_default(value):
    if isinstance(value, (date, datetime, pd.Timestamp)):
        return value.isoformat()
    if isinstance(value, np.integer):
        return int(value)
    if isinstance(value, np.floating):
        return round(float(value), 4) if np.isfinite(value) else None
    if isinstance(value, np.bool_):
        return bool(value)
    raise TypeError(f"not JSON serialisable: {type(value).__name__}")


def longest_run(days: list[date]) -> list[date]:
    runs = episodes.contiguous_runs(sorted(days))
    return max(runs, key=len) if runs else []


def port_selection_days(first: date, last: date) -> tuple[date, date]:
    """The days a run's ports are chosen on: its days in SELECT_PORTS_ON (the development
    year), or, for a run with none, its days before FALLBACK_SELECT_SHARE of its length."""
    lo, hi = max(first, SELECT_PORTS_ON[0]), min(last, SELECT_PORTS_ON[1])
    if lo <= hi:
        return lo, hi
    return first, first + timedelta(days=max(0, int(FALLBACK_SELECT_SHARE * (last - first).days) - 1))


def port_rule(first: date, last: date, min_present: float = MIN_SHIPS_PRESENT) -> str:
    """The port-selection rule of `daily_panel`, in words, for a run from `first` to `last`."""
    lo, hi = port_selection_days(first, last)
    return (f"ports averaging at least {min_present:g} ship present (waiting plus at berth) from {lo} to {hi} "
            f"(the development year, before every test period), and measured on every one of those days on "
            f"which any port was; a port the AIS archive does not cover is never chosen")


def panel_card(panel: pd.DataFrame) -> dict:
    """What a model card records about its panel: the days, the ports and the rule that chose them."""
    first, last = min(panel["date"]), max(panel["date"])
    return {"first_day": first, "last_day": last, "ports": int(panel["port"].nunique()),
            "ports_chosen_on": list(port_selection_days(first, last)), "port_rule": port_rule(first, last),
            "modelled_ports": sorted(panel["port"].unique())}


def daily_panel(labels: pd.DataFrame | None = None, min_present: float = MIN_SHIPS_PRESENT) -> pd.DataFrame:
    """Port-day labels on the longest run of consecutive days, for ports with real traffic.

    Forecasting and anomaly detection need an unbroken daily series; the weekly
    sample days used to validate the labels are not part of it. The ports are
    chosen on the run's days in the development year (`port_selection_days`):
    those whose ships present (waiting plus at berth) average at least
    `min_present`. A port with no count (NaN) on a day when other ports have
    one is not covered by the archive there and is never chosen; a day with no
    count at any port is a feed gap and decides nothing. The result has every
    modelled port on every day of the run (NaN where a count is missing, never
    zero), ordered by port then date, plus integer codes for the port and its
    region.
    """
    labels = port_day.load() if labels is None else labels
    days = list(labels["date"].unique())
    run = longest_run(days)
    if len(run) < MIN_RUN_DAYS:
        raise RuntimeError(
            f"the longest run of consecutive labelled days is {len(run)} days; models need "
            f"{MIN_RUN_DAYS}. Build labels for a continuous range first."
        )
    # Report real gaps between runs, not the intervening sample days that were built.
    runs = episodes.contiguous_runs(sorted(days))
    selected = runs.index(run)
    for i, other in enumerate(runs):
        if i == selected or len(other) < MIN_RUN_DAYS:
            continue
        lo_run, hi_run = sorted((i, selected))
        gaps = []
        for left, right in zip(runs[lo_run:hi_run], runs[lo_run + 1:hi_run + 1], strict=True):
            first = left[-1] + timedelta(days=1)
            last = right[0] - timedelta(days=1)
            gaps.append(str(first) if first == last else f"{first} to {last}")
        logger.warning("panel: left out %d consecutive labelled days (%s to %s); using %s to %s; "
                       "missing days between runs: %s",
                       len(other), other[0], other[-1], run[0], run[-1], ", ".join(gaps))
    panel = labels[labels["date"].between(run[0], run[-1])].copy()
    lo, hi = port_selection_days(run[0], run[-1])
    chosen_on = panel[panel["date"].between(lo, hi)]
    present = chosen_on["waiting_mean"] + chosen_on["at_berth_mean"]
    measured_day = present.notna().groupby(chosen_on["date"]).transform("any")
    uncovered = (present.isna() & measured_day).groupby(chosen_on["port"]).any()
    mean_present = present.groupby(chosen_on["port"]).mean()
    keep = mean_present[(mean_present >= min_present) & ~uncovered.reindex(mean_present.index, fill_value=False)]
    panel = panel[panel["port"].isin(keep.index)]
    # every port on every day of the run: a missing row is a missing count, not a zero
    grid = pd.MultiIndex.from_product([sorted(keep.index), run], names=["port", "date"])
    panel = panel.set_index(["port", "date"]).reindex(grid).reset_index()
    ports = registry.load().set_index("name")
    panel["region"] = panel["port"].map(ports["region"]).fillna("Other")
    panel["port_code"] = panel["port"].astype("category").cat.codes.astype("int16")
    panel["region_code"] = panel["region"].astype("category").cat.codes.astype("int8")
    panel = panel.sort_values(["port", "date"]).reset_index(drop=True)
    logger.info("panel: %d ports x %d days (%s to %s), ports chosen on %s to %s", panel["port"].nunique(),
                len(run), run[0], run[-1], lo, hi)
    return panel


def md_table(frame: pd.DataFrame, digits: int = 3) -> str:
    """A DataFrame as a GitHub Markdown table (no tabulate dependency)."""

    def cell(v) -> str:
        if v is None or (isinstance(v, float) and np.isnan(v)):
            return ""
        if isinstance(v, float | np.floating):
            return f"{v:.{digits}f}".rstrip("0").rstrip(".") if abs(v) < 1e6 else f"{v:.3g}"
        return str(v)

    head = "| " + " | ".join(str(c) for c in frame.columns) + " |"
    rule = "|" + "---|" * len(frame.columns)
    rows = ["| " + " | ".join(cell(v) for v in row) + " |" for row in frame.itertuples(index=False)]
    return "\n".join([head, rule, *rows])
