"""IMF PortWatch connector.

PortWatch publishes daily port-call counts weekly (Tuesdays) and revises recent
days afterwards. v2 stored rows with INSERT ... ON CONFLICT DO NOTHING keyed on
`date > max(date)`, so a revised value was never picked up and a late-arriving
row for an older date was never fetched.

v3 keeps every pull as an immutable "vintage" file with a `pulled_at` stamp.
The current view is "latest vintage wins per (portid, date)". The vintages are
also what make an honest backtest possible later: they record what was actually
known on a given day.
"""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import duckdb
import pandas as pd

from dockwise import config
from dockwise.ingest import arcgis
from dockwise.ingest.http import new_client

logger = logging.getLogger(__name__)

DAILY_PORTS_DIR = config.RAW / "portwatch" / "daily_ports"
DAILY_CHOKEPOINTS_DIR = config.RAW / "portwatch" / "daily_chokepoints"
PORTS_DB_FILE = config.RAW / "portwatch" / "ports_database.parquet"
DISRUPTIONS_FILE = config.RAW / "portwatch" / "disruptions.parquet"

FIRST_YEAR = 2019


def _normalize_date(series: pd.Series) -> pd.Series:
    """PortWatch serves `date` as 'YYYY-MM-DD' on one layer and epoch-ms on another."""
    if pd.api.types.is_numeric_dtype(series):
        return pd.to_datetime(series, unit="ms").dt.normalize()
    return pd.to_datetime(series, errors="coerce").dt.normalize()


def _fetch(layer_url: str, where: str) -> list[dict]:
    with new_client() as client:
        return list(arcgis.iter_features(layer_url, where, client=client))


def _fetch_by_year(layer_url: str, base_where: str, years: list[int], workers: int) -> pd.DataFrame:
    wheres = [f"{base_where} AND year = {y}" for y in years]
    with ThreadPoolExecutor(max_workers=workers) as pool:
        chunks = list(pool.map(lambda w: _fetch(layer_url, w), wheres))
    rows = [row for chunk in chunks for row in chunk]
    return pd.DataFrame(rows)


def _write_vintage(df: pd.DataFrame, directory: Path) -> Path:
    directory.mkdir(parents=True, exist_ok=True)
    pulled_at = datetime.now(UTC).replace(microsecond=0)
    df = df.copy()
    df["date"] = _normalize_date(df["date"])
    df = df.dropna(subset=["date"]).drop(columns=["ObjectId"], errors="ignore")
    df["pulled_at"] = pd.Timestamp(pulled_at).tz_localize(None)
    path = directory / f"vintage={pulled_at:%Y%m%dT%H%M%SZ}.parquet"
    df.to_parquet(path, index=False)
    return path


def pull_daily_ports(
    iso3: str = "USA", *, full: bool = False, lookback_days: int = 45, workers: int = 4
) -> Path:
    """Pull daily port calls for one country and store them as a new vintage.

    `full=True` fetches all history. Otherwise the trailing `lookback_days` are
    re-fetched, which both extends the series and captures revisions.
    """
    base = f"ISO3 = '{iso3}'"
    expected: int | None = None
    if full or not any(DAILY_PORTS_DIR.glob("vintage=*.parquet")):
        years = list(range(FIRST_YEAR, date.today().year + 1))
        expected = arcgis.count(config.PORTWATCH_DAILY_PORTS, base)
        df = _fetch_by_year(config.PORTWATCH_DAILY_PORTS, base, years, workers)
    else:
        since = date.today() - timedelta(days=lookback_days)
        df = pd.DataFrame(_fetch(config.PORTWATCH_DAILY_PORTS, f"{base} AND date >= '{since}'"))
    if df.empty:
        raise RuntimeError("PortWatch returned no port rows; refusing to write an empty vintage")
    if expected is not None and len(df) != expected:
        raise RuntimeError(
            f"PortWatch pull is incomplete: got {len(df):,} rows, the server reports {expected:,}"
        )
    path = _write_vintage(df, DAILY_PORTS_DIR)
    logger.info("daily ports: wrote %s rows to %s", f"{len(df):,}", path.name)
    return path


def pull_daily_chokepoints(*, full: bool = False, lookback_days: int = 45, workers: int = 4) -> Path:
    if full or not any(DAILY_CHOKEPOINTS_DIR.glob("vintage=*.parquet")):
        years = list(range(FIRST_YEAR, date.today().year + 1))
        df = _fetch_by_year(config.PORTWATCH_DAILY_CHOKEPOINTS, "1=1", years, workers)
    else:
        since = date.today() - timedelta(days=lookback_days)
        df = pd.DataFrame(
            _fetch(config.PORTWATCH_DAILY_CHOKEPOINTS, f"date >= DATE '{since}'")
        )
    if df.empty:
        raise RuntimeError("PortWatch returned no chokepoint rows")
    path = _write_vintage(df, DAILY_CHOKEPOINTS_DIR)
    logger.info("daily chokepoints: wrote %s rows to %s", f"{len(df):,}", path.name)
    return path


def pull_ports_database(iso3: str = "USA") -> Path:
    """Port reference data: id, name, LOCODE, coordinates, vessel mix, top industries."""
    df = pd.DataFrame(_fetch(config.PORTWATCH_PORTS_DB, f"ISO3 = '{iso3}'"))
    if df.empty:
        raise RuntimeError("PortWatch returned no ports")
    PORTS_DB_FILE.parent.mkdir(parents=True, exist_ok=True)
    df.drop(columns=["ObjectId"], errors="ignore").to_parquet(PORTS_DB_FILE, index=False)
    return PORTS_DB_FILE


def pull_disruptions() -> Path:
    """Named disruption events (strikes, storms, closures) with dates and affected ports."""
    df = pd.DataFrame(_fetch(config.PORTWATCH_DISRUPTIONS, "1=1"))
    DISRUPTIONS_FILE.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(DISRUPTIONS_FILE, index=False)
    return DISRUPTIONS_FILE


def _current(directory: Path, key: str, as_of: datetime | None) -> pd.DataFrame:
    files = sorted(directory.glob("vintage=*.parquet"))
    if not files:
        raise FileNotFoundError(f"no vintages under {directory}; run the ingest first")
    glob = str(directory / "vintage=*.parquet")
    cutoff = "" if as_of is None else f"WHERE pulled_at <= TIMESTAMP '{as_of:%Y-%m-%d %H:%M:%S}'"
    query = f"""
        SELECT * EXCLUDE (rn) FROM (
            SELECT *, row_number() OVER (PARTITION BY {key}, date ORDER BY pulled_at DESC) AS rn
            FROM read_parquet('{glob}', union_by_name = true)
            {cutoff}
        ) WHERE rn = 1
        ORDER BY {key}, date
    """
    return duckdb.sql(query).df()


def load_daily_ports(as_of: datetime | None = None) -> pd.DataFrame:
    """Latest known value per (port, date). Pass `as_of` to see the data as it stood then."""
    return _current(DAILY_PORTS_DIR, "portid", as_of)


def load_daily_chokepoints(as_of: datetime | None = None) -> pd.DataFrame:
    return _current(DAILY_CHOKEPOINTS_DIR, "portid", as_of)
