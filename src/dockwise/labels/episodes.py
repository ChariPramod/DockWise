"""Episodes: continuous spells of waiting or at berth, and the link between them.

A wait that ends in a berth gives the two numbers that define congestion for
a ship: *which port it was waiting for* (the one it then berthed at, not the
nearest one) and *how long it waited*.

Episodes need consecutive days. Spells that touch the edge of the available
data are flagged as censored: their true length is unknown, and treating them
as complete would bias wait times downward exactly when queues are longest.
"""

from __future__ import annotations

from datetime import timedelta

import numpy as np
import pandas as pd

from dockwise import config
from dockwise.labels import states

EPISODES_FILE = config.PROCESSED / "labels" / "episodes.parquet"

MAX_GAP_HOURS = 12  # a spell survives a gap this long (repositioning, lost reception)
LINK_HOURS = 24  # a berth must start within this long after the wait ends
MAX_JUMP_NM = {"berth": 5.0, "waiting": 20.0}  # moving further than this starts a new spell


def contiguous_runs(days: list) -> list[list]:
    """Split a sorted list of dates into runs of consecutive days."""
    runs: list[list] = []
    for day in days:
        if runs and day - runs[-1][-1] == timedelta(days=1):
            runs[-1].append(day)
        else:
            runs.append([day])
    return runs


def build_episodes(vh: pd.DataFrame) -> pd.DataFrame:
    """Collapse classified vessel-hours (one contiguous run of days) into episodes."""
    data_start, data_end = vh["hour"].min(), vh["hour"].max()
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
            port=("port", lambda s: s.mode().iat[0] if s.notna().any() else None),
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
    # the port a wait is charged to: where the ship then berthed if we saw it, else the estimate
    ep["port_final"] = ep["next_berth_port"].fillna(ep["port"])
    return ep


def build() -> pd.DataFrame:
    """Episodes for every contiguous run of at least two days of classified states."""
    days = sorted(
        pd.Timestamp(p.stem.removeprefix("date=")).date()
        for p in states.STATES_DIR.glob("date=*.parquet")
    )
    frames = []
    for run in contiguous_runs(days):
        if len(run) < 2:
            continue
        frames.append(build_episodes(states.load(run)).assign(run_start=run[0], run_end=run[-1]))
    if not frames:
        raise RuntimeError("episodes need at least two consecutive days of states")
    ep = pd.concat(frames, ignore_index=True)
    EPISODES_FILE.parent.mkdir(parents=True, exist_ok=True)
    ep.to_parquet(EPISODES_FILE, index=False)
    return ep
