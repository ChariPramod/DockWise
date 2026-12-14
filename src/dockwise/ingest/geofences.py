"""Reference geography used to decide what a stationary vessel is doing.

* NOAA anchorage areas (33 CFR 110): polygons where vessels are allowed to wait.
* USACE navigation facilities: ~20k points. Only the ~9.5k with facility type
  "Dock" are berths; the rest are river mileposts, locks, bridges, fleeting areas
  and anchorages, and must not be used to decide that a vessel is alongside.
  A stop next to a real dock is a vessel working cargo, not a vessel waiting.

USACE also publishes port "statistical area" polygons, but several of them are
simply municipal limits (the Port of Los Angeles polygon is the City of Los
Angeles), so they are not usable as berth geofences and are not ingested.
"""

from __future__ import annotations

import logging
from pathlib import Path

import pandas as pd
import shapely
from shapely.geometry import shape

from dockwise import config
from dockwise.ingest import arcgis
from dockwise.ingest.http import new_client

logger = logging.getLogger(__name__)

USACE_DOCKS = (
    "https://services7.arcgis.com/n1YM8pTrFmm7L4hs/arcgis/rest/services/Docks/FeatureServer/0"
)
ANCHORAGES_FILE = config.RAW / "geofences" / "anchorages.parquet"
DOCKS_FILE = config.RAW / "geofences" / "docks.parquet"

DOCK_FIELDS = (
    "OBJECTID,LATITUDE,LONGITUDE,NAV_UNIT_NAME,FAC_TYPE,PORT_NAME,UNLOCODE,STATE,"
    "PURPOSE,DEPTH_MAX,BERTHING_LARGEST"
)


def pull_anchorages() -> Path:
    rows = []
    with new_client() as client:
        for feature in arcgis.iter_features(
            config.NOAA_ANCHORAGES, oid_field="objectid", geometry=True, client=client
        ):
            if not feature.get("geometry"):
                continue
            geom = shapely.make_valid(shape(feature["geometry"]))
            props = feature["properties"]
            minx, miny, maxx, maxy = geom.bounds
            rows.append(
                {
                    "anchorage_id": int(props["objectid"]),
                    "name": props.get("anchoragename"),
                    "kind": props.get("anchoragetype"),
                    "cfr": props.get("codefederalregulations"),
                    "location": props.get("location"),
                    "min_lon": minx,
                    "min_lat": miny,
                    "max_lon": maxx,
                    "max_lat": maxy,
                    "geom_wkb": geom.wkb,
                }
            )
    if not rows:
        raise RuntimeError("NOAA returned no anchorage polygons")
    ANCHORAGES_FILE.parent.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(rows).to_parquet(ANCHORAGES_FILE, index=False)
    logger.info("anchorages: %d polygons", len(rows))
    return ANCHORAGES_FILE


def pull_docks() -> Path:
    with new_client() as client:
        rows = list(
            arcgis.iter_features(
                USACE_DOCKS, out_fields=DOCK_FIELDS, oid_field="OBJECTID", page_size=2000, client=client
            )
        )
    df = pd.DataFrame(rows).rename(columns=str.lower).rename(columns={"objectid": "dock_id"})
    df = df.dropna(subset=["latitude", "longitude"])
    df = df[df["latitude"].between(-90, 90) & df["longitude"].between(-180, 180)]
    if df.empty:
        raise RuntimeError("USACE returned no dock points")
    DOCKS_FILE.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(DOCKS_FILE, index=False)
    logger.info("docks: %d points", len(df))
    return DOCKS_FILE


def pull_all() -> list[Path]:
    return [pull_anchorages(), pull_docks()]


def load_anchorages() -> pd.DataFrame:
    df = pd.read_parquet(ANCHORAGES_FILE)
    df["geometry"] = shapely.from_wkb(df["geom_wkb"].to_numpy())
    return df.drop(columns=["geom_wkb"])


def load_docks(*, berths_only: bool = True) -> pd.DataFrame:
    """USACE facility points. By default only real docks (see module docstring)."""
    df = pd.read_parquet(DOCKS_FILE)
    if berths_only:
        df = df[df["fac_type"] == "Dock"]
    return df.reset_index(drop=True)
