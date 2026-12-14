"""BTS Supply Chain and Freight Indicators (US DOT, Socrata open data).

The one free, official record of US port queues, from 2021-07-27 and still
updated: containerships awaiting a berth at LA-LB, Savannah, all other ports
and all U.S. container ports, and containerships anchored off the East, Gulf
and West coasts. Used to validate the AIS-derived labels, and as a weekly
feature.

The whole dataset is a few tens of thousands of rows, so each pull replaces
the file.
"""

from __future__ import annotations

import logging
from pathlib import Path

import pandas as pd

from dockwise import config
from dockwise.ingest.http import get_json, new_client

logger = logging.getLogger(__name__)

FILE = config.RAW / "bts" / "freight_indicators.parquet"
PAGE = 50_000

AWAITING_BERTH = "Number of Containerships Awaiting Berths at all U.S. Ports"
ANCHORED = "Number of Containerships Anchored off U.S. Ports"

# BTS port label -> PortWatch port name
PORT_NAMES = {"LA-LB": "Los Angeles-Long Beach", "Savannah": "Savannah"}


def pull() -> Path:
    rows: list[dict] = []
    with new_client() as client:
        while True:
            page = get_json(
                client,
                config.BTS_FREIGHT_INDICATORS,
                {"$order": "id", "$limit": PAGE, "$offset": len(rows)},
            )
            rows.extend(page)
            if len(page) < PAGE:
                break
    if not rows:
        raise RuntimeError("BTS returned no rows")
    df = pd.DataFrame(rows)
    df["date"] = pd.to_datetime(df["date"]).dt.date
    df["value"] = pd.to_numeric(df["value1"], errors="coerce")
    keep = ["id", "date", "indicator", "measure1", "measure2", "value", "units", "note", "source"]
    df = df.reindex(columns=keep).sort_values(["indicator", "measure1", "measure2", "date"])
    FILE.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(FILE, index=False)
    logger.info("bts: %d rows, %d indicators", len(df), df["indicator"].nunique())
    return FILE


def awaiting_berth() -> pd.DataFrame:
    """Official queue counts: one row per (date, port) for LA-LB and Savannah."""
    df = pd.read_parquet(FILE)
    df = df[(df["indicator"] == AWAITING_BERTH) & df["measure1"].isin(PORT_NAMES)]
    out = df.assign(port=df["measure1"].map(PORT_NAMES))[["date", "port", "value"]]
    return out.rename(columns={"value": "bts_awaiting_berth"}).reset_index(drop=True)


# BTS series label -> the name used in reports
SERIES = {
    (AWAITING_BERTH, "LA-LB"): "LA-LB awaiting berth",
    (AWAITING_BERTH, "Savannah"): "Savannah awaiting berth",
    (AWAITING_BERTH, "All Other Ports"): "Other ports awaiting berth",
    (AWAITING_BERTH, "All U.S. Container Ports"): "All U.S. ports awaiting berth",
    (ANCHORED, "East"): "East Coast anchored",
    (ANCHORED, "Gulf"): "Gulf Coast anchored",
    (ANCHORED, "West"): "West Coast anchored",
}


def container_series() -> pd.DataFrame:
    """Every official container-ship queue count: one row per (date, series)."""
    df = pd.read_parquet(FILE)
    key = list(zip(df["indicator"], df["measure1"], strict=True))
    df = df.assign(series=[SERIES.get(k) for k in key]).dropna(subset=["series", "value"])
    return df[["date", "series", "value"]].rename(columns={"value": "official"}).reset_index(drop=True)
