"""EXP-03 supplement: how the spread of wait lengths sets the queue's decay rate.

Reads the episodes table and the queue forecast's card, and prints Markdown:

1. how uneven waits are (short waits are many but hold few ship-days);
2. how the queue_balance rate exp(-2 E[W] / E[W^2]) moves if very long waits
   are capped, against the rate fitted to the queue (ar1);
3. for the four ports with the longest queues, the share of today's gap to
   normal left after h days: exactly, as the equilibrium residual-wait
   survival E[(W - h)+] / E[W], next to its one-parameter exponential
   approximation (the baseline) and ar1's phi^h.

Waits are the waiting spells whose time in the queue is known, ending within the
card's data range (the whole panel, so slightly more than the training days the
card's own rates use). As in the labels, a ship leaves the queue once it has
waited 30 days and is idle (`port_day.flow`). Run after `dockwise models run queue`:

    uv run python docs/experiments/scripts/exp03_wait_lengths.py
"""

from __future__ import annotations

import json

import numpy as np
import pandas as pd

from dockwise.labels import episodes
from dockwise.models import common


def main() -> None:
    card = json.loads((common.MODELS_DIR / "queue_forecast" / "card.json").read_text())
    rates = pd.DataFrame(card["decay_rates"]["by_port"]).set_index("port")
    first, last = (pd.Timestamp(card["data"][k]) for k in ("first_day", "last_day"))
    ep = pd.read_parquet(episodes.EPISODES_FILE,
                         columns=["state", "port", "hours", "start", "left_censored", "right_censored", "idle"])
    w = ep[(ep["state"] == "waiting") & ep["port"].notna() & ~ep["left_censored"]
           & (~ep["right_censored"] | ep["idle"])]
    queued = w["hours"].clip(upper=episodes.MAX_WAIT_HOURS)
    left = w["start"] + pd.to_timedelta(queued, unit="h")
    keep = (left > first) & (left <= last + pd.Timedelta(days=1))
    w, days = w[keep], (queued[keep] / 24.0).rename("days")
    uncapped = w["hours"] / 24.0

    print(f"Waits whose time in the queue is known, ending {first.date()} to {last.date()}: {len(w):,}\n")
    print("| | share of waits | share of ship-days waiting |\n|---|---|---|")
    for label, sel in (("under 6 hours", days < 0.25), ("6 hours to 2 days", (days >= 0.25) & (days < 2)),
                       ("2 to 14 days", (days >= 2) & (days <= 14)), ("over 14 days", days > 14)):
        print(f"| {label} | {sel.mean():.1%} | {days[sel].sum() / days.sum():.1%} |")

    ports = rates.index[rates.index.isin(w["port"].unique())]
    print(f"\nRate with long waits capped, {len(ports)} ports with at least one ship waiting on an average day\n")
    print("| cap | median phi | median abs. difference from ar1 | Spearman with ar1 | ar1 slower at |")
    print("|---|---|---|---|---|")
    used = episodes.MAX_WAIT_DAYS
    for cap in (None, used, 14):
        d = uncapped if cap is None else uncapped.clip(upper=cap)
        by = d.groupby(w["port"])
        phi = np.exp(-2 * by.sum() / (d**2).groupby(w["port"]).sum())
        t = rates.loc[ports, ["phi_ar1"]].join(phi.rename("phi"))
        print(f"| {'none' if cap is None else f'{cap} days'}{' (used)' if cap == used else ''} | {t['phi'].median():.3f} | "
              f"{(t['phi_ar1'] - t['phi']).abs().median():.3f} | "
              f"{t['phi_ar1'].corr(t['phi'], method='spearman'):.2f} | {(t['phi_ar1'] > t['phi']).mean():.0%} |")

    horizons = (1, 3, 7, 14)
    print("\nShare of today's gap to normal left after h days\n")
    print("| port | | " + " | ".join(f"h = {h}" for h in horizons) + " |")
    print("|---|---|" + "---|" * len(horizons))
    for port in rates.sort_values("mean_waiting", ascending=False).index[:4]:
        t = days[w["port"] == port].to_numpy()
        rbar = (t**2).sum() / (2 * t.sum())
        exact = [np.maximum(t - h, 0).sum() / t.sum() for h in horizons]
        approx = [np.exp(-h / rbar) for h in horizons]
        fitted = [rates.loc[port, "phi_ar1"] ** h for h in horizons]
        for label, row in (("remaining waits, exact", exact), ("queue_balance (exponential)", approx),
                           ("ar1, fitted", fitted)):
            print(f"| {port if label.startswith('remaining') else ''} | {label} | "
                  + " | ".join(f"{v:.2f}" for v in row) + " |")


if __name__ == "__main__":
    main()
