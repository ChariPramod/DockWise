"""Which cargo ships are container ships, learned from where they berth.

AIS ship types 70-79 are all "cargo": a container ship, a car carrier and a
bulker look the same. The official queue counts (BTS) are of container ships
only, so the AIS counts need the distinction to be compared like for like.

The USACE dock list says what each dock handles, but the text is a poor guide.
Some of it is stale (a Tacoma container terminal is listed for lumber, and
container berths in Los Angeles for crude oil or for mooring floating
equipment), and many container terminals have no purpose text at all. So the
docks are scored from the ships that use them:

1. Ships whose names carry a container-line brand (MSC, MAERSK, CMA CGM,
   COSCO, EVER, ONE, ...) are container ships. They are only a weak label:
   most container ships are chartered and carry other names.
2. A dock is a container dock when liner-named ships account for at least a
   dock share of the cargo-ship hours spent at it (shrunk toward zero for
   little-used docks).
3. A ship is a container ship when at least a ship share of its berth hours
   next to a dock are at container docks.

`check()` measures the rule without grading it on its own labels: docks are
scored with a fifth of the liner-named ships left out, and the rule is tested
on that fifth, and on ships whose names mark them as car carriers or bulkers.

The two shares are chosen by that check alone, at every build: of the settings
in THRESHOLD_GRID, the one that finds the most held-out liner-named ships while
tagging at most MAX_OTHER_TAGGED of the car carriers and bulkers. More data can
therefore move them (EXP-01: 0.2 on the development build, where 0.15 tagged
1.1% of car carriers and bulkers; 0.15 on the full build). The official BTS
counts never enter the choice.

The tag is a property of the ship over all the data on disk, so a ship that
has not yet berthed anywhere in it is not tagged. That undercounts at the
edges of the data and on isolated sample days.
"""

from __future__ import annotations

import json
import logging
import zlib
from collections.abc import Sequence
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.neighbors import BallTree

from dockwise import config
from dockwise.ingest import geofences
from dockwise.labels import reference, states

logger = logging.getLogger(__name__)

VESSELS_FILE = config.PROCESSED / "labels" / "vessels.parquet"
CHECK_FILE = config.PROCESSED / "labels" / "vessels_check.json"

DOCK_RADIUS_M = 1000.0  # a berth hour belongs to the nearest dock point within this
PRIOR_HOURS = 24.0  # added to a dock's hours, so a dock seen once cannot score 1.0
# The shares used when the check cannot rank the grid (no labelled ships), and the defaults of tag()
DOCK_LINER_SHARE = 0.2
SHIP_CONTAINER_SHARE = 0.5
THRESHOLD_GRID = ((0.15, 0.5), (0.2, 0.5), (0.3, 0.5), (0.4, 0.5), (0.2, 0.3), (0.2, 0.7))
MAX_OTHER_TAGGED = 0.01  # share of car carriers and bulkers a setting may tag
# Recalls that agree to this many decimals tie, and a tie goes to the stricter setting: 0.001
# is under two of the ~1,700 liner-named ships, too few to prefer a looser rule.
RECALL_DECIMALS = 3
RECORD_DECIMALS = 4  # shares in the written check: enough to show a rate just over MAX_OTHER_TAGGED
FOLDS = 5
CHUNK_DAYS = 31

# Weak labels, matched on upper-case names. Brand prefixes of the container lines and of
# owners whose fleets are container ships only.
LINER_NAME = (
    r"^(?:MSC|MAERSK|CMA CGM|APL|COSCO|CSCL|OOCL|EVER|ONE|HMM|YM|ZIM|SEASPAN|WAN HAI|"
    r"X-PRESS|MOL|NYK|HYUNDAI|KOTA|SAFMARINE|MERCOSUL|MATSON)\b"
)
# Car carriers and bulkers, used only to count false tags.
OTHER_NAME = r"\bLEADER$|\bHIGHWAY$|^HOEGH\b|^GLOVIS\b|\bACE$|^ARC\b|BULK|^GENCO\b|^SBI\b|^STAR\b"
BERTH_INPUT = ("mmsi", "lat", "lon", "state", "vessel_class", "vessel_name")


def _dock_tree() -> BallTree:
    docks = geofences.load_docks()
    return BallTree(np.radians(docks[["latitude", "longitude"]].to_numpy(float)), metric="haversine")


def berth_hours(days: Sequence[date] | None = None) -> tuple[pd.DataFrame, pd.Series]:
    """Cargo-ship berth hours per (ship, nearest dock), and each ship's usual name.

    `dock` is the row number of the nearest USACE dock point, or -1 when none is
    within DOCK_RADIUS_M. Read a month of states at a time to bound memory.
    """
    days = states.built_days() if days is None else list(days)
    if not days:
        raise FileNotFoundError("no vessel-hour states; run `dockwise labels build`")
    tree = _dock_tree()
    hours, names = [], []
    for i in range(0, len(days), CHUNK_DAYS):
        vh = states.load(days[i : i + CHUNK_DAYS], columns=BERTH_INPUT)
        b = vh[(vh["state"] == "berth") & (vh["vessel_class"] == "cargo")]
        if b.empty:
            continue
        dist, idx = tree.query(np.radians(b[["lat", "lon"]].to_numpy(float)), k=1)
        near = dist[:, 0] * reference.EARTH_RADIUS_M <= DOCK_RADIUS_M
        frame = pd.DataFrame({"mmsi": b["mmsi"].to_numpy(), "dock": np.where(near, idx[:, 0], -1)})
        hours.append(frame.groupby(["mmsi", "dock"]).size().rename("hours"))
        names.append(b.groupby(["mmsi", b["vessel_name"].fillna("")]).size())
    if not hours:
        raise FileNotFoundError("no cargo ships at berth in the built days")
    per_dock = pd.concat(hours).groupby(level=["mmsi", "dock"]).sum().reset_index()
    by_name = pd.concat(names).groupby(level=[0, 1]).sum()
    usual = by_name.sort_values(ascending=False).reset_index().drop_duplicates("mmsi")
    usual = usual.set_index("mmsi").iloc[:, 0].str.upper().str.strip().rename("name")
    return per_dock, usual


def weak_labels(names: pd.Series) -> pd.DataFrame:
    """`liner` and `other` (car carrier or bulker) flags from ship names."""
    liner = names.str.contains(LINER_NAME, regex=True)
    other = names.str.contains(OTHER_NAME, regex=True) & ~liner
    return pd.DataFrame({"liner": liner, "other": other})


def dock_scores(hours: pd.DataFrame, liner: pd.Series) -> pd.Series:
    """Share of each dock's cargo berth hours spent by liner-named ships."""
    at_dock = hours[hours["dock"] >= 0]
    is_liner = at_dock["mmsi"].map(liner).eq(True)
    total = at_dock.groupby("dock")["hours"].sum()
    by_liners = at_dock[is_liner].groupby("dock")["hours"].sum().reindex(total.index, fill_value=0)
    return by_liners / (total + PRIOR_HOURS)


def container_share(hours: pd.DataFrame, container_docks: pd.Index) -> pd.DataFrame:
    """Per ship: berth hours, hours next to a dock, and the share of those at container docks."""
    total = hours.groupby("mmsi")["hours"].sum()
    at_dock = hours[hours["dock"] >= 0]
    dock_hours = at_dock.groupby("mmsi")["hours"].sum().reindex(total.index, fill_value=0)
    at_container = at_dock[at_dock["dock"].isin(container_docks)]
    container_hours = at_container.groupby("mmsi")["hours"].sum().reindex(total.index, fill_value=0)
    share = (container_hours / dock_hours.where(dock_hours > 0)).fillna(0.0)
    return pd.DataFrame({"berth_hours": total, "dock_hours": dock_hours, "container_share": share})


def tag(hours: pd.DataFrame, liner: pd.Series, dock_share: float = DOCK_LINER_SHARE,
        ship_share: float = SHIP_CONTAINER_SHARE) -> pd.DataFrame:
    scores = dock_scores(hours, liner)
    out = container_share(hours, scores.index[scores >= dock_share])
    out["container"] = out["container_share"] >= ship_share
    return out


def check(hours: pd.DataFrame, names: pd.Series, dock_share: float = DOCK_LINER_SHARE,
          ship_share: float = SHIP_CONTAINER_SHARE) -> dict:
    """Cross-fitted recall on liner-named ships, and the false-tag rate on car carriers and bulkers.

    Both shares are exact: `choose` tests them against its limits, and `build`
    rounds them only for the record.
    """
    labels = weak_labels(names)
    has_dock = container_share(hours, pd.Index([]))["dock_hours"] > 0
    labels = labels[labels.index.isin(has_dock.index[has_dock])]
    fold = pd.Series([zlib.crc32(str(m).encode()) % FOLDS for m in labels.index], index=labels.index)
    found = []
    for k in range(FOLDS):
        held = labels.index[labels["liner"] & (fold == k)]
        rest = hours[~hours["mmsi"].isin(held)]
        scores = dock_scores(rest, labels["liner"].drop(held))
        shares = container_share(hours[hours["mmsi"].isin(held)], scores.index[scores >= dock_share])
        found.append(shares["container_share"] >= ship_share)
    found = pd.concat(found)
    tags = tag(hours, labels["liner"], dock_share, ship_share)["container"]
    others = labels.index[labels["other"]]
    return {
        "ships_next_to_docks": int(len(labels)),
        "liner_named": int(labels["liner"].sum()),
        "liner_recall": float(found.mean()) if len(found) else None,
        "other_named": int(len(others)),
        "other_tagged": float(tags.reindex(others).mean()) if len(others) else None,
        "tagged": int(tags.sum()),
        "tagged_without_brand": int((tags & ~labels["liner"].reindex(tags.index, fill_value=False)).sum()),
    }


def choose(hours: pd.DataFrame, names: pd.Series) -> tuple[dict, list[dict]]:
    """The grid setting with the best held-out recall among those that tag at most
    MAX_OTHER_TAGGED of the car carriers and bulkers (ties, to RECALL_DECIMALS, go
    to the stricter setting), and the check of every setting.

    The limit is applied to the exact share: 1 car carrier in 96 (0.0104) is over it.
    """
    grid = [{"dock_liner_share": d, "ship_container_share": s, **check(hours, names, d, s)}
            for d, s in THRESHOLD_GRID]
    ranked = [g for g in grid if g["liner_recall"] is not None
              and (g["other_tagged"] is None or g["other_tagged"] <= MAX_OTHER_TAGGED)]
    if not ranked:
        fallback = {"dock_liner_share": DOCK_LINER_SHARE, "ship_container_share": SHIP_CONTAINER_SHARE}
        return {**fallback, **check(hours, names)}, grid
    best = max(ranked, key=lambda g: (round(g["liner_recall"], RECALL_DECIMALS), g["dock_liner_share"],
                                      g["ship_container_share"]))
    return best, grid


def _recorded(result: dict) -> dict:
    """A check as written down: the two shares rounded to RECORD_DECIMALS."""
    return {k: round(v, RECORD_DECIMALS) if k in ("liner_recall", "other_tagged") and v is not None else v
            for k, v in result.items()}


def build(days: Sequence[date] | None = None) -> Path:
    """The ship register: one row per cargo ship seen at berth, with the container tag.

    The cross-fitted check of the chosen rule, and of every setting tried, is
    written next to it for the labels card.
    """
    hours, names = berth_hours(days)
    chosen, grid = choose(hours, names)
    labels = weak_labels(names)
    reg = tag(hours, labels["liner"], chosen["dock_liner_share"], chosen["ship_container_share"])
    reg = reg.join(names).join(labels)
    VESSELS_FILE.parent.mkdir(parents=True, exist_ok=True)
    reg.reset_index().to_parquet(VESSELS_FILE, index=False)
    result = {**_recorded(chosen), "rule": f"the setting with the best liner recall that tags at most "
                                          f"{MAX_OTHER_TAGGED:.0%} of car carriers and bulkers",
              "grid": [_recorded(g) for g in grid]}
    CHECK_FILE.write_text(json.dumps(result, indent=2) + "\n")
    logger.info("vessels: %d cargo ships at berth, %d tagged container; check %s",
                len(reg), int(reg["container"].sum()), chosen)
    return VESSELS_FILE


def last_check() -> dict:
    """The check written by the last `build()`, or {} before the first."""
    return json.loads(CHECK_FILE.read_text()) if CHECK_FILE.exists() else {}


def load() -> pd.DataFrame:
    return pd.read_parquet(VESSELS_FILE)


def container_ships() -> pd.Index:
    """MMSIs tagged as container ships, or an empty index before the register is built."""
    if not VESSELS_FILE.exists():
        return pd.Index([], dtype="int64")
    reg = pd.read_parquet(VESSELS_FILE, columns=["mmsi", "container"])
    return pd.Index(reg.loc[reg["container"], "mmsi"])
