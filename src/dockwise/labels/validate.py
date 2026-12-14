"""Check the AIS-derived queue counts against the official BTS series.

BTS publishes "containerships awaiting berths" for LA-LB and Savannah, counted
by the local marine exchanges. It is the only independent measurement of the
quantity these labels claim to measure, so agreement with it is the acceptance
test for the label rules.

Two things make exact agreement impossible, so the report shows rank and
linear correlation as well as level:

* AIS cannot tell a container ship from other cargo ships. All cargo ships
  over-count; cargo ships of 200 m and over is the closer proxy.
* From 16 November 2021 LA-LB ships queued far offshore, out of reach of the
  shore receivers NOAA's data comes from, while BTS kept counting them. The
  two periods are reported separately.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from dockwise import config
from dockwise.ingest import bts
from dockwise.labels import port_day

REPORT_FILE = config.PROCESSED / "labels" / "validation_bts.md"
JOINED_FILE = config.PROCESSED / "labels" / "validation_bts.parquet"

LA_LB = "Los Angeles-Long Beach"
OFFSHORE_QUEUE_START = date(2021, 11, 16)
# The label rules were set and tuned on 2021-2023. Anything later was never looked at
# while choosing thresholds, so it is reported on its own as a held-out check.
HELD_OUT_FROM = date(2024, 1, 1)
MEASURES = ("waiting_cargo_mean", "waiting_large_cargo_mean")


def joined() -> pd.DataFrame:
    labels = port_day.load()
    official = bts.awaiting_berth()
    df = labels.merge(official, on=["date", "port"], how="inner").sort_values(["port", "date"])
    df["segment"] = df["port"]
    offshore = (df["port"] == LA_LB) & (df["date"] >= OFFSHORE_QUEUE_START)
    df.loc[(df["port"] == LA_LB) & ~offshore, "segment"] = f"{LA_LB}, queue near shore"
    df.loc[offshore, "segment"] = f"{LA_LB}, queue held offshore"
    held_out = df["date"] >= HELD_OUT_FROM
    df.loc[held_out, "segment"] = df.loc[held_out, "port"] + ", held-out period"
    return df


def _agreement(df: pd.DataFrame, measure: str) -> dict:
    x, y = df[measure].to_numpy(float), df["bts_awaiting_berth"].to_numpy(float)
    varies = len(df) >= 3 and x.std() > 0 and y.std() > 0
    return {
        "measure": measure,
        "days": len(df),
        "official_mean": round(float(y.mean()), 1),
        "ais_mean": round(float(x.mean()), 1),
        "pearson": round(float(np.corrcoef(x, y)[0, 1]), 3) if varies else None,
        "spearman": round(float(pd.Series(x).corr(pd.Series(y), method="spearman")), 3)
        if varies
        else None,
        "mean_abs_diff": round(float(np.abs(x - y).mean()), 1),
    }


def summary(df: pd.DataFrame | None = None) -> pd.DataFrame:
    df = joined() if df is None else df
    rows = [
        {"segment": segment, **_agreement(part, measure)}
        for segment, part in df.groupby("segment", sort=True)
        for measure in MEASURES
    ]
    return pd.DataFrame(rows)


def report() -> Path:
    df = joined()
    if df.empty:
        raise RuntimeError("no overlapping days between the labels and the BTS series")
    table = summary(df)
    lines = [
        "# AIS-derived queue counts against the official BTS series",
        "",
        f"{len(df)} port-days, {df['date'].min()} to {df['date'].max()}.",
        "`ais_mean` is the daily average number of ships classified as waiting.",
        "",
        "| " + " | ".join(table.columns) + " |",
        "|" + "---|" * len(table.columns),
    ]
    for row in table.itertuples(index=False):
        lines.append("| " + " | ".join("" if v is None else str(v) for v in row) + " |")
    REPORT_FILE.parent.mkdir(parents=True, exist_ok=True)
    REPORT_FILE.write_text("\n".join(lines) + "\n")
    df.to_parquet(JOINED_FILE, index=False)
    return REPORT_FILE
