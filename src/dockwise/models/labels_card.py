"""Model card for the labels themselves: how well the AIS-derived queue matches the official count.

The labels are the ground truth every model is trained and scored on, so they
get a card like any model. The agreement table comes from `labels/validate.py`
(the seven BTS container-ship queue series).
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from dockwise.labels import episodes, port_day, states, validate, vessels
from dockwise.models import common

NAME = "labels"
VERSION = "rules_v3.2"
HEADLINE = ("LA-LB awaiting berth", "Savannah awaiting berth", "All U.S. ports awaiting berth")
DESCRIBED = {
    "waiting_container_mean": "ships tagged as container ships",
    "waiting_large_cargo_mean": "cargo ships of 200 m and over",
}


def run() -> Path:
    table = validate.summary()
    validate.report()
    measure = ("waiting_container_mean" if (table["measure"] == "waiting_container_mean").any()
               else "waiting_large_cargo_mean")
    chosen = table[table["measure"] == measure]
    held = chosen[chosen["segment"].str.endswith("held-out period") & chosen["series"].isin(HEADLINE)]
    best = chosen.dropna(subset=["pearson"]).sort_values("days", ascending=False)

    def line(r: pd.Series) -> str:
        corr = f"correlation {r['pearson']:.2f}" if pd.notna(r["pearson"]) else "no variation to correlate"
        return (f"{r['segment']}: {r['days']} dates, official mean {r['official_mean']}, "
                f"AIS mean {r['ais_mean']} (bias {r['bias']:+}), {corr}, "
                f"within 2 ships on {r['within_2']:.0%} of dates")

    summary = (f"Waiting {DESCRIBED[measure]} checked against the official BTS series. "
               + "; ".join(line(r) for _, r in (held if len(held) else best).head(3).iterrows()))
    tag_check = vessels.last_check()
    card = {
        "version": VERSION,
        "method": "hourly vessel states from NOAA AIS (berth / waiting / moving) for ships of 100 m and over; "
                  "a berthed ship is at the nearest port, a waiting ship is attributed by class-specific call "
                  "volume over distance squared, and neither counts at a US port when bound for a foreign one or "
                  "in foreign waters; container ships tagged by the docks they berth at",
        "thresholds": {"still_kn": states.STILL_KN, "loiter_kn": states.LOITER_KN,
                       "loiter_nm_per_hour": states.LOITER_NM_PER_HOUR, "berth_dock_m": states.BERTH_DOCK_M,
                       "min_length_m": states.MIN_LENGTH_M, "max_wait_days": episodes.MAX_WAIT_DAYS,
                       "min_coverage_hours": port_day.MIN_COVERAGE_HOURS,
                       "dock_liner_share": tag_check.get("dock_liner_share", vessels.DOCK_LINER_SHARE),
                       "ship_container_share": tag_check.get("ship_container_share",
                                                             vessels.SHIP_CONTAINER_SHARE)},
        "measure": measure,
        "container_tag_check": {k: v for k, v in tag_check.items() if k != "grid"},
        "container_tag_grid": tag_check.get("grid", []),
        "agreement": table.to_dict("records"),
        "summary": summary,
        "caveats": [
            "AIS does not say which cargo ships carry containers; the tag comes from where each ship berths, "
            "so a ship not yet seen at a berth is not counted as a container ship.",
            "Queues held beyond shore-receiver range (LA-LB from mid-November 2021) are under-counted.",
            "Coast and national totals cover the US ports in the registry, not every US port.",
            "A vessel that never reports its length is kept, so a few small craft are still counted.",
        ],
    }
    common.write_card(NAME, card)
    return common.MODELS_DIR / NAME / "card.json"
