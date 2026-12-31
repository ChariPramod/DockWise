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
must mean "not built" or "not covered", never "zero":

* A port the archive does not cover (`covered` False: the shore receivers do
  not reach Alaska) has NaN in every column, not a run of zero queues.
* The flow columns are NaN on the days the edges of a run of built days cut
  into them (`flow_margins`).

Daily means are taken over the hours the feed actually covers. The NOAA files
sometimes thin out part-way through a day: 2026-06-04 stops at 14:00 UTC,
with about ten ships an hour after that, against some 1,650 before. Counted
over 24 hours, such a day shows a false drop at every port. An hour counts
only if it carries at least THIN_HOUR_SHARE of the median hour's vessel-hours
near the ports, and `hours_observed` is the number of hours that count.

A ship still waiting MAX_WAIT_DAYS after its wait began is idle, not queueing
(`episodes.py`): from then on its hours are not counted as waiting. The rule
looks only at the time already spent waiting, so it can be applied on the day.
Waits are timed only within runs of consecutive days: one already under way
when a run begins is timed from the run's first hour, and on a day outside
every run no ship is known to be idle.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.neighbors import BallTree

from dockwise import config
from dockwise.ingest import noaa_ais
from dockwise.labels import episodes, reference, states, vessels
from dockwise.ports import registry

logger = logging.getLogger(__name__)

PORT_DAY_FILE = config.PROCESSED / "labels" / "port_day.parquet"

# An hour with less than this share of the median hour's vessel-hours near the ports is a feed gap
THIN_HOUR_SHARE = 0.5
MIN_FEED_VESSELS = 100  # with fewer near the ports in the median hour the feed cannot be judged: every hour counts
# A port is covered when the archive shows at least this many vessel-hours a day (any state,
# within PORT_RADIUS_NM, averaged over the build): under it, less than half a ship is in range
# at any time. The shore receivers do not reach Alaska (no vessel-hour in 1,065 days at any of
# its five ports) or Nova Scotia (Sydney, 0.2 a day), and barely Hilo (2.5); the least-seen
# other port, Searsport, has 17.
MIN_COVERAGE_HOURS = 10.0

OCCUPANCY_COLUMNS = (
    "waiting_mean",
    "waiting_max",
    "waiting_cargo_mean",
    "waiting_large_cargo_mean",
    "waiting_container_mean",
    "waiting_tanker_mean",
    "at_berth_mean",
)
# Flow columns, by the edge of a run that can cut them (`flow_margins`)
ARRIVAL_COLUMNS = ("berth_arrivals", "waits_left_censored")
ARRIVAL_WAIT_COLUMNS = ("arrivals_that_waited", "wait_hours_mean", "wait_hours_p90")
ENDED_COLUMNS = ("waits_ended", "wait_days_ended", "wait_days_sq_ended")
FLOW_COUNTS = ("berth_arrivals", "arrivals_that_waited", "waits_ended", "wait_days_ended",
               "wait_days_sq_ended")  # zero, not missing, on a day of a run that saw none


def hour_coverage(vh: pd.DataFrame) -> tuple[pd.Index, pd.Series, pd.Series]:
    """The hours to count, the hours to average over per day, and `hours_observed` per day.

    `vh` must hold every vessel-hour of the days (all states, all ports) with its
    `near_port` flag (within PORT_RADIUS_NM of a US port, `states.classify`). The
    feed is judged by each hour's vessel-hours near the ports: ships far out at
    sea can keep an hour's total up while the coverage of the ports collapses.
    """
    hours = pd.Index(vh["hour"].unique()).sort_values()
    per_hour = vh.loc[vh["near_port"].astype(bool), "hour"].value_counts().reindex(hours, fill_value=0)
    days = pd.Series(per_hour.index.date, index=per_hour.index)
    if per_hour.median() < MIN_FEED_VESSELS:
        present = days.value_counts().astype(float)
        return per_hour.index, pd.Series(24.0, index=present.index), present
    good = per_hour.index[per_hour >= THIN_HOUR_SHARE * per_hour.median()]
    counted = days[good].value_counts().astype(float)
    return good, counted, counted


def idle_spells(ep: pd.DataFrame) -> pd.DataFrame:
    """The idle stretch of each long wait, from MAX_WAIT_DAYS after it began to its end:
    `mmsi, start, end`."""
    long = ep[ep["idle"]]
    start = long["start"] + pd.Timedelta(hours=episodes.MAX_WAIT_HOURS)
    return pd.DataFrame({"mmsi": long["mmsi"].to_numpy(), "start": start.to_numpy(), "end": long["end"].to_numpy()})


def in_spells(vh: pd.DataFrame, spells: pd.DataFrame) -> np.ndarray:
    """Whether each vessel-hour falls in one of its vessel's spells (`mmsi, start, end`, end excluded)."""
    rows = pd.DataFrame({"row": np.arange(len(vh)), "mmsi": vh["mmsi"].to_numpy(),
                         "hour": vh["hour"].to_numpy()})
    pairs = rows.merge(spells, on="mmsi", how="inner")
    hit = pairs.loc[(pairs["hour"] >= pairs["start"]) & (pairs["hour"] < pairs["end"]), "row"].to_numpy()
    out = np.zeros(len(vh), dtype=bool)
    out[hit] = True
    return out


def occupancy(vh: pd.DataFrame, container: pd.Index | None = None,
              idle: pd.DataFrame | None = None) -> pd.DataFrame:
    """Mean and peak number of ships waiting and at berth, per port and UTC day.

    `container` is the MMSIs tagged as container ships; without it the container
    count is left empty rather than reported as zero. `idle` holds the idle
    stretches of long waits (`idle_spells`): their hours are not counted as waiting.
    """
    good, hours, observed = hour_coverage(vh)
    vh = vh[vh["port"].notna() & vh["hour"].isin(good)].assign(date=lambda d: d["hour"].dt.date)
    waiting = vh[vh["state"] == "waiting"]
    if idle is not None and len(idle):
        waiting = waiting[~in_spells(waiting, idle)]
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
    """Berth arrivals per port and day, how long those ships had waited, and waits that left the queue.

    `berth_arrivals` counts the berths that began that day, and
    `arrivals_that_waited` those a wait led to. `wait_hours_mean` and
    `wait_hours_p90` describe the waits of the day's arrivals (zero for one that
    did not wait) whose length is known: a wait cut off by the start of the data
    is left out of them and counted in `waits_left_censored`. An idle wait
    (`episodes.MAX_WAIT_DAYS`) is no queue: the berth after it is an arrival, but
    not one that waited, and its length is in none of these.

    `waits_ended` counts the waits that left the queue that day, at the port the
    waiting hours were counted at: the ship berthed, left, or had waited
    MAX_WAIT_DAYS and is idle from then on. `wait_days_ended` and
    `wait_days_sq_ended` sum the lengths in days, at most MAX_WAIT_DAYS, and
    their squares. An idle ship counts as leaving on its 30th day because that
    is when `occupancy` stops counting it: the queue's inflow, outflow and
    length then agree. Only waits whose time in the queue is known are counted,
    not those cut off by the start of the data or, before their 30th day, by
    its end.

    The days on which those cuts leave a column short are blanked afterwards
    (`complete_flow`).
    """
    berths = ep[(ep["state"] == "berth") & ~ep["left_censored"] & ep["port"].notna()]
    idle_before = berths["wait_hours_before"] > episodes.MAX_WAIT_HOURS
    censored = berths["wait_left_censored"].astype(bool) & ~idle_before
    berths = berths.assign(
        date=berths["start"].dt.date,
        waited=(berths["wait_hours_before"] > 0) & ~idle_before,
        known_wait=berths["wait_hours_before"].where(~idle_before & ~censored),
        censored=censored,
    )
    grouped = berths.groupby(["date", "port"])
    arrivals = grouped.agg(
        berth_arrivals=("mmsi", "size"),
        arrivals_that_waited=("waited", "sum"),
        wait_hours_mean=("known_wait", "mean"),
        wait_hours_p90=("known_wait", lambda s: s.quantile(0.9)),
        waits_left_censored=("censored", "sum"),
    ).reset_index()
    waits = ep[(ep["state"] == "waiting") & ~ep["left_censored"] & (~ep["right_censored"] | ep["idle"])
               & ep["port"].notna()]
    queued = waits["hours"].clip(upper=episodes.MAX_WAIT_HOURS)
    last_hour = waits["start"] + pd.to_timedelta(queued - 1, unit="h")
    days = queued / 24.0
    waits = waits.assign(date=last_hour.dt.date, wait_days=days, wait_days_sq=days**2)
    ended = waits.groupby(["date", "port"]).agg(
        waits_ended=("wait_days", "size"),
        wait_days_ended=("wait_days", "sum"),
        wait_days_sq_ended=("wait_days_sq", "sum"),
    ).reset_index()
    return arrivals.merge(ended, on=["date", "port"], how="outer")


def flow_margins(first: date, last: date) -> dict[tuple[str, ...], list[date]]:
    """The days of a run of built days on which each group of flow columns is incomplete.

    A spell that starts within MAX_GAP_HOURS of the start of the run is
    left-censored, one that ends within it of the end right-censored, and
    `flow` leaves them out:

    * arrivals: berths of the first day.
    * whether arrivals waited, and for how long: a wait cut by the start can
      have been idle, or up to MAX_WAIT_DAYS long and end in a berth up to
      LINK_HOURS later, so the first 32 days.
    * waits ended: left-censored waits ending in the first 31 days, and
      right-censored ones ending on the last day.

    Past those margins nothing `flow` counts can have been cut: a wait is in the
    queue for at most MAX_WAIT_DAYS, so the bound holds.
    """
    run_start = pd.Timestamp(first)
    run_end = pd.Timestamp(last) + pd.Timedelta(hours=23)
    edge = pd.Timedelta(hours=episodes.MAX_GAP_HOURS)
    longest = pd.Timedelta(hours=episodes.MAX_WAIT_HOURS)
    link = pd.Timedelta(hours=episodes.LINK_HOURS)
    hour = pd.Timedelta(hours=1)

    def days(a: pd.Timestamp, b: pd.Timestamp) -> list[date]:
        a, b = max(a, run_start), min(b, run_end)
        return [d.date() for d in pd.date_range(a.normalize(), b.normalize())] if a <= b else []

    return {
        ARRIVAL_COLUMNS: days(run_start, run_start + edge),
        ARRIVAL_WAIT_COLUMNS: days(run_start, run_start + edge + longest + link),
        ENDED_COLUMNS: sorted(set(days(run_start, run_start + edge + longest - hour))
                              | set(days(run_end - edge - hour, run_end))),
    }


def complete_flow(table: pd.DataFrame, runs: Iterable[tuple[date, date]]) -> pd.DataFrame:
    """Zero flow counts on the days of each run that saw none, NaN on its margins (`flow_margins`)."""
    table = table.copy()
    for first, last in runs:
        first, last = pd.Timestamp(first).date(), pd.Timestamp(last).date()
        in_run = table["date"].between(first, last)
        table.loc[in_run, list(FLOW_COUNTS)] = table.loc[in_run, list(FLOW_COUNTS)].fillna(0)
        for columns, days in flow_margins(first, last).items():
            table.loc[table["date"].isin(days), list(columns)] = np.nan
    return table


def port_vessel_hours(vh: pd.DataFrame, ports: pd.DataFrame) -> pd.Series:
    """Vessel-hours of any state within PORT_RADIUS_NM of each port (`ports`: name, lat, lon)."""
    near = vh[vh["near_port"].astype(bool)]
    if near.empty:
        return pd.Series(0, index=ports["name"].to_numpy(), dtype="int64")
    tree = BallTree(np.radians(near[["lat", "lon"]].to_numpy(float)), metric="haversine")
    radius = reference.PORT_RADIUS_NM * reference.METERS_PER_NM / reference.EARTH_RADIUS_M
    counts = tree.query_radius(np.radians(ports[["lat", "lon"]].to_numpy(float)), r=radius, count_only=True)
    return pd.Series(counts, index=ports["name"].to_numpy(), dtype="int64")


def with_coverage(table: pd.DataFrame, per_day: pd.Series) -> pd.DataFrame:
    """Add `covered` (at least MIN_COVERAGE_HOURS vessel-hours a day near the port, `per_day`)
    and blank every column of the ports that are not."""
    covered = per_day.reindex(table["port"].unique()).fillna(0.0) >= MIN_COVERAGE_HOURS
    table = table.assign(covered=table["port"].map(covered).astype(bool).to_numpy())
    metrics = [c for c in table.columns if c not in ("date", "port", "covered")]
    table.loc[~table["covered"], metrics] = np.nan
    return table


def build_range(first: date, last: date) -> Path:
    """Classify each day in the range that has AIS positions, then rebuild the port-day table."""
    day = first
    built = 0
    missing = []
    while day <= last:
        if noaa_ais.positions_path(day).exists():
            states.build_day(day)
            built += 1
        else:
            missing.append(day)
        day += timedelta(days=1)
    if missing:
        first_missing = missing[:5]
        logger.warning("missing AIS positions for %d day(s) (first %d: %s); fetch the first with "
                       "`dockwise ingest noaa-ais %s`",
                       len(missing), len(first_missing), ", ".join(map(str, first_missing)), missing[0])
    if not built:
        raise FileNotFoundError(f"no AIS positions between {first} and {last}")
    return rebuild()


OCCUPANCY_INPUT = ("mmsi", "hour", "port", "state", "vessel_class", "large", "near_port", "lat", "lon")
CHUNK_DAYS = 31


def occupancy_all(container: pd.Index | None = None, idle: pd.DataFrame | None = None
                  ) -> tuple[pd.DataFrame, pd.Series]:
    """Occupancy for every classified day, a month at a time to bound memory, and the
    vessel-hours a day near each port over all those days (`port_vessel_hours`)."""
    days = states.built_days()
    if not days:
        raise FileNotFoundError("no vessel-hour states; run `dockwise labels build`")
    ports = registry.load()
    tables, near = [], pd.Series(0.0, index=ports["name"].to_numpy())
    for i in range(0, len(days), CHUNK_DAYS):
        vh = states.load(days[i : i + CHUNK_DAYS], columns=OCCUPANCY_INPUT)
        tables.append(occupancy(vh, container, idle))
        near = near + port_vessel_hours(vh, ports)
    return pd.concat(tables, ignore_index=True), near / len(days)


def rebuild() -> Path:
    """Ship register, episodes, then the port-day table, from every classified day on disk."""
    vessels.build()
    try:
        ep = episodes.build()
    except RuntimeError:
        ep = None
        logger.info("no consecutive days yet: flow columns skipped")
    table, near = occupancy_all(vessels.container_ships(), idle_spells(ep) if ep is not None else None)
    if ep is not None:
        table = table.merge(flow(ep), on=["date", "port"], how="left")
        runs = ep[["run_start", "run_end"]].drop_duplicates().itertuples(index=False)
        table = complete_flow(table, runs)
    table = with_coverage(table, near)
    PORT_DAY_FILE.parent.mkdir(parents=True, exist_ok=True)
    table.to_parquet(PORT_DAY_FILE, index=False)
    logger.info("port_day: %d rows, %d days, %d ports not covered", len(table), table["date"].nunique(),
                table.loc[~table["covered"], "port"].nunique())
    return PORT_DAY_FILE


def load() -> pd.DataFrame:
    return pd.read_parquet(PORT_DAY_FILE)
