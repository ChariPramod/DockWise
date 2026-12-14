"""The port registry: one table that every other component reads.

v2 kept port coordinates in two hand-typed tables (Python and JavaScript) that
disagreed for 36 ports, plus three separate alias lists. Here the registry is
generated from the IMF PortWatch ports database, so the id used by the daily
data, the coordinates on the map and the name in the UI cannot drift apart.

`name` is PortWatch's name and the join key used by every label table, so it is
never edited. Known problems in the source are corrected in `display_name` and
recorded in `quirk` instead.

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

# PortWatch name -> (display name, what is wrong in the source)
CORRECTIONS: dict[str, tuple[str, str]] = {
    "Freeport (US-FL)": ("Freeport, TX", "PortWatch labels it Florida; its coordinates are Freeport, Texas"),
    "Brownsville (US-PA)": ("Brownsville, TX", "PortWatch labels it Pennsylvania; it is Brownsville, Texas"),
    "Sydney": ("Sydney, NS (Canada)", "listed as a US port, but located in Nova Scotia"),
    "Portmouth": ("Portsmouth, NH", "misspelt in PortWatch"),
    "Barbor's Point": ("Barbers Point", "misspelt in PortWatch"),
    "EL Segundo": ("El Segundo", None),
    "Tampa Port": ("Tampa", None),
    "Houston (US-TX)": ("Houston", None),
    "Everett (US-WA)": ("Everett, WA", None),
    "Bridgeport (US-CT)": ("Bridgeport, CT", None),
    "Burns Harbour": ("Burns Harbor", None),
    "United States - Offshore Oil Terminal 1": ("Louisiana Offshore Oil Port", None),
}

# Ports whose recorded location is outside US waters: never monitored.
OUTSIDE_US = {"Sydney"}

REGIONS = ("West Coast", "East Coast", "Gulf Coast", "Great Lakes", "Alaska", "Hawaii", "Other")


def region_of(lat: float, lon: float) -> str:
    """Coastal region, matching the East / Gulf / West split BTS uses for anchored ships."""
    if lat >= 51 and lon < -129:
        return "Alaska"
    if lat < 23 and lon < -150:
        return "Hawaii"
    if lon < -115:
        return "West Coast"
    if 41 <= lat <= 49 and -93 <= lon <= -76:
        return "Great Lakes"
    if lat < 31.5 and -98 <= lon <= -82.0:
        return "Gulf Coast"
    if lon > -82.0 and 24 <= lat <= 47.5:
        return "East Coast"
    return "Other"


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def normalize_locode(value: object) -> str | None:
    """'US HOU' -> 'USHOU'. Empty and malformed codes become None."""
    if not isinstance(value, str):
        return None
    code = re.sub(r"\s+", "", value).upper()
    return code if re.fullmatch(r"[A-Z]{2}[A-Z0-9]{3}", code) else None


@lru_cache(maxsize=1)
def load() -> pd.DataFrame:
    """One row per port: ids, names, coordinates, region and how much of each vessel class calls there."""
    raw = pd.read_parquet(portwatch.PORTS_DB_FILE)
    names = raw["portname"]
    df = pd.DataFrame(
        {
            "port_id": raw["portid"],
            "name": names,
            "display_name": names.map(lambda n: CORRECTIONS.get(n, (n, None))[0]),
            "slug": names.map(lambda n: slugify(CORRECTIONS.get(n, (n, None))[0])),
            "locode": raw["LOCODE"].map(normalize_locode),
            "lat": raw["lat"].astype(float),
            "lon": raw["lon"].astype(float),
            "calls_total": raw["vessel_count_total"].fillna(0).astype(int),
            "calls_container": raw["vessel_count_container"].fillna(0).astype(int),
            "calls_cargo": raw[list(CARGO_COUNTS)].fillna(0).sum(axis=1).astype(int),
            "calls_tanker": raw["vessel_count_tanker"].fillna(0).astype(int),
            "quirk": names.map(lambda n: CORRECTIONS.get(n, (n, None))[1]),
        }
    )
    df["region"] = [region_of(lat, lon) for lat, lon in zip(df["lat"], df["lon"], strict=True)]
    df["in_us_waters"] = ~df["name"].isin(OUTSIDE_US)
    if df["port_id"].duplicated().any() or df["slug"].duplicated().any():
        raise ValueError("port registry has duplicate ids or slugs")
    return df.sort_values("name").reset_index(drop=True)


def by_name() -> dict[str, dict]:
    """PortWatch name -> registry row, for joining label tables."""
    return {row["name"]: row for row in load().to_dict("records")}


def export_json(path: Path) -> Path:
    """Write the registry for the frontend (and anything else not written in Python)."""
    records = load().round({"lat": 5, "lon": 5}).to_dict("records")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(records, indent=1, default=str) + "\n")
    return path
