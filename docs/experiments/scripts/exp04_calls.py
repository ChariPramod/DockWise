"""EXP-04 supplement: what a "call" is, and what happens to calls.

Prints Markdown:

1. how the gap that merges a ship's spells at one port into one call changes
   the number of calls and the share that waited (`wait_time.CALL_GAP_HOURS`);
2. how calls end: berthed with or without a wait, never berthed, or unknown
   because they began before the data.

Uses the daily panel's run of days, as the model does. Run after
`dockwise labels rebuild`:

    uv run python docs/experiments/scripts/exp04_calls.py
"""

from __future__ import annotations

import pandas as pd

from dockwise.labels import episodes
from dockwise.models import common, wait_time


def main() -> None:
    panel = common.daily_panel()
    first, last = min(panel["date"]), max(panel["date"])
    ep = pd.read_parquet(episodes.EPISODES_FILE)
    ep = ep[(ep["start"].dt.date >= first) & (ep["start"].dt.date <= last)]
    ports = set(panel["port"].unique())
    print(f"Episodes starting {first} to {last} at the {len(ports)} modelled ports.\n")

    print("| Merge gap | Calls | Berthed, whole wait known | Waited at least 2 h | Median wait of those that waited (h) |")
    print("|---|---|---|---|---|")
    default = wait_time.CALL_GAP_HOURS
    for gap in (0, 6, 12, 24, 48):
        wait_time.CALL_GAP_HOURS = gap
        try:
            calls = wait_time.build_calls(ep)
        finally:
            wait_time.CALL_GAP_HOURS = default
        calls = calls[calls["port"].isin(ports)]
        use = wait_time.usable(calls)
        waited = use[use["waited"]]
        mark = " (used)" if gap == default else ""
        print(f"| {gap} h{mark} | {len(calls):,} | {len(use):,} | {use['waited'].mean():.1%} | "
              f"{waited['wait_hours'].median():.1f} |")

    calls = wait_time.build_calls(ep)
    calls = calls[calls["port"].isin(ports)]
    known = ~calls["left_censored"]
    rows = [
        ("berthed, no wait (under 2 h)", known & calls["berthed"] & ~calls["waited"]),
        ("berthed after waiting at least 2 h", known & calls["berthed"] & calls["waited"]),
        ("never berthed: left", known & ~calls["berthed"] & ~calls["last_right_censored"]),
        ("never berthed: still there when the data ends", known & ~calls["berthed"] & calls["last_right_censored"]),
        ("began before the data (wait unknown)", ~known),
    ]
    print(f"\nHow the {len(calls):,} calls ended\n")
    print("| Outcome | Calls | Share |\n|---|---|---|")
    for label, sel in rows:
        print(f"| {label} | {int(sel.sum()):,} | {sel.mean():.1%} |")
    left = calls[known & ~calls["berthed"] & ~calls["last_right_censored"]]
    hours = (left["last_end"] - left["arrival"]) / pd.Timedelta(hours=1)
    print(f"\nCalls that left without a berth stayed a median {hours.median():.0f} hours "
          f"(90th percentile {hours.quantile(0.9):.0f}).")


if __name__ == "__main__":
    main()
