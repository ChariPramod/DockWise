"""EXP-06: how much do the label thresholds move the counts?

Each classifier threshold is halved and doubled in turn, with every other
rule left as it is. The BTS dates of the held-out period are reclassified
from the stored vessel-hours. Every input the rules read is in those files
(speed, navigation status, the area covered around each hour, position), so
no AIS has to be re-read, with one exception: the files hold no vessel under
MIN_LENGTH_M, so for a lower MIN_LENGTH_M the day's vessel-hours are rebuilt
from the AIS positions. The radius variants rebuild the reference geography
too, since how far the foreign borders are tested depends on the radius. The
container-ship register is held fixed, so only the classification changes.

MAX_WAIT_DAYS changes no state: it moves the point from which a long wait is
idle and no longer counted (`port_day.idle_spells`), worked out from the
stored episodes. Every other variant keeps the idle stretches of the stored
episodes, since rebuilding episodes would mean reclassifying every day; the
small craft that the 50 m variant adds have none, so all their waiting hours
count.

For each variant the script reports:

* the change in the average number of ships waiting and at berth, summed over
  all ports, against the rules as they are;
* agreement with the BTS series on the container count (bias and mean
  absolute difference, AIS minus official), as in EXP-01.

LOITER_WINDOW_HOURS is not varied: it changes the vessel-hour table itself,
which would mean re-reading the raw positions.

    uv run python docs/experiments/scripts/exp06_sensitivity.py
"""

from __future__ import annotations

from datetime import date, timedelta

import pandas as pd

from dockwise import config
from dockwise.ingest import bts
from dockwise.labels import episodes, port_day, reference, states, validate, vessels

OUT_FILE = config.PROCESSED / "labels" / "sensitivity.parquet"
# (label, {module: {constant: value}}); radii move together so that waiting and attribution agree
VARIANTS: list[tuple[str, dict]] = [
    ("rules as they are", {}),
    ("still: speed <= 0.25 kn (half)", {states: {"STILL_KN": 0.25}}),
    ("still: speed <= 1.0 kn (double)", {states: {"STILL_KN": 1.0}}),
    ("loiter: speed <= 1.5 kn (half)", {states: {"LOITER_KN": 1.5}}),
    ("loiter: speed <= 6 kn (double)", {states: {"LOITER_KN": 6.0}}),
    ("loiter: area 0.625 nm/h (half)", {states: {"LOITER_NM_PER_HOUR": 0.625}}),
    ("loiter: area 2.5 nm/h (double)", {states: {"LOITER_NM_PER_HOUR": 2.5}}),
    ("berth: dock within 250 m (half)", {states: {"BERTH_DOCK_M": 250.0}}),
    ("berth: dock within 1,000 m (double)", {states: {"BERTH_DOCK_M": 1000.0}}),
    ("port radius 30 nm (half)", {reference: {"PORT_RADIUS_NM": 30.0, "ATTRIBUTION_RADIUS_NM": 30.0}}),
    ("port radius 120 nm (double)", {reference: {"PORT_RADIUS_NM": 120.0, "ATTRIBUTION_RADIUS_NM": 120.0}}),
    ("small craft: under 50 m left out (half)", {states: {"MIN_LENGTH_M": 50}}),
    ("small craft: under 200 m left out (double)", {states: {"MIN_LENGTH_M": 200}}),
    ("idle: waiting over 15 days (half)", {episodes: {"MAX_WAIT_DAYS": 15, "MAX_WAIT_HOURS": 15 * 24}}),
    ("idle: waiting over 60 days (double)", {episodes: {"MAX_WAIT_DAYS": 60, "MAX_WAIT_HOURS": 60 * 24}}),
]
SERIES = ("LA-LB awaiting berth", "Savannah awaiting berth", "All U.S. ports awaiting berth",
          "East Coast anchored", "Gulf Coast anchored", "West Coast anchored")


def _with(constants: dict, fn):
    saved = {(m, k): getattr(m, k) for m, kv in constants.items() for k in kv}
    try:
        for m, kv in constants.items():
            for k, v in kv.items():
                setattr(m, k, v)
        return fn()
    finally:
        for (m, k), v in saved.items():
            setattr(m, k, v)


def _idle(ep: pd.DataFrame | None) -> pd.DataFrame | None:
    """The idle stretches of the stored episodes under the current MAX_WAIT_DAYS."""
    if ep is None:
        return None
    idle = (ep["state"] == "waiting") & (ep["hours"] > episodes.MAX_WAIT_HOURS)
    return port_day.idle_spells(ep.assign(idle=idle))


def _from_positions(day: date) -> pd.DataFrame:
    """The day's vessel-hours rebuilt from the AIS positions, as `states.build_day` reads them."""
    vh = states.vessel_hours([day - timedelta(days=1), day, day + timedelta(days=1)])
    return vh[vh["hour"].dt.date == day]


def main() -> None:
    official = bts.container_series()
    built = set(states.built_days())
    days = sorted(d for d in official["date"].unique() if d >= validate.HELD_OUT_FROM and d in built)
    if not days:
        raise SystemExit("no classified BTS dates in the held-out period")
    container = vessels.container_ships()
    ref = reference.load()
    refs = {label: _with(constants, reference.build) if reference in constants else ref
            for label, constants in VARIANTS}
    ep = (pd.read_parquet(episodes.EPISODES_FILE, columns=["mmsi", "state", "start", "end", "hours"])
          if episodes.EPISODES_FILE.exists() else None)
    idle = {label: _with(constants, lambda: _idle(ep)) for label, constants in VARIANTS}
    smaller = {label for label, constants in VARIANTS
               if constants.get(states, {}).get("MIN_LENGTH_M", states.MIN_LENGTH_M) < states.MIN_LENGTH_M}
    frames = {label: [] for label, _ in VARIANTS}
    for i, day in enumerate(days):
        stored = pd.read_parquet(states.states_path(day))
        positions = _from_positions(day) if smaller else None
        base = states.classify(stored, ref)
        for label, constants in VARIANTS:
            if set(constants) <= {episodes}:  # the rules as they are, or MAX_WAIT_DAYS: the same states
                out = base
            else:
                vh = positions if label in smaller else stored
                out = _with(constants, lambda vh=vh, r=refs[label]: states.classify(vh, r))
            frames[label].append(port_day.occupancy(out, container, idle[label]))
        if i % 20 == 0:
            print(f"  {i + 1}/{len(days)} days ({day})", flush=True)

    rows, base_totals = [], None
    for label, _ in VARIANTS:
        labels = pd.concat(frames[label], ignore_index=True)
        totals = labels.groupby("date")[["waiting_mean", "at_berth_mean"]].sum().mean()
        base_totals = totals if base_totals is None else base_totals
        joined = validate.series_joined(labels=labels, official=official)
        row = {"variant": label,
               "waiting_change": totals["waiting_mean"] / base_totals["waiting_mean"] - 1,
               "at_berth_change": totals["at_berth_mean"] / base_totals["at_berth_mean"] - 1}
        for series in SERIES:
            part = joined[joined["series"] == series]
            stats = validate._agreement(part, "waiting_container_mean") if len(part) else None
            row[f"{series} bias"] = stats["bias"] if stats else None
            row[f"{series} mad"] = stats["mean_abs_diff"] if stats else None
        rows.append(row)
    table = pd.DataFrame(rows)
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    table.to_parquet(OUT_FILE, index=False)

    print(f"\n{len(days)} BTS dates, {days[0]} to {days[-1]}; container register of {len(container):,} ships.\n")
    print("| Variant | Ships waiting, all ports | At berth, all ports |\n|---|---|---|")
    for r in rows:
        print(f"| {r['variant']} | {r['waiting_change']:+.1%} | {r['at_berth_change']:+.1%} |")
    print("\nContainer count against BTS: bias (mean absolute difference), ships\n")
    short = [s.replace(" awaiting berth", "").replace(" ports", "") for s in SERIES]
    print("| Variant | " + " | ".join(short) + " |\n|---|" + "---|" * len(SERIES))
    for r in rows:
        cells = [f"{r[f'{s} bias']:+.1f} ({r[f'{s} mad']:.1f})" if r[f"{s} bias"] is not None else ""
                 for s in SERIES]
        print(f"| {r['variant']} | " + " | ".join(cells) + " |")
    print(f"\nTable written to processed/labels/{OUT_FILE.name} under the data directory, {date.today()}.")


if __name__ == "__main__":
    main()
