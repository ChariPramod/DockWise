"""Model card for the labels themselves: how well the AIS-derived queue matches the official count.

The labels are the ground truth every model is trained and scored on, so they
get a card like any model. The agreement table comes from `labels/validate.py`
(BTS "containerships awaiting berth" at LA-LB and Savannah).
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from dockwise.labels import states, validate
from dockwise.models import common

NAME = "labels"
VERSION = "rules_v3.0"


def run() -> Path:
    table = validate.summary()
    validate.report()
    large = table[table["measure"] == "waiting_large_cargo_mean"]
    held = large[large["segment"].str.contains("held-out")]
    best = large.dropna(subset=["pearson"]).sort_values("days", ascending=False)

    def line(r: pd.Series) -> str:
        corr = f"correlation {r['pearson']:.2f}" if pd.notna(r["pearson"]) else "no variation to correlate"
        return (f"{r['segment']}: {r['days']} days, official mean {r['official_mean']}, "
                f"AIS mean {r['ais_mean']}, {corr}, mean gap {r['mean_abs_diff']} ships")

    summary = "Queue counts checked against the official BTS series. " + "; ".join(
        line(r) for _, r in (held if len(held) else best).head(3).iterrows())
    card = {
        "version": VERSION,
        "method": "hourly vessel states from NOAA AIS (berth / waiting / moving), waiting ships attributed to "
                  "a port by class-specific call volume over distance squared",
        "thresholds": {"still_kn": states.STILL_KN, "loiter_kn": states.LOITER_KN,
                       "loiter_nm_per_hour": states.LOITER_NM_PER_HOUR, "berth_dock_m": states.BERTH_DOCK_M},
        "agreement": table.to_dict("records"),
        "summary": summary,
        "caveats": [
            "AIS cannot separate container ships from other cargo ships; large cargo (200 m+) is the proxy.",
            "Queues held beyond shore-receiver range (LA-LB from mid-November 2021) are under-counted.",
        ],
    }
    common.write_card(NAME, card)
    return common.MODELS_DIR / NAME / "card.json"
