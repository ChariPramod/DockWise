"""The port registry: one table that every other component reads.

v2 kept port coordinates in two hand-typed tables (Python and JavaScript) that
disagreed for 36 ports, plus three separate alias lists. Here the registry is
generated from the IMF PortWatch ports database, so the id used by the daily
data, the coordinates on the map and the name in the UI cannot drift apart.

`export_json` writes the file the frontend imports.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

import pandas as pd

from dockwise.ingest import portwatch

CARGO_COUNTS = (
    "vessel_count_container",
    "vessel_count_dry_bulk",
    "vessel_count_general_cargo",
    "vessel_count_RoRo",
)


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


@lru_cache(maxsize=1)
def load() -> pd.DataFrame:
    """One row per port: ids, coordinates and how much of each vessel class calls there."""
    raw = pd.read_parquet(portwatch.PORTS_DB_FILE)
    df = pd.DataFrame(
        {
            "port_id": raw["portid"],
            "name": raw["portname"],
            "slug": raw["portname"].map(slugify),
            "locode": raw["LOCODE"],
            "lat": raw["lat"].astype(float),
            "lon": raw["lon"].astype(float),
            "calls_total": raw["vessel_count_total"].fillna(0).astype(int),
            "calls_container": raw["vessel_count_container"].fillna(0).astype(int),
            "calls_cargo": raw[list(CARGO_COUNTS)].fillna(0).sum(axis=1).astype(int),
            "calls_tanker": raw["vessel_count_tanker"].fillna(0).astype(int),
        }
    )
    if df["port_id"].duplicated().any() or df["slug"].duplicated().any():
        raise ValueError("port registry has duplicate ids or slugs")
    return df.sort_values("name").reset_index(drop=True)


def export_json(path: Path) -> Path:
    """Write the registry for the frontend (and anything else not written in Python)."""
    records = load().round({"lat": 5, "lon": 5}).to_dict("records")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(records, indent=1) + "\n")
    return path
