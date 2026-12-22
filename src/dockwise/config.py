"""Paths and endpoints. Everything is overridable by environment variable.

The data directory is a small local "lake" with three zones:

    raw/        bytes exactly as the source served them (or a lossless Parquet copy)
    interim/    filtered or reshaped, still source-shaped (e.g. AIS positions near ports)
    processed/  tables the models and API read (port-day labels, forecasts, backtests)

In production the same layout lives in an object-storage bucket (R2 or S3); only
`DOCKWISE_DATA_DIR` changes.
"""

from __future__ import annotations

import os
from pathlib import Path


def _repo_root() -> Path:
    here = Path(__file__).resolve()
    for parent in here.parents:
        if (parent / "pyproject.toml").exists():
            return parent
    return Path.cwd()


DATA_DIR = Path(os.environ.get("DOCKWISE_DATA_DIR", _repo_root() / "data"))
RAW = DATA_DIR / "raw"
INTERIM = DATA_DIR / "interim"
PROCESSED = DATA_DIR / "processed"

# IMF PortWatch (ArcGIS Online, org weJ1QsnbMYJlCHdG)
PORTWATCH_BASE = "https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services"
PORTWATCH_DAILY_PORTS = f"{PORTWATCH_BASE}/Daily_Ports_Data/FeatureServer/0"
PORTWATCH_DAILY_CHOKEPOINTS = f"{PORTWATCH_BASE}/Daily_Chokepoints_Data/FeatureServer/0"
PORTWATCH_PORTS_DB = f"{PORTWATCH_BASE}/PortWatch_ports_database/FeatureServer/0"
PORTWATCH_DISRUPTIONS = f"{PORTWATCH_BASE}/portwatch_disruptions_database/FeatureServer/0"

# NOAA Office for Coastal Management, MarineCadastre nationwide AIS (daily, 1-minute sampled)
NOAA_AIS_URL = "https://noaaocm.blob.core.windows.net/ais/csv2/csv{year}/ais-{year}-{month:02d}-{day:02d}.csv.zst"

# Geofences
NOAA_ANCHORAGES = "https://coast.noaa.gov/arcgis/rest/services/Hosted/Anchorages/FeatureServer/0"
USACE_PORT_AREAS = (
    "https://services7.arcgis.com/n1YM8pTrFmm7L4hs/arcgis/rest/services/"
    "Port_Statistical_Area/FeatureServer/0"
)
# Natural Earth 1:10m country outlines (public domain), for telling US waters from foreign ones
NATURAL_EARTH_COUNTRIES = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
    "ne_10m_admin_0_countries.geojson"
)

# US DOT Bureau of Transportation Statistics, Supply Chain and Freight Indicators (Socrata)
BTS_FREIGHT_INDICATORS = "https://data.bts.gov/resource/y5ut-ibwt.json"

# Sent with every request. Public data APIs ask automated clients to identify themselves.
USER_AGENT = os.environ.get("DOCKWISE_USER_AGENT", "dockwise-research/3.0")
