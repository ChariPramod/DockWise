"""Port-day queue metrics: the table the models are trained on and scored against.

Two kinds of column, with different data needs:

* occupancy (how many ships are waiting, how many are at berth): computed from
  hourly states, valid for any single day.
* flow (how many ships got a berth today and how long they had waited):
  computed from episodes, so only available where days are consecutive.

`waiting_container_mean` counts only ships the register in `vessels.py` tags
as container ships. It is the count comparable with the official BTS series,
and is empty (NaN) until the register has been built.

A day with no waiting ships at a port has no vessel-hours there, so the table
is completed with explicit zeros for every port on every built day. Missing
must mean "not built", never "zero".

Daily means are taken over the hours the feed actually covers. The NOAA files
sometimes thin out part-way through a day: 2026-06-04 stops at 14:00 UTC,
with about ten ships an hour after that, against some 1,650 before. Counted
over 24 hours, such a day shows a false drop at every port. An hour counts
only if it carries at least THIN_HOUR_SHARE of the median hour's vessel-hours,
and `hours_observed` is the number of hours that count.
"""

from __future__ import annotations

import logging
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

from dockwise import config
from dockwise.ingest import noaa_ais
from dockwise.labels import episodes, states, vessels
from dockwise.ports import registry

logger = logging.getLogger(__name__)

PORT_DAY_FILE = config.PROCESSED / "labels" / "port_day.parquet"

THIN_HOUR_SHARE = 0.5  # an hour with less than this share of the median hour's vessel-hours is a feed gap
MIN_FEED_VESSELS = 100  # with fewer vessels in the median hour the feed cannot be judged: every hour counts

OCCUPANCY_COLUMNS = (
    "waiting_mean",
    "waiting_max",
    "waiting_cargo_mean",
    "waiting_large_cargo_mean",
    "waiting_container_mean",
    "waiting_tanker_mean",
    "at_berth_mean",
)


def hour_coverage(vh: pd.DataFrame) -> tuple[pd.Index, pd.Series, pd.Series]:
    """The hours to count, the hours to average over per day, and `hours_observed` per day.

    `vh` must hold every vessel-hour of the days (all states, all ports), so
    that each hour's row count measures the feed.
    """
    per_hour = vh.groupby("hour").size()
    days = pd.Series(per_hour.index.date, index=per_hour.index)
    if per_hour.median() < MIN_FEED_VESSELS:
        present = days.value_counts().astype(float)
        return per_hour.index, pd.Series(24.0, index=present.index), present
    good = per_hour.index[per_hour >= THIN_HOUR_SHARE * per_hour.median()]
    counted = days[good].value_counts().astype(float)
    return good, counted, counted


def occupancy(vh: pd.DataFrame, container: pd.Index | None = None) -> pd.DataFrame:
    """Mean and peak number of ships waiting and at berth, per port and UTC day.

    `container` is the MMSIs tagged as container ships; without it the container
    count is left empty rather than reported as zero.
    """
    good, hours, observed = hour_coverage(vh)
    vh = vh[vh["port"].notna() & vh["hour"].isin(good)].assign(date=lambda d: d["hour"].dt.date)
    waiting = vh[vh["state"] == "waiting"]
    cargo = waiting["vessel_class"] == "cargo"
    keys = ["date", "port"]

    def per_day(frame: pd.DataFrame, name: str) -> pd.Series:
        # a vessel-hour is one row, so rows / hours counted is the average number of ships present
        n = frame.groupby(keys).size()
        return (n / hours.reindex(n.index.get_level_values("date")).to_numpy()).rename(name)

    peak = waiting.groupby([*keys, "hour"]).size().groupby(keys).max().rename("waiting_max")
    out = pd.concat(
        [
            per_day(waiting, "waiting_mean"),
            peak,
            per_day(waiting[cargo], "waiting_cargo_mean"),
            per_day(waiting[cargo & waiting["large"]], "waiting_large_cargo_mean"),
            per_day(waiting[cargo & waiting["mmsi"].isin(container)] if container is not None
                    else waiting.iloc[:0], "waiting_container_mean"),
            per_day(waiting[~cargo], "waiting_tanker_mean"),
            per_day(vh[vh["state"] == "berth"], "at_berth_mean"),
        ],
        axis=1,
    )
    # every port on every built day, zeros included
    days = sorted(hours.index)
    full = pd.MultiIndex.from_product([days, registry.load()["name"]], names=keys)
    out = out.reindex(full).fillna(0.0).reset_index()
    if container is None:
        out["waiting_container_mean"] = np.nan
    busy = out["waiting_mean"] + out["at_berth_mean"]
    out["queue_share"] = np.where(busy > 0, out["waiting_mean"] / busy.where(busy > 0, 1), 0.0)
    coverage = observed.rename("hours_observed").rename_axis("date").reset_index()
    return out.merge(coverage, on="date", how="left")


def flow(ep: pd.DataFrame) -> pd.DataFrame:
    """Berth arrivals per port and day, how long those ships had waited, and waits that ended.

    `waits_ended` counts waiting spells whose last hour fell on that day, at the
    port the waiting hours were counted at (so it matches `waiting_mean`),
    whether the ship then berthed or left; `wait_days_ended` and
    `wait_days_sq_ended` sum their lengths in days and the squares of those
    lengths. Only spells whose whole length is known are counted: not those cut
    off by the start or the end of the data.
    """
    berths = ep[(ep["state"] == "berth") & ~ep["left_censored"] & ep["port"].notna()]
    berths = berths.assign(date=berths["start"].dt.date, waited=berths["wait_hours_before"] > 0)
    grouped = berths.groupby(["date", "port"])
    arrivals = grouped.agg(
        berth_arrivals=("mmsi", "size"),
        arrivals_that_waited=("waited", "sum"),
        wait_hours_mean=("wait_hours_before", "mean"),
        wait_hours_p90=("wait_hours_before", lambda s: s.quantile(0.9)),
        waits_left_censored=("wait_left_censored", "sum"),
    ).reset_index()
    waits = ep[(ep["state"] == "waiting") & ~ep["left_censored"] & ~ep["right_censored"] & ep["port"].notna()]
    days = waits["hours"] / 24.0
    waits = waits.assign(date=(waits["end"] - pd.Timedelta(hours=1)).dt.date, wait_days=days, wait_days_sq=days**2)
    ended = waits.groupby(["date", "port"]).agg(
        waits_ended=("wait_days", "size"),
        wait_days_ended=("wait_days", "sum"),
        wait_days_sq_ended=("wait_days_sq", "sum"),
    ).reset_index()
    return arrivals.merge(ended, on=["date", "port"], how="outer")


def build_range(first: date, last: date) -> Path:
    """Classify each day in the range that has AIS positions, then rebuild the port-day table."""
    day = first
    built = 0
    while day <= last:
        if noaa_ais.positions_path(day).exists():
            states.build_day(day)
            built += 1
        day += timedelta(days=1)
    if not built:
        raise FileNotFoundError(f"no AIS positions between {first} and {last}")
    return rebuild()


OCCUPANCY_INPUT = ("mmsi", "hour", "port", "state", "vessel_class", "large")
CHUNK_DAYS = 31


def occupancy_all(container: pd.Index | None = None) -> pd.DataFrame:
    """Occupancy for every classified day, a month at a time to bound memory."""
    days = states.built_days()
    if not days:
        raise FileNotFoundError("no vessel-hour states; run `dockwise labels build`")
    chunks = [days[i : i + CHUNK_DAYS] for i in range(0, len(days), CHUNK_DAYS)]
    return pd.concat(
        [occupancy(states.load(chunk, columns=OCCUPANCY_INPUT), container) for chunk in chunks],
        ignore_index=True,
    )


def rebuild() -> Path:
    """Ship register, then the port-day table, from every classified day on disk."""
    vessels.build()
    table = occupancy_all(vessels.container_ships())
    try:
        ep = episodes.build()
    except RuntimeError:
        logger.info("no consecutive days yet: flow columns skipped")
    else:
        table = table.merge(flow(ep), on=["date", "port"], how="left")
        runs = ep[["run_start", "run_end"]].drop_duplicates().itertuples(index=False)
        run_days = {d.date() for a, b in runs for d in pd.date_range(a, b)}
        counts = ["berth_arrivals", "arrivals_that_waited", "waits_ended", "wait_days_ended", "wait_days_sq_ended"]
        in_run = table["date"].isin(run_days)
        table.loc[in_run, counts] = table.loc[in_run, counts].fillna(0)
    PORT_DAY_FILE.parent.mkdir(parents=True, exist_ok=True)
    table.to_parquet(PORT_DAY_FILE, index=False)
    logger.info("port_day: %d rows, %d days", len(table), table["date"].nunique())
    return PORT_DAY_FILE


def load() -> pd.DataFrame:
    return pd.read_parquet(PORT_DAY_FILE)
