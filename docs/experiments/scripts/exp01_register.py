"""EXP-01 supplement: the container-ship register on the full build.

Five questions, all answered from data already on disk:

1. Which docks change class between the development build and the full build,
   and how much does that move the 2021 LA-LB count? (The development day set
   is approximated by the built days before 2024-06-01 plus the BTS dates from
   October 2024 to March 2025.)
2. Does a fuller brand list (container lines the list lacked) change the
   name-based check, the only thing the thresholds are chosen on?
3. The threshold grid of EXP-01, rerun on the full build for both lists.
4. How the learned dock rule compares with the USACE purpose text, graded on
   the same names.
5. On the 2021 near-shore dates at LA-LB, which of the cargo ships counted as
   waiting the register tags, and why the others are not tagged.

For each register the BTS agreement of the container count is reported as an
outcome; it plays no part in choosing anything.

    uv run python docs/experiments/scripts/exp01_register.py
"""

from __future__ import annotations

from datetime import date

import numpy as np
import pandas as pd

from dockwise.ingest import bts, geofences
from dockwise.labels import episodes, port_day, states, validate, vessels
from dockwise.models.common import md_table

# Container lines, and owners whose fleets are container ships only, that the
# original list lacked: SM Line, Zhonggu, ANL and CNC (CMA CGM group), Global Ship
# Lease, Seaboard Marine, Tropical Shipping, Hamburg Sud (CAP SAN), KMTC, SITC,
# TS Lines, Emirates Shipping Line, Sealand (Maersk) and Contship.
EXTRA_BRANDS = ("SM", "ZHONG GU", "ANL", "CNC", "GSL", "SEABOARD", "TROPIC", "CAP SAN", "KMTC", "SITC", "TS",
                "ESL", "SEALAND", "CONTSHIP")
FULLER = vessels.LINER_NAME.replace(r")\b", "|" + "|".join(EXTRA_BRANDS) + r")\b")
GRID = [(0.15, 0.5), (0.2, 0.5), (0.3, 0.5), (0.2, 0.3), (0.2, 0.7)]
SEGMENTS = ("LA-LB awaiting berth, queue near shore", "LA-LB awaiting berth, held-out period",
            "Savannah awaiting berth, held-out period", "Other ports awaiting berth, held-out period",
            "All U.S. ports awaiting berth, held-out period", "East Coast anchored, held-out period",
            "Gulf Coast anchored, held-out period", "West Coast anchored, held-out period")


def with_list(pattern: str, fn):
    saved = vessels.LINER_NAME
    vessels.LINER_NAME = pattern
    try:
        return fn()
    finally:
        vessels.LINER_NAME = saved


def tags(hours: pd.DataFrame, names: pd.Series, dock_share: float, ship_share: float) -> pd.Index:
    out = vessels.tag(hours, vessels.weak_labels(names)["liner"], dock_share, ship_share)
    return out.index[out["container"]]


def idle_stretches() -> pd.DataFrame | None:
    """The stretches of long waits the panel does not count as waiting (`port_day.idle_spells`)."""
    if not episodes.EPISODES_FILE.exists():
        return None
    ep = pd.read_parquet(episodes.EPISODES_FILE, columns=["mmsi", "start", "end", "idle"])
    return port_day.idle_spells(ep)


def agreement(bts_states: pd.DataFrame, official: pd.DataFrame, container: pd.Index,
              idle: pd.DataFrame | None) -> dict[str, str]:
    labels = port_day.occupancy(bts_states, container, idle)
    joined = validate.series_joined(labels=labels, official=official)
    out = {}
    for seg in SEGMENTS:
        a = validate._agreement(joined[joined["segment"] == seg], "waiting_container_mean")
        out[seg] = f"{a['ais_mean']:.1f} ({a['bias']:+.1f}), r {a['pearson']:.2f}" if a else ""
    return out


def main() -> None:
    built = states.built_days()
    official = bts.container_series()
    late_bts = {d for d in official["date"].unique() if date(2024, 10, 1) <= d <= date(2025, 3, 18)}
    dev_days = [d for d in built if d < date(2024, 6, 1) or d in late_bts]
    bts_days = sorted(set(official["date"].unique()) & set(built))
    bts_states = states.load(bts_days, columns=["mmsi", "hour", "state", "vessel_class", "port", "large",
                                                "near_port"])
    idle = idle_stretches()
    print(f"{len(built)} built days; development approximation {len(dev_days)}; {len(bts_days)} BTS dates\n")

    h_all, n_all = vessels.berth_hours(built)
    h_dev, n_dev = vessels.berth_hours(dev_days)

    # 1. Docks that change class, and the effect on the count, original list
    liner_all, liner_dev = vessels.weak_labels(n_all)["liner"], vessels.weak_labels(n_dev)["liner"]
    s_all, s_dev = vessels.dock_scores(h_all, liner_all), vessels.dock_scores(h_dev, liner_dev)
    d_all = s_all.index[s_all >= vessels.DOCK_LINER_SHARE]
    d_dev = s_dev.index[s_dev >= vessels.DOCK_LINER_SHARE]
    print(f"Container docks: development {len(d_dev)}, full {len(d_all)}; "
          f"{len(d_dev.difference(d_all))} lost and {len(d_all.difference(d_dev))} gained\n")

    def shares(h, docks):
        sh = vessels.container_share(h, docks)
        return sh.index[sh["container_share"] >= vessels.SHIP_CONTAINER_SHARE]

    rows = []
    for label, hours, docks in (("development hours, development docks", h_dev, d_dev),
                                ("development hours, full-build docks", h_dev, d_all),
                                ("full-build hours, development docks", h_all, d_dev),
                                ("full-build hours, full-build docks", h_all, d_all)):
        a = agreement(bts_states, official, shares(hours, docks), idle)
        rows.append({"register": label, "LA-LB near shore, 2021": a[SEGMENTS[0]]})
    print(md_table(pd.DataFrame(rows)), "\n")

    # 2 and 3. Check and agreement for both lists over the grid
    rows = []
    for list_name, pattern in (("original", vessels.LINER_NAME), ("fuller", FULLER)):
        for dock_share, ship_share in GRID:
            check = with_list(pattern, lambda d=dock_share, s=ship_share: vessels.check(h_all, n_all, d, s))
            container = with_list(pattern, lambda d=dock_share, s=ship_share: tags(h_all, n_all, d, s))
            a = agreement(bts_states, official, container, idle)
            rows.append({"list": list_name, "dock share": dock_share, "ship share": ship_share,
                         "liner-named": check["liner_named"], "recall": check["liner_recall"],
                         "car carriers and bulkers tagged": check["other_tagged"], "tagged": check["tagged"],
                         **{seg.replace(" awaiting berth", "").replace(", held-out period", " (held out)"): v
                            for seg, v in a.items()}})
    table = pd.DataFrame(rows)
    print(md_table(table.iloc[:, :7]), "\n")
    print(md_table(table.drop(columns=table.columns[3:7])), "\n")

    # 4. The learned dock rule against the USACE purpose text, at the served thresholds
    chosen = vessels.last_check()
    dock_share, ship_share = chosen["dock_liner_share"], chosen["ship_container_share"]
    purpose = geofences.load_docks()["purpose"].astype("string").str.upper()
    text = purpose.str.contains("CONTAINERIZ", na=False).to_numpy()
    plain = text & ~purpose.str.contains("CONVENTIONAL|BARGE", na=False).to_numpy()
    labels = vessels.weak_labels(n_all)
    rows = [{"dock rule": f"learned: liner share at least {dock_share} (served; recall cross-fitted)",
             "container docks": int((s_all >= dock_share).sum()), "liner-named found": chosen["liner_recall"],
             "car carriers and bulkers tagged": chosen["other_tagged"], "tagged": chosen["tagged"]}]
    for label, docks in (("USACE purpose says containerized", text),
                         ("... and says neither conventional nor barge", plain)):
        sh = vessels.container_share(h_all, pd.Index(np.flatnonzero(docks)))
        sh = sh[sh["dock_hours"] > 0]
        tagged = sh["container_share"] >= ship_share
        lab = labels.reindex(sh.index)
        rows.append({"dock rule": label, "container docks": int(docks.sum()),
                     "liner-named found": round(float(tagged[lab["liner"]].mean()), 3),
                     "car carriers and bulkers tagged": round(float(tagged[lab["other"]].mean()), 3),
                     "tagged": int(tagged.sum())})
    print(md_table(pd.DataFrame(rows)), "\n")

    # 5. LA-LB near shore in 2021: the cargo ships counted as waiting, by register status
    register = vessels.load().set_index("mmsi")["container"]
    la_lb = official.loc[official["series"] == "LA-LB awaiting berth", "date"]
    near = sorted({d for d in la_lb if d < validate.OFFSHORE_QUEUE_START} & set(bts_days))
    # the hours the panel counts (feed gaps and idle stretches left out), as in agreement() above
    good, hours, _ = port_day.hour_coverage(bts_states)
    counted = ~port_day.in_spells(bts_states, idle) if idle is not None else True
    w = bts_states[(bts_states["hour"].dt.date.isin(near)) & bts_states["hour"].isin(good) & counted
                   & (bts_states["state"] == "waiting") & (bts_states["vessel_class"] == "cargo")
                   & (bts_states["port"] == validate.LA_LB)]
    day = w["hour"].dt.date
    tagged, untagged = w["mmsi"].map(register).eq(True), w["mmsi"].map(register).eq(False)
    large = w["large"].eq(True)
    parts = {
        "cargo ships waiting": pd.Series(True, index=w.index),
        "tagged as container ships": tagged,
        "seen at a berth, not tagged": untagged,
        "... of them under 200 m": untagged & ~large,
        "never seen at a berth in the built days": ~tagged & ~untagged,
        "200 m and over (the large-cargo count)": large,
        "200 m and over, not tagged": large & ~tagged,
    }

    def mean_per_day(mask: pd.Series) -> float:
        # vessel-hours per day / hours counted that day, averaged over the dates, as the panel does
        n = mask.groupby(day).sum().reindex(near, fill_value=0)
        return float((n / hours.reindex(near).to_numpy()).mean())

    print(f"LA-LB, {len(near)} near-shore dates in 2021, mean ships per day:\n")
    print(md_table(pd.DataFrame([{"ships": k, "mean": round(mean_per_day(v), 1)} for k, v in parts.items()])))


if __name__ == "__main__":
    main()
