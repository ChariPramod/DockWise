"""EXP-05 supplement: breakdowns of the anomaly test that were chosen after the main run.

The main result (`dockwise models run anomaly`) scores the flags on the independent
event table, with the breakdowns fixed beforehand (kind, severity, confidence). This
script adds three views that were chosen after seeing it, so they are descriptive:

1. Recall by how long the event lasted. The detectors read daily means, so a closure
   of a few hours can leave no trace in them.
2. Recall at the five ports whose closures come from complete pilot logs
   (Sabine-Neches and Lake Charles), against the rest.
3. Event-port pairs lost because the port is not modelled (too little traffic).
4. The combined flags against the 95th-percentile rule on the same pairs (exact
   McNemar test), and against that rule cut to as many alerts as the flags raise
   (its strongest runs by robust z), since the rule raises more alerts.

Run after `dockwise models run anomaly`:
    uv run python docs/experiments/scripts/exp05_breakdown.py
"""

from __future__ import annotations

import pandas as pd

from dockwise.evaluation import metrics
from dockwise.models import anomaly, common

LOGGED_PORTS = ("Port Arthur", "Beaumont", "Sabine Pass", "Lake Charles", "Calcasieu Pass LNG Terminal")
LENGTHS = ((1, 2, "1-2 days"), (3, 6, "3-6 days"), (7, 10_000, "7 days or more"))


def recall_rows(pairs: pd.DataFrame, label: str) -> list[dict]:
    rows = []
    for detector in ("combined", "p95_rule"):
        g = pairs[pairs["detector"] == detector]
        k, n = int(g["detected"].sum()), len(g)
        lo, hi = metrics.exact_binomial_ci(k, n)
        rows.append({"group": label, "detector": detector, "event_ports": n, "detected": k,
                     "recall": k / n if n else float("nan"), "recall_lo": lo, "recall_hi": hi})
    return rows


def main() -> None:
    pairs = pd.read_parquet(common.model_dir(anomaly.NAME) / "events.parquet")
    for period in ("test", "2024"):
        p = pairs[pairs["period"] == period].copy()
        days = (pd.to_datetime(p["end"]) - pd.to_datetime(p["start"])).dt.days + 1
        rows = []
        for lo, hi, label in LENGTHS:
            rows += recall_rows(p[days.between(lo, hi)], label)
        logged = p["port"].isin(LOGGED_PORTS)
        rows += recall_rows(p[logged], "ports with complete pilot logs")
        rows += recall_rows(p[~logged], "other ports")
        print(f"\n## {period}: recall by event length and port group\n")
        print(common.md_table(pd.DataFrame(rows)))

    modelled = set(common.daily_panel()["port"].unique())
    events = anomaly.independent_events()
    scored = [e for e in events if e.kind not in anomaly.NOT_DISRUPTIONS]
    listed = [(e.name, p) for e in scored for p in e.ports]
    lost = sorted({p for _, p in listed if p not in modelled})
    print(f"\nEvents: {len(events)}, of which demand shifts (not scored): {len(events) - len(scored)}. Event-port pairs "
          f"listed: {len(listed)}; at ports that are not modelled: {sum(p not in modelled for _, p in listed)} "
          f"({', '.join(lost)}).")
    paired_and_matched(pairs)


def paired_and_matched(pairs: pd.DataFrame) -> None:
    from scipy.stats import binomtest

    test = pairs[pairs["period"] == "test"]
    wide = test.pivot_table(index=["event", "port"], columns="detector", values="detected", aggfunc="first")
    both = int((wide["combined"] & wide["p95_rule"]).sum())
    only_flags = int((wide["combined"] & ~wide["p95_rule"]).sum())
    only_rule = int((~wide["combined"] & wide["p95_rule"]).sum())
    neither = int((~wide["combined"] & ~wide["p95_rule"]).sum())
    p = binomtest(only_flags, only_flags + only_rule).pvalue if only_flags + only_rule else float("nan")
    print(f"\nSame test pairs: both {both}, flags only {only_flags}, 95th-percentile rule only {only_rule}, "
          f"neither {neither}; exact McNemar p = {p:.3g}")

    panel = common.daily_panel()
    runs = anomaly.runs(anomaly.flags(anomaly.scores(panel)))
    in_test = runs["date"] >= anomaly.TEST_START
    n_flags = int((in_test & runs["kind"].isin(anomaly.KINDS)).sum())
    rule = runs[in_test & (runs["kind"] == "p95_rule")]
    cut = rule.nlargest(n_flags, "score")
    thinned = pd.concat([runs[runs["kind"] != "p95_rule"], cut], ignore_index=True)
    summary, _ = anomaly.evaluate(thinned, panel, anomaly.independent_events(), start=anomaly.TEST_START)
    row = summary.set_index("detector").loc["p95_rule"]
    print(f"95th-percentile rule cut to its {n_flags} strongest test-period runs (of {len(rule)}): recall "
          f"{row['recall']:.3f} ({int(row['detected'])} of {int(row['event_ports'])}, 95% interval "
          f"{row['recall_lo']:.3f} to {row['recall_hi']:.3f}); runs per port-year outside events "
          f"{row['runs_per_port_year_outside_events']:.2f}; share in event windows "
          f"{row['share_of_runs_in_event_windows']:.3f}")


if __name__ == "__main__":
    main()
