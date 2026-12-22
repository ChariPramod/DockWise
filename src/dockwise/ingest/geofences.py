"""Reference geography used to decide what a stationary vessel is doing.

* NOAA anchorage areas (33 CFR 110): polygons where vessels are allowed to wait.
* USACE navigation facilities: ~20k points. Only the ~9.5k with facility type
  "Dock" are berths; the rest are river mileposts, locks, bridges, fleeting areas
  and anchorages, and must not be used to decide that a vessel is alongside.
  A stop next to a real dock is a vessel working cargo, not a vessel waiting.

USACE also publishes port "statistical area" polygons, but several of them are
simply municipal limits (the Port of Los Angeles polygon is the City of Los
Angeles), so they are not usable as berth geofences and are not ingested.

* Natural Earth country outlines (1:10m, public domain), for the US and its
  neighbours only: they tell US waters from foreign ones near a border
  (`labels/reference.py`).
"""

from __future__ import annotations

import logging
from pathlib import Path

import numpy as np
import pandas as pd
import shapely
from shapely.geometry import shape

from dockwise import config
from dockwise.ingest import arcgis, portwatch
from dockwise.ingest.http import new_client

logger = logging.getLogger(__name__)

USACE_DOCKS = (
    "https://services7.arcgis.com/n1YM8pTrFmm7L4hs/arcgis/rest/services/Docks/FeatureServer/0"
)
ANCHORAGES_FILE = config.RAW / "geofences" / "anchorages.parquet"
DOCKS_FILE = config.RAW / "geofences" / "docks.parquet"
COUNTRIES_FILE = config.RAW / "geofences" / "countries.parquet"
US_SOVEREIGN = "US1"  # Natural Earth's sovereignty code for the US, its states and its territories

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


def _circle(lat: float, lon: float, nm: float) -> shapely.Polygon:
    """A circle of `nm` around a point, in degrees: longitude stretched by 1 / cos(latitude)."""
    t = np.linspace(0.0, 2.0 * np.pi, 73)
    r = nm / 60.0
    x = lon + r * np.cos(t) / np.cos(np.radians(lat))
    return shapely.Polygon(np.column_stack([x, lat + r * np.sin(t)]))


def select_countries(countries: pd.DataFrame, us_ports: pd.DataFrame,
                     nm: float = portwatch.NEIGHBOUR_NM) -> pd.DataFrame:
    """The US (with its territories), portwatch.NEIGHBOUR_ISO3, and every other country
    with land within `nm` of a US port. `countries` needs `iso3`, `us` and `geometry`."""
    tree = shapely.STRtree(countries["geometry"].to_numpy())
    circles = [_circle(lat, lon, nm) for lat, lon in zip(us_ports["lat"], us_ports["lon"], strict=True)]
    _, near = tree.query(circles, predicate="intersects")
    keep = countries["us"] | countries["iso3"].isin(portwatch.NEIGHBOUR_ISO3)
    keep.iloc[np.unique(near)] = True
    return countries[keep].reset_index(drop=True)


def pull_countries() -> Path:
    """Country outlines of the US and its neighbours (`select_countries`), from Natural Earth.

    The whole layer is read and only the countries needed are kept. Needs the US
    ports database.
    """
    from dockwise.ports import registry  # the registry reads the portwatch files

    with new_client(timeout=300) as client:
        response = client.get(config.NATURAL_EARTH_COUNTRIES)
        response.raise_for_status()
        features = response.json()["features"]
    rows = [{"iso3": f["properties"]["ADM0_A3"], "name": f["properties"]["ADMIN"],
             "sovereign": f["properties"]["SOV_A3"], "geometry": shapely.make_valid(shape(f["geometry"]))}
            for f in features if f.get("geometry")]
    countries = pd.DataFrame(rows)
    countries["us"] = countries["sovereign"] == US_SOVEREIGN
    us_ports = registry.load()
    out = select_countries(countries, us_ports[us_ports["in_us_waters"].astype(bool)])
    if not out["us"].any() or out["us"].all():
        raise RuntimeError("Natural Earth: expected the US and at least one neighbour")
    out = out.assign(geom_wkb=shapely.to_wkb(out["geometry"].to_numpy())).drop(columns=["geometry"])
    COUNTRIES_FILE.parent.mkdir(parents=True, exist_ok=True)
    out.to_parquet(COUNTRIES_FILE, index=False)
    logger.info("countries: %s", ", ".join(out["iso3"]))
    return COUNTRIES_FILE


def load_countries() -> pd.DataFrame:
    """The stored country outlines (`iso3, name, sovereign, us, geometry`), or an empty table
    before `pull_countries`."""
    if not COUNTRIES_FILE.exists():
        return pd.DataFrame({"iso3": [], "name": [], "sovereign": [], "us": pd.Series([], dtype=bool),
                             "geometry": []})
    df = pd.read_parquet(COUNTRIES_FILE)
    df["geometry"] = shapely.from_wkb(df["geom_wkb"].to_numpy())
    return df.drop(columns=["geom_wkb"])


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
