"""NOAA MarineCadastre nationwide AIS: the free source of ground truth for US port queues.

One zstd-compressed CSV per day, 2015 onward, about 8-9 million rows and 250 MB
compressed. Positions are terrestrial-receiver only and down-sampled to roughly
one per vessel per minute. Published quarterly, so this is a label source for
training and evaluation, not a live feed.

Each day is reduced on arrival to commercial ships (AIS types 70-89, cargo and
tanker, Class A transceivers): about 10% of rows. The raw file is deleted
unless asked for, because it can always be fetched again. Small craft with
those types are kept here and left out when the hours are classified
(`labels/states.py`, MIN_LENGTH_M), so that rule can change without a download.
"""

from __future__ import annotations

import logging
import time
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

import duckdb
import httpx

from dockwise import config
from dockwise.ingest.http import new_client

logger = logging.getLogger(__name__)

RAW_DIR = config.RAW / "noaa_ais"
POSITIONS_DIR = config.INTERIM / "ais_positions"

CARGO_TYPES = (70, 79)
TANKER_TYPES = (80, 89)
# Fewest ships a reduced day may hold. Of the 1,065 days built so far, the ones with the fewest
# positions still have more than 1,700, so fewer means the filter no longer fits NOAA's values.
MIN_SHIPS = 500

DOWNLOAD_ATTEMPTS = 4
# Several days are filtered at once; cap each DuckDB connection so they fit in RAM together.
DUCKDB_CONFIG = {"memory_limit": "2500MB", "threads": 2}


def day_url(day: date) -> str:
    return config.NOAA_AIS_URL.format(year=day.year, month=day.month, day=day.day)


def raw_path(day: date) -> Path:
    return RAW_DIR / f"ais-{day:%Y-%m-%d}.csv.zst"


def positions_path(day: date) -> Path:
    return POSITIONS_DIR / f"date={day:%Y-%m-%d}.parquet"


def download(day: date) -> Path:
    """Stream one day file to disk, retrying transient failures.

    Writes to a temp name so a partial file is never mistaken for a complete one.
    """
    target = raw_path(day)
    if target.exists():
        return target
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_suffix(".part")
    error: Exception | None = None
    for attempt in range(1, DOWNLOAD_ATTEMPTS + 1):
        try:
            with new_client(timeout=600) as client, client.stream("GET", day_url(day)) as response:
                response.raise_for_status()
                expected = int(response.headers.get("Content-Length", 0))
                with partial.open("wb") as handle:
                    for chunk in response.iter_bytes(1 << 20):
                        handle.write(chunk)
            size = partial.stat().st_size
            if expected and size != expected:
                raise OSError(f"truncated: {size:,} of {expected:,} bytes")
            partial.rename(target)
            return target
        except httpx.HTTPStatusError as exc:
            status = exc.response.status_code
            if status == 404:
                raise FileNotFoundError(f"{day}: not published") from exc
            if status < 500 and status != 429:
                raise
            error = exc
        except (httpx.TransportError, OSError) as exc:
            error = exc
        partial.unlink(missing_ok=True)
        if attempt < DOWNLOAD_ATTEMPTS:
            wait = 15 * attempt
            logger.warning("%s: download failed (%s); retry in %ds", day, error, wait)
            time.sleep(wait)
    raise OSError(f"{day}: download failed after {DOWNLOAD_ATTEMPTS} attempts: {error}")


def _count(con: duckdb.DuckDBPyConnection, path: Path) -> tuple[int, int]:
    """Rows and distinct ships in a reduced day file."""
    return con.sql(f"SELECT count(*), count(DISTINCT mmsi) FROM read_parquet('{path}')").fetchall()[0]


def _is_done(out: Path) -> bool:
    """Whether the day was reduced before. A file without rows does not count."""
    if not out.exists():
        return False
    with duckdb.connect(config=DUCKDB_CONFIG) as con:
        return _count(con, out)[0] > 0


def filter_day(day: date, *, keep_raw: bool = False) -> Path:
    """Reduce a raw day file to de-duplicated commercial-ship positions in Parquet.

    A day with fewer than MIN_SHIPS ships is an error: nothing is written and the raw file stays.
    """
    out = positions_path(day)
    if _is_done(out):
        return out
    out.unlink(missing_ok=True)  # an empty file from an earlier run
    raw = download(day)
    out.parent.mkdir(parents=True, exist_ok=True)
    partial = out.with_suffix(".part")
    con = duckdb.connect(config=DUCKDB_CONFIG)  # own connection: days run in parallel threads
    con.sql(
        f"""
        COPY (
            SELECT DISTINCT
                mmsi::BIGINT                                   AS mmsi,
                base_date_time                                 AS ts,
                longitude::DOUBLE                              AS lon,
                latitude::DOUBLE                               AS lat,
                sog::FLOAT                                     AS sog,
                cog::FLOAT                                     AS cog,
                status::SMALLINT                               AS nav_status,
                vessel_type::SMALLINT                          AS vessel_type,
                length::SMALLINT                               AS length_m,
                draft::FLOAT                                   AS draft_m,
                nullif(trim(vessel_name), '')                  AS vessel_name,
                try_cast(regexp_extract(imo, '([0-9]{{7}})', 1) AS INTEGER) AS imo
            FROM read_csv('{raw}', header = true)
            WHERE vessel_type BETWEEN {CARGO_TYPES[0]} AND {TANKER_TYPES[1]}
              AND transceiver = 'A'
              AND latitude BETWEEN -90 AND 90
              AND longitude BETWEEN -180 AND 180
              AND mmsi BETWEEN 200000000 AND 799999999
            ORDER BY mmsi, ts
        ) TO '{partial}' (FORMAT parquet, COMPRESSION zstd)
        """
    )
    rows, ships = _count(con, partial)
    con.close()
    if ships < MIN_SHIPS:
        partial.unlink()
        raise ValueError(f"{day}: only {ships:,} ships, expected at least {MIN_SHIPS:,}; kept {raw}")
    partial.rename(out)
    logger.info("%s: kept %s commercial-ship positions", day, f"{rows:,}")
    if not keep_raw:
        raw.unlink(missing_ok=True)
    return out


@dataclass(frozen=True)
class DayResult:
    day: date
    path: Path | None
    error: str | None = None


def _filter_safely(day: date, keep_raw: bool) -> DayResult:
    try:
        return DayResult(day, filter_day(day, keep_raw=keep_raw))
    except Exception as exc:  # one bad day must not stop a two-year backfill
        logger.error("%s: %s", day, exc)
        return DayResult(day, None, str(exc))


def ingest_days(days: list[date], *, keep_raw: bool = False, workers: int = 3) -> Iterator[DayResult]:
    """Download and filter the given days, a few at a time. Yields results in day order.

    Days already filtered are skipped, so an interrupted backfill resumes where it stopped.
    """
    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        yield from pool.map(lambda day: _filter_safely(day, keep_raw), sorted(set(days)))


def ingest_range(
    first: date, last: date, *, keep_raw: bool = False, workers: int = 3, every: int = 1
) -> Iterator[DayResult]:
    """Every `every`-th day from `first` to `last` inclusive."""
    days = [first + timedelta(days=n) for n in range(0, (last - first).days + 1, max(1, every))]
    yield from ingest_days(days, keep_raw=keep_raw, workers=workers)
