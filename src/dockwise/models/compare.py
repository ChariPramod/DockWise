"""Compare your model run with the published one (`dockwise data-pack` installs its cards).

Every number in a model card is compared with the same number in the reference card. An
unchanged checkout on the data pack should show no difference; after a change, the list
shows what moved. It says what changed, not whether that is good: read each card's gate.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import pandas as pd

from dockwise import config

REFERENCE_DIR = config.DATA_DIR / "reference"
TOLERANCE = 0.001  # relative; smaller moves come from the platform's floating point


def _numbers(value, path: str = "") -> dict[str, float]:
    """Every number in a card, by its path. List items are named by position."""
    if isinstance(value, bool) or value is None or isinstance(value, str):
        return {}
    if isinstance(value, int | float):
        return {path: float(value)}
    items = value.items() if isinstance(value, dict) else enumerate(value)
    out = {}
    for key, item in items:
        out |= _numbers(item, f"{path}.{key}" if path else str(key))
    return out


def differences(reference: dict, mine: dict, tolerance: float = TOLERANCE) -> pd.DataFrame:
    """The numbers that differ by more than `tolerance` (relative), or are in one card only."""
    a, b = _numbers(reference), _numbers(mine)
    rows = [{"number": k, "reference": a.get(k, math.nan), "yours": b.get(k, math.nan)}
            for k in dict.fromkeys([*a, *b])
            if k not in a or k not in b or not math.isclose(a[k], b[k], rel_tol=tolerance, abs_tol=1e-9)]
    return pd.DataFrame(rows, columns=["number", "reference", "yours"])


def compare(models_dir: Path, reference_dir: Path = REFERENCE_DIR) -> dict[str, pd.DataFrame | None]:
    """Differences per model with a reference card; None for a model you have not run."""
    cards = sorted(reference_dir.glob("*/card.json"))
    if not cards:
        raise FileNotFoundError(f"no reference cards in {reference_dir}: run `dockwise data-pack` first")
    out = {}
    for card in cards:
        own = models_dir / card.parent.name / "card.json"
        out[card.parent.name] = differences(json.loads(card.read_text()),
                                            json.loads(own.read_text())) if own.exists() else None
    return out
