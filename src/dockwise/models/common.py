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
from datetime import UTC, date, datetime
from pathlib import Path

import numpy as np
import pandas as pd

from dockwise import config
from dockwise.labels import episodes, port_day
from dockwise.ports import registry

logger = logging.getLogger(__name__)

MODELS_DIR = config.PROCESSED / "models"
# Same rule as the serving layer: a port is modelled when it averages at least one ship present.
MIN_SHIPS_PRESENT = 1.0
MIN_RUN_DAYS = 120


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


def daily_panel(labels: pd.DataFrame | None = None, min_present: float = MIN_SHIPS_PRESENT) -> pd.DataFrame:
    """Port-day labels on the longest run of consecutive days, for ports with real traffic.

    Forecasting and anomaly detection need an unbroken daily series; the weekly
    sample days used to validate the labels are not part of it. The result has
    every modelled port on every day of the run, ordered by port then date, plus
    integer codes for the port and its region.
    """
    labels = port_day.load() if labels is None else labels
    run = longest_run(list(labels["date"].unique()))
    if len(run) < MIN_RUN_DAYS:
        raise RuntimeError(
            f"the longest run of consecutive labelled days is {len(run)} days; models need "
            f"{MIN_RUN_DAYS}. Build labels for a continuous range first."
        )
    panel = labels[labels["date"].between(run[0], run[-1])].copy()
    present = (panel["waiting_mean"] + panel["at_berth_mean"]).groupby(panel["port"]).mean()
    keep = present[present >= min_present].index
    panel = panel[panel["port"].isin(keep)]
    ports = registry.load().set_index("name")
    panel["region"] = panel["port"].map(ports["region"]).fillna("Other")
    panel["port_code"] = panel["port"].astype("category").cat.codes.astype("int16")
    panel["region_code"] = panel["region"].astype("category").cat.codes.astype("int8")
    panel = panel.sort_values(["port", "date"]).reset_index(drop=True)
    logger.info("panel: %d ports x %d days (%s to %s)", panel["port"].nunique(), len(run), run[0], run[-1])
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
