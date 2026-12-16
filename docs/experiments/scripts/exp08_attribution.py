"""EXP-08 supplement: train on the port a ship berthed at, serve on the port it was attributed to?

In the episode table a finished wait is charged to the port where the ship then
berthed (`port_final`). A ship still waiting has not berthed yet, so when the
model is served its port is the attribution rule's estimate. Training on the
berth port therefore uses something unknown at prediction time, both for the
port of the wait itself and for the queue-position features, which count the
other waits by their ports. The move also depends on the outcome: a wait that
ends in a berth elsewhere leaves its attributed port, a wait that ends with the
ship leaving stays.

The script builds the waits both ways and scores, on the same test waits
described as they would be at prediction time (attributed ports):

* the model trained on berth ports (what `remaining_wait.run` did before this
  experiment), and its life table;
* the model trained on attributed ports (what it does now:
  `remaining_wait.attributed`), and its life table.

    uv run python docs/experiments/scripts/exp08_attribution.py
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from dockwise.evaluation import metrics
from dockwise.labels import episodes as episodes_mod
from dockwise.models import common, remaining_wait, wait_time


def split(rows: pd.DataFrame, start) -> tuple[pd.DataFrame, pd.DataFrame]:
    usable = rows[~rows["left_censored"]]
    cutoff = pd.Timestamp(start)
    train = usable[(usable["start_date"] < start)
                   & (usable["t0"] + pd.Timedelta(hours=remaining_wait.STEP_HOURS) <= cutoff)]
    return train, usable[usable["start_date"] >= start]


def main() -> None:
    panel = common.daily_panel()
    ep = pd.read_parquet(episodes_mod.EPISODES_FILE)
    days = sorted(panel["date"].unique())
    start = wait_time._test_start(days)

    waits_berth = ep[(ep["state"] == "waiting") & ep["next_berth_port"].notna() & ep["port"].notna()]
    moved = (waits_berth["next_berth_port"] != waits_berth["port"]).mean()
    print(f"Waits that ended in a berth: {len(waits_berth):,}; berthed at a port other than the "
          f"attributed one: {moved:.1%}\n")

    _, rows_b, _ = remaining_wait.prepare(panel, ep, ports="berth")
    _, rows_a, _ = remaining_wait.prepare(panel, ep, ports="attributed")
    train_b, _ = split(rows_b, start)
    train_a, test_a = split(rows_a, start)
    print(f"Train intervals: berth ports {len(train_b):,}, attributed ports {len(train_a):,}; "
          f"test intervals (attributed ports) {len(test_a):,}\n")

    fitted = {
        "model, trained on berth ports (as served before)": remaining_wait.HazardModel.fit(train_b),
        "life table, berth ports": remaining_wait.LifeTable.fit(train_b),
        "model, trained on attributed ports": remaining_wait.HazardModel.fit(train_a),
        "life table, attributed ports": remaining_wait.LifeTable.fit(train_a),
    }
    y = test_a["y"].to_numpy()
    losses = {name: remaining_wait.interval_log_loss(y, *m.hazards(test_a)) for name, m in fitted.items()}
    clusters = pd.to_datetime(test_a["start_date"]).to_numpy()

    def gain(v: np.ndarray) -> float:
        return 1.0 - v[:, 0].mean() / max(v[:, 1].mean(), 1e-12)

    rows = [{"scored on attributed ports": k, "interval log loss": round(float(v.mean()), 4)}
            for k, v in losses.items()]
    print(common.md_table(pd.DataFrame(rows)), "\n")
    pairs = [("model, trained on attributed ports", "life table, attributed ports"),
             ("model, trained on berth ports (as served before)", "life table, attributed ports"),
             ("model, trained on attributed ports", "model, trained on berth ports (as served before)")]
    for a, b in pairs:
        lo, hi = metrics.cluster_bootstrap_ci(np.column_stack([losses[a], losses[b]]), clusters, gain, n_boot=300)
        print(f"- {a} against {b}: improvement 95% CI {lo:.1%} to {hi:.1%}")


if __name__ == "__main__":
    main()
