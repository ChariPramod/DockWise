"""Episodes: continuous spells of waiting or at berth, and the link between them.

A wait that ends in a berth gives the two numbers that define congestion for
a ship: *which port it was waiting for* (the one it then berthed at, not the
nearest one) and *how long it waited*.

Episodes need consecutive days. Spells that touch the edge of the available
data are flagged as censored: their true length is unknown, and treating them
as complete would bias wait times downward exactly when queues are longest.

A wait longer than MAX_WAIT_DAYS is flagged `idle`: the ship is laid up or
awaiting orders, not queueing for a berth. Among ships of 100 m and over,
waits of more than 30 days held 4.1% of the waiting ship-hours (1.7% past
their 30th day), although only 0.11% of the waits that end at a berth last
that long (the longest "wait", a tanker at Houston, lasted 813 days).
"""

from __future__ import annotations

from datetime import timedelta

import duckdb
import numpy as np
import pandas as pd

from dockwise import config
from dockwise.ingest import noaa_ais
from dockwise.labels import states

EPISODES_FILE = config.PROCESSED / "labels" / "episodes.parquet"

MAX_GAP_HOURS = 12  # a spell survives a gap this long (repositioning, lost reception)
LINK_HOURS = 24  # a berth must start within this long after the wait ends
MAX_JUMP_NM = {"berth": 5.0, "waiting": 20.0}  # moving further than this starts a new spell
# Past this a waiting ship is idle, not queueing: the 99.9th percentile of waits that end
# at a berth is about 31 days.
MAX_WAIT_DAYS = 30
MAX_WAIT_HOURS = MAX_WAIT_DAYS * 24
# Episodes are per vessel, so splitting vessels into groups gives exactly the same result
# with a fraction of the memory: three years of stopped vessel-hours is ~25M rows.
MMSI_PARTITIONS = 8
PARTITION_FROM_DAYS = 31
EPISODE_INPUT = ("mmsi", "hour", "state", "lat", "lon", "port", "anchorage_id", "vessel_class",
                 "large", "length_m", "vessel_name")


def contiguous_runs(days: list) -> list[list]:
    """Split a sorted list of dates into runs of consecutive days."""
    runs: list[list] = []
    for day in days:
        if runs and day - runs[-1][-1] == timedelta(days=1):
            runs[-1].append(day)
        else:
            runs.append([day])
    return runs


def usual_port(ports: pd.Series) -> str | None:
    """The port most of a spell's hours are charged to, counting hours charged to none.

    A spell mostly in foreign waters is charged to no port, even if a few of its
    hours fall on the US side. A tie goes to a port, the first in name order.
    """
    counts = ports.fillna("").value_counts()
    top = counts.index[counts == counts.max()]
    named = sorted(p for p in top if p != "")
    return named[0] if named else None


def build_episodes(vh: pd.DataFrame, data_start: pd.Timestamp | None = None,
                   data_end: pd.Timestamp | None = None) -> pd.DataFrame:
    """Collapse classified vessel-hours (one contiguous run of days) into episodes.

    `data_start` and `data_end` are the first and last hour of the run; they default to
    the hours present in `vh`, which is only right when `vh` holds every vessel.
    A spell's `port` is `usual_port` of its hours; `idle` marks waits longer than
    MAX_WAIT_DAYS.
    """
    data_start = vh["hour"].min() if data_start is None else data_start
    data_end = vh["hour"].max() if data_end is None else data_end
    stopped = vh[vh["state"] != "moving"].sort_values(["mmsi", "hour"])
    by_vessel = stopped.groupby("mmsi")
    gap = by_vessel["hour"].diff()
    jump_nm = np.hypot(
        by_vessel["lat"].diff() * 60.0,
        by_vessel["lon"].diff() * 60.0 * np.cos(np.radians(stopped["lat"])),
    )
    new = (
        gap.isna()
        | (gap > pd.Timedelta(hours=MAX_GAP_HOURS))
        | (stopped["state"] != by_vessel["state"].shift())
        | (jump_nm > stopped["state"].map(MAX_JUMP_NM))
    )
    stopped = stopped.assign(episode=new.cumsum())
    ep = (
        stopped.groupby("episode")
        .agg(
            mmsi=("mmsi", "first"),
            state=("state", "first"),
            start=("hour", "min"),
            end=("hour", "max"),
            observed_hours=("hour", "size"),
            lat=("lat", "median"),
            lon=("lon", "median"),
            port=("port", usual_port),
            anchorage_id=("anchorage_id", "max"),
            vessel_class=("vessel_class", "first"),
            large=("large", "max"),
            length_m=("length_m", "max"),
            vessel_name=("vessel_name", "first"),
        )
        .reset_index(drop=True)
    )
    ep["end"] = ep["end"] + pd.Timedelta(hours=1)  # the last observed hour is included
    ep["hours"] = (ep["end"] - ep["start"]).dt.total_seconds() / 3600.0
    edge = pd.Timedelta(hours=MAX_GAP_HOURS)
    ep["left_censored"] = ep["start"] <= data_start + edge
    ep["right_censored"] = ep["end"] >= data_end - edge
    ep["idle"] = (ep["state"] == "waiting") & (ep["hours"] > MAX_WAIT_HOURS)
    return _link(ep)


def _link(ep: pd.DataFrame) -> pd.DataFrame:
    """Attach to each wait the berth that follows it, and to each berth the wait before it."""
    ep = ep.sort_values(["mmsi", "start"]).reset_index(drop=True)
    nxt = ep.groupby("mmsi").shift(-1)
    prev = ep.groupby("mmsi").shift(1)

    followed = (
        (ep["state"] == "waiting")
        & (nxt["state"] == "berth")
        & (nxt["start"] - ep["end"] <= pd.Timedelta(hours=LINK_HOURS))
    )
    ep["next_berth_port"] = nxt["port"].where(followed)
    ep["next_berth_start"] = nxt["start"].where(followed)

    preceded = (
        (ep["state"] == "berth")
        & (prev["state"] == "waiting")
        & (ep["start"] - prev["end"] <= pd.Timedelta(hours=LINK_HOURS))
    )
    ep["wait_hours_before"] = np.where(
        ep["state"] == "berth", np.where(preceded, prev["hours"], 0.0), np.nan
    )
    ep["wait_left_censored"] = (preceded & prev["left_censored"].fillna(False)).astype(bool)
    # the port a wait is charged to: where the ship then berthed if we saw it, else the estimate.
    # A berth at no US port (abroad, or beyond every port) leaves the wait at none.
    ep["port_final"] = ep["port"].where(~followed, ep["next_berth_port"])
    return ep


def _stopped_hours(run: list, part: int, parts: int) -> pd.DataFrame:
    """Waiting and berth vessel-hours of one group of vessels, read straight from Parquet."""
    files = [str(states.states_path(d)) for d in run]
    con = duckdb.connect(config=noaa_ais.DUCKDB_CONFIG)
    try:
        return con.sql(
            f"SELECT {', '.join(EPISODE_INPUT)} FROM read_parquet({files!r}) "
            f"WHERE state <> 'moving' AND mmsi % {parts} = {part}"
        ).df()
    finally:
        con.close()


def build() -> pd.DataFrame:
    """Episodes for every contiguous run of at least two days of classified states."""
    frames = []
    for run in contiguous_runs(states.built_days()):
        if len(run) < 2:
            continue
        start = pd.Timestamp(run[0])
        end = pd.Timestamp(run[-1]) + pd.Timedelta(hours=23)
        parts = MMSI_PARTITIONS if len(run) >= PARTITION_FROM_DAYS else 1
        for part in range(parts):
            vh = _stopped_hours(run, part, parts)
            if vh.empty:
                continue
            vh["hour"] = pd.to_datetime(vh["hour"])
            frames.append(build_episodes(vh, start, end).assign(run_start=run[0], run_end=run[-1]))
    if not frames:
        raise RuntimeError("episodes need at least two consecutive days of states")
    ep = pd.concat(frames, ignore_index=True)
    EPISODES_FILE.parent.mkdir(parents=True, exist_ok=True)
    ep.to_parquet(EPISODES_FILE, index=False)
    return ep
