"""Check the AIS-derived queue counts against the official BTS series.

BTS publishes two counts of container ships from 2021-07-27, weekly or more
often:

* awaiting a berth, for LA-LB (from the Marine Exchange of Southern
  California, drift and holding areas included), Savannah, all other ports and
  all U.S. container ports;
* anchored, for the East, Gulf and West coasts (MARAD, from live AIS on
  Tuesday afternoons: inbound ships inside port limits with status
  "anchored").

They are the only independent measurements of what the labels claim to
measure, so agreement with them is the acceptance test for the label rules.
Each series is compared with the matching AIS count: one port, or the sum over
the US ports of the registry in a coast or in the whole country (`members`).

Three AIS counts are compared, from loosest to strictest: all cargo ships,
cargo ships of 200 m and over, and ships the register in `vessels.py` tags as
container ships. Only the last counts the same kind of ship as BTS.

Known reasons the counts differ, beyond label errors:

* From 16 November 2021 LA-LB ships queued far offshore, out of reach of the
  shore receivers NOAA's data comes from, while BTS kept counting them. Those
  days are reported on their own.
* BTS counts at one moment; the AIS counts are daily means.
* The coast and national sums cover only the ports in the registry, and the
  "anchored" series leaves out ships drifting rather than at anchor, which the
  AIS rules count as waiting.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from dockwise import config
from dockwise.ingest import bts
from dockwise.labels import port_day
from dockwise.ports import registry

REPORT_FILE = config.PROCESSED / "labels" / "validation_bts.md"
JOINED_FILE = config.PROCESSED / "labels" / "validation_bts.parquet"

LA_LB = "Los Angeles-Long Beach"
OFFSHORE_QUEUE_START = date(2021, 11, 16)
# The label rules were tuned against the official counts of 2021-2023. The official counts
# from this date on set no rule, so they are reported on their own as a held-out check. The
# rules were revised once after that check had been read (EXP-01), for reasons that did not
# come from it.
HELD_OUT_FROM = date(2024, 1, 1)
MEASURES = ("waiting_cargo_mean", "waiting_large_cargo_mean", "waiting_container_mean")
WITHIN_SHIPS = 2

PORT_SERIES = {"LA-LB awaiting berth": LA_LB, "Savannah awaiting berth": "Savannah"}
COAST_SERIES = {
    "East Coast anchored": "East Coast",
    "Gulf Coast anchored": "Gulf Coast",
    "West Coast anchored": "West Coast",
}


def members(ports: pd.DataFrame) -> dict[str, list[str]]:
    """The ports whose AIS counts are summed for each BTS series.

    A port series is that port. A coast series is every US port of the registry
    (`in_us_waters`) in that region (`registry.region_of`); "All U.S. ports" is
    every US port of the registry, and "Other ports" the same less LA-LB and
    Savannah. That is all of them, not only the ports the app monitors; a port
    the archive does not cover (`covered` False in the port-day table) is NaN
    and adds nothing.
    """
    us = ports[ports["in_us_waters"].astype(bool)]
    out = {series: [port] for series, port in PORT_SERIES.items()}
    out["All U.S. ports awaiting berth"] = us["name"].tolist()
    out["Other ports awaiting berth"] = [p for p in us["name"] if p not in PORT_SERIES.values()]
    for series, region in COAST_SERIES.items():
        out[series] = us.loc[us["region"] == region, "name"].tolist()
    return out


def segment(series: str, day: date) -> str:
    if day >= HELD_OUT_FROM:
        return f"{series}, held-out period"
    if series == "LA-LB awaiting berth":
        offshore = day >= OFFSHORE_QUEUE_START
        return f"{series}, queue held offshore" if offshore else f"{series}, queue near shore"
    return series


def series_joined(labels: pd.DataFrame | None = None, official: pd.DataFrame | None = None,
                  ports: pd.DataFrame | None = None) -> pd.DataFrame:
    """Every official count next to the matching AIS counts, one row per (series, date)."""
    labels = port_day.load() if labels is None else labels
    official = bts.container_series() if official is None else official
    ports = registry.load() if ports is None else ports
    measures = [m for m in MEASURES if m in labels.columns]
    parts = []
    for series, names in members(ports).items():
        mine = labels[labels["port"].isin(names)]
        ais = mine.groupby("date")[measures].sum(min_count=1).reset_index()
        parts.append(official[official["series"] == series].merge(ais, on="date", how="inner"))
    df = pd.concat(parts, ignore_index=True)
    df["period"] = np.where([d >= HELD_OUT_FROM for d in df["date"]], "held-out", "tuning")
    df["segment"] = [segment(s, d) for s, d in zip(df["series"], df["date"], strict=True)]
    return df.sort_values(["series", "date"]).reset_index(drop=True)


def joined(df: pd.DataFrame | None = None) -> pd.DataFrame:
    """LA-LB and Savannah, one row per port-day: the series drawn on the methods page."""
    df = series_joined() if df is None else df
    df = df[df["series"].isin(PORT_SERIES)].copy()
    df["port"] = df["series"].map(PORT_SERIES)
    df["segment"] = [s.replace(series, port, 1)
                     for s, series, port in zip(df["segment"], df["series"], df["port"], strict=True)]
    return df.rename(columns={"official": "bts_awaiting_berth"}).drop(columns=["series"])


def _agreement(df: pd.DataFrame, measure: str) -> dict | None:
    x, y = df[measure].to_numpy(float), df["official"].to_numpy(float)
    keep = ~np.isnan(x)
    x, y = x[keep], y[keep]
    if len(x) == 0:
        return None
    diff = x - y
    varies = len(x) >= 3 and x.std() > 0 and y.std() > 0
    return {
        "measure": measure,
        "days": len(x),
        "official_mean": round(float(y.mean()), 1),
        "ais_mean": round(float(x.mean()), 1),
        "bias": round(float(diff.mean()), 1) + 0.0,  # + 0.0 turns -0.0 into 0.0
        "mean_abs_diff": round(float(np.abs(diff).mean()), 1),
        "within_2": round(float((np.abs(diff) <= WITHIN_SHIPS).mean()), 2),
        "pearson": round(float(np.corrcoef(x, y)[0, 1]), 3) if varies else None,
        "spearman": round(float(pd.Series(x).corr(pd.Series(y), method="spearman")), 3)
        if varies
        else None,
    }


def summary(df: pd.DataFrame | None = None) -> pd.DataFrame:
    """Agreement per series, period and AIS count."""
    df = series_joined() if df is None else df
    measures = [m for m in MEASURES if m in df.columns]
    rows = []
    for (series, seg), part in df.groupby(["series", "segment"], sort=True):
        for measure in measures:
            stats = _agreement(part, measure)
            if stats is not None:
                rows.append({"series": series, "segment": seg, **stats})
    return pd.DataFrame(rows)


def report() -> Path:
    df = series_joined()
    if df.empty:
        raise RuntimeError("no overlapping days between the labels and the BTS series")
    table = summary(df)
    lines = [
        "# AIS-derived queue counts against the official BTS series",
        "",
        f"{df['date'].nunique()} dates, {df['date'].min()} to {df['date'].max()}, "
        f"{df['series'].nunique()} series.",
        "`ais_mean` is the daily average number of ships classified as waiting, summed over the",
        "ports a series covers. `bias` is AIS minus official; `within_2` is the share of dates where",
        f"the two are within {WITHIN_SHIPS} ships. No rule was set on the official counts from {HELD_OUT_FROM} on.",
        "",
        "| " + " | ".join(table.columns) + " |",
        "|" + "---|" * len(table.columns),
    ]
    for row in table.itertuples(index=False):
        lines.append("| " + " | ".join("" if v is None or v != v else str(v) for v in row) + " |")
    REPORT_FILE.parent.mkdir(parents=True, exist_ok=True)
    REPORT_FILE.write_text("\n".join(lines) + "\n")
    df.to_parquet(JOINED_FILE, index=False)
    return REPORT_FILE
