"""Hourly vessel states: what each cargo ship and tanker was doing, hour by hour.

    berth    stationary next to a real dock, or stationary and reporting "moored"
    waiting  near a port and going nowhere: at anchor, or drifting in a small area
    moving   everything else

This is the ground truth v2 never had. v2 called a port "congested" when more
ships than usual *arrived*; a port is congested when ships cannot get a berth
and have to *wait*. The rules are deliberately simple and every threshold is a
named constant, because the result is checked against an official count (see
`validate.py`) and the rules will be tuned against it.

A ship at a berth is charged to the nearest port, a waiting ship to the port
it is most plausibly waiting for, and neither to a US port when it is at or
bound for a foreign one (`reference.Reference.attribute`).

Offshore supply vessels, dredges, quarter boats and other local craft carry
cargo and tanker AIS types too, and sit at their berths or anchorages for
months: under 100 m they were 5% of the vessels but 22% of the berth hours in
January-June 2025. Their hours are dropped before anything is counted
(`in_scope`).

Known limits, stated rather than hidden:

* NOAA's data is from shore receivers, so a queue held more than ~40-50 nm
  offshore (as LA-LB did from mid-November 2021) is invisible.
* AIS types 70-79 are all "cargo". `large` (200 m and over) is a rough proxy
  for container ships; `vessels.py` tags them properly, by the docks they use.
* Berths missing from the USACE dock list are caught only if the crew set the
  navigation status to "moored".
* A vessel that never reports its length is kept, so a small craft without
  static data is still counted.
"""

from __future__ import annotations

import logging
from collections.abc import Sequence
from datetime import date, timedelta
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

from dockwise import config
from dockwise.ingest import noaa_ais
from dockwise.labels import reference

logger = logging.getLogger(__name__)

STATES_DIR = config.INTERIM / "vessel_hours"

STILL_KN = 0.5  # median speed in the hour at or below this = stationary
LOITER_KN = 3.0  # drifting ships make 1-2 kn without going anywhere
LOITER_NM_PER_HOUR = 1.25  # area covered over the surrounding hours, per hour of span
LOITER_WINDOW_HOURS = 2  # hours either side used to measure that area
BERTH_DOCK_M = 500.0  # 90% of "moored" stops are within ~600 m of a USACE dock point
LARGE_VESSEL_M = 200
# Shorter vessels with cargo or tanker types are local craft, not ships calling: under 100 m
# they averaged over 1,000 berth hours each in six months of 2025, against about 200 for
# ships of 150 m and over.
MIN_LENGTH_M = 100
NAV_ANCHORED, NAV_MOORED = 1, 5


def states_path(day: date) -> Path:
    return STATES_DIR / f"date={day:%Y-%m-%d}.parquet"


def vessel_hours(days: Sequence[date]) -> pd.DataFrame:
    """One row per vessel per hour for the given days, with how much ground it covered."""
    files = [str(noaa_ais.positions_path(d)) for d in days if noaa_ais.positions_path(d).exists()]
    if not files:
        raise FileNotFoundError(f"no AIS positions for {days[0]}..{days[-1]}; run `ingest noaa-ais`")
    w = LOITER_WINDOW_HOURS
    con = duckdb.connect()
    df = con.sql(
        f"""
        WITH h AS (
            SELECT mmsi,
                   date_trunc('hour', ts)            AS hour,
                   count(*)                          AS n_points,
                   median(lon)                       AS lon,
                   median(lat)                       AS lat,
                   median(sog)                       AS sog,
                   coalesce(mode(nav_status), -1)    AS nav_status,
                   max(vessel_type)                  AS vessel_type,
                   coalesce(max(length_m), 0)        AS length_m,
                   max(draft_m)                      AS draft_m,
                   any_value(vessel_name)            AS vessel_name,
                   max(imo)                          AS imo
            FROM read_parquet({files!r})
            GROUP BY 1, 2
        )
        SELECT *,
               max(lat) OVER w - min(lat) OVER w                              AS dlat,
               max(lon) OVER w - min(lon) OVER w                              AS dlon,
               date_diff('hour', min(hour) OVER w, max(hour) OVER w)          AS span_h
        FROM h
        WINDOW w AS (PARTITION BY mmsi ORDER BY hour
                     RANGE BETWEEN INTERVAL {w} HOUR PRECEDING AND INTERVAL {w} HOUR FOLLOWING)
        ORDER BY mmsi, hour
        """
    ).df()
    con.close()
    for col in ("lon", "lat", "sog", "dlat", "dlon"):
        df[col] = df[col].astype("float64")
    for col in ("nav_status", "vessel_type", "length_m", "span_h", "n_points"):
        df[col] = df[col].astype("int64")
    df["extent_nm"] = np.hypot(df["dlat"] * 60.0, df["dlon"] * 60.0 * np.cos(np.radians(df["lat"])))
    return df.drop(columns=["dlat", "dlon"])


def in_scope(vh: pd.DataFrame) -> np.ndarray:
    """Hours to keep: every vessel's, except those whose known length is under MIN_LENGTH_M.

    A vessel's length is the largest it reported in `vh`, so an hour without
    static data does not let a small vessel through. A vessel that never
    reports a length (null or 0) is kept: its size is unknown, not small.
    """
    known = vh.groupby("mmsi")["length_m"].transform("max").fillna(0).to_numpy()
    return ~((known > 0) & (known < MIN_LENGTH_M))


def classify(vh: pd.DataFrame, ref: reference.Reference | None = None) -> pd.DataFrame:
    """Add `state`, the attributed `port`, and the geography behind the decision.

    The hours of vessels shorter than MIN_LENGTH_M are dropped first (`in_scope`),
    so no count, episode or model sees them.
    """
    ref = ref or reference.load()
    out = vh[in_scope(vh)].copy()
    lat, lon = out["lat"].to_numpy(), out["lon"].to_numpy()
    sog, nav = out["sog"].to_numpy(), out["nav_status"].to_numpy()
    span, extent = out["span_h"].to_numpy(), out["extent_nm"].to_numpy()

    dock_m = ref.dock_distance_m(lat, lon)
    anchorage = ref.anchorage_id(lat, lon)
    in_anchorage = anchorage >= 0
    near_port = ref.nearest_port_nm(lat, lon) <= reference.PORT_RADIUS_NM

    still = sog <= STILL_KN
    at_dock = still & (dock_m <= BERTH_DOCK_M) & ~(in_anchorage & (nav == NAV_ANCHORED))
    moored = still & (nav == NAV_MOORED) & ~in_anchorage
    berth = at_dock | moored
    loiter = (sog <= LOITER_KN) & (span >= 2) & (extent <= LOITER_NM_PER_HOUR * np.maximum(span, 1))
    waiting = ~berth & near_port & ((still & in_anchorage) | loiter)

    out["vessel_class"] = np.where(out["vessel_type"].between(80, 89), "tanker", "cargo")
    out["large"] = out["length_m"] >= LARGE_VESSEL_M
    out["dock_m"] = dock_m
    out["anchorage_id"] = anchorage
    out["near_port"] = near_port  # what the feed-gap test counts (port_day.hour_coverage)
    out["state"] = np.where(berth, "berth", np.where(waiting, "waiting", "moving"))

    out["port"] = None
    out["port_nm"] = np.nan
    stopped = (berth | waiting)
    names, dist = ref.attribute(lat[stopped], lon[stopped], out["vessel_class"].to_numpy()[stopped],
                                at_berth=berth[stopped])
    out.loc[stopped, "port"] = names
    out.loc[stopped, "port_nm"] = dist
    return out


def build_day(day: date) -> Path:
    """Classify one day. Neighbouring days are read, when present, so that the
    hours next to midnight see the same +/- window as every other hour."""
    window = [day - timedelta(days=1), day, day + timedelta(days=1)]
    vh = vessel_hours(window)
    vh = vh[vh["hour"].dt.date == day]
    if vh.empty:
        raise ValueError(f"{day}: no vessel-hours in {noaa_ais.positions_path(day)}; "
                         f"run `dockwise ingest noaa-ais {day}` again")
    out = classify(vh)
    path = states_path(day)
    path.parent.mkdir(parents=True, exist_ok=True)
    out.to_parquet(path, index=False)
    logger.info("%s: %s", day, out["state"].value_counts().to_dict())
    return path


def available_days() -> list[date]:
    """Days for which filtered AIS positions exist."""
    return sorted(
        date.fromisoformat(p.stem.removeprefix("date="))
        for p in noaa_ais.POSITIONS_DIR.glob("date=*.parquet")
    )


def built_days() -> list[date]:
    """Days that have classified vessel-hour states."""
    return sorted(
        date.fromisoformat(p.stem.removeprefix("date=")) for p in STATES_DIR.glob("date=*.parquet")
    )


def load(days: Sequence[date] | None = None, columns: Sequence[str] | None = None) -> pd.DataFrame:
    """Classified vessel-hours. A year is ~15M rows: pass `columns`, or load in chunks."""
    files = (
        [states_path(d) for d in days if states_path(d).exists()]
        if days is not None
        else sorted(STATES_DIR.glob("date=*.parquet"))
    )
    if not files:
        raise FileNotFoundError("no vessel-hour states; run `dockwise labels build`")
    cols = list(columns) if columns is not None else None
    return pd.concat([pd.read_parquet(f, columns=cols) for f in files], ignore_index=True)
