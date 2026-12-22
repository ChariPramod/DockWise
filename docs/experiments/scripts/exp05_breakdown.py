"""EXP-05 supplement: views of the anomaly test that were chosen after the main run.

The main result (`dockwise models run anomaly`) scores the flags on the independent
event table, with the breakdowns fixed beforehand (kind, severity, confidence). This
script adds nine views that were chosen after seeing it, so they are descriptive:

1. Recall by how long the event lasted. The detectors read daily means, so a closure
   of a few hours can leave no trace in them.
2. Recall at the five ports whose closures come from complete pilot logs
   (Sabine-Neches and Lake Charles), against the rest.
3. Event-port pairs lost because the port is not modelled (too little traffic).
4. The combined flags against the 95th-percentile rule on the same test pairs (exact
   McNemar test).
5. The rule cut to the detectors' alert volume: its strongest alert episodes that
   begin in the test period (by robust z), as many as the detectors raise there, with
   the same paired counts, since the rule raises more alerts.
6. A strict start: a pair counts only if a run of flagged days begins inside its
   window, so that a flag already on before it does not count; with the median run
   length.
7. Counts by event rather than by pair: an event counts if any of its ports was
   flagged.
8. The 2024 events the detectors were built around: the hurricanes Beryl, Debby,
   Francine, Helene and Milton, the ILA strike and the Key Bridge collapse.
9. Two combined rules, as options for what to serve: flag when either the rule or a
   detector does, and keep only the rule's runs that touch a detector's.

Runs and alert volume are counted as the model counts them: for the detectors, the
four kinds' flagged days together (`anomaly.alert_episodes`, union), and alert
episodes with runs fewer than `anomaly.EPISODE_GAP_DAYS` quiet days apart merged, the
same for the rule. The script reads only what that run wrote (card.json, events.parquet
and runs.parquet in the model's directory) and changes nothing.

Run after `dockwise models run anomaly`:
    uv run python docs/experiments/scripts/exp05_breakdown.py
"""

from __future__ import annotations

import json
import re
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

from dockwise.evaluation import metrics
from dockwise.models import anomaly, common

MODEL_DIR = common.MODELS_DIR / anomaly.NAME
LOGGED_PORTS = ("Port Arthur", "Beaumont", "Sabine Pass", "Lake Charles", "Calcasieu Pass LNG Terminal")
LENGTHS = ((1, 2, "1-2 days"), (3, 6, "3-6 days"), (7, 10_000, "7 days or more"))
DETECTORS = ("combined", anomaly.BASELINE)
# The 2024 events named in EXP-05, matched by name in the independent table (several are listed
# per port group, such as the ILA strike's New York-New Jersey entry and the two Key Bridge phases).
BIG_2024 = re.compile(r"Beryl|Debby|Francine|Helene|Milton|\bILA\b|Key Bridge")


def _days(values: pd.Series) -> pd.Series:
    return pd.to_datetime(values).dt.date


def load(model_dir: Path = MODEL_DIR) -> tuple[dict, pd.DataFrame, pd.DataFrame]:
    """The anomaly run's card, its scored (event, port) pairs and every flag run, as written."""
    missing = [n for n in ("card.json", "events.parquet", "runs.parquet") if not (model_dir / n).exists()]
    if missing:
        raise SystemExit(f"{', '.join(missing)} not in {model_dir}: run `dockwise models run anomaly` first")
    card = json.loads((model_dir / "card.json").read_text())
    pairs = pd.read_parquet(model_dir / "events.parquet")
    runs = pd.read_parquet(model_dir / "runs.parquet")
    for frame, cols in ((pairs, ("start", "end")), (runs, ("date", "end_date"))):
        for c in cols:
            frame[c] = _days(frame[c])
    return card, pairs, runs


def detector_runs(runs: pd.DataFrame, detector: str) -> pd.DataFrame:
    """A detector's runs of flagged days; for "combined", its four kinds' days together."""
    kinds = list(anomaly.KINDS) if detector == "combined" else [detector]
    return anomaly.alert_episodes(runs[runs["kind"].isin(kinds)], 1)


def detected(pairs: pd.DataFrame, runs: pd.DataFrame, *, strict: bool = False) -> pd.Series:
    """Per (event, port) pair: does a run at its port overlap its window (strict: begin inside it)?"""
    by_port = dict(tuple(runs.groupby("port")))
    hits = []
    for r in pairs.itertuples():
        lo = r.start - timedelta(days=anomaly.EVENT_BEFORE_DAYS)
        hi = r.end + timedelta(days=anomaly.EVENT_AFTER_DAYS)
        g = by_port.get(r.port)
        if g is None:
            hits.append(False)
            continue
        hit = (g["date"] <= hi) & (g["end_date"] >= lo)
        if strict:
            hit &= g["date"] >= lo
        hits.append(bool(hit.any()))
    return pd.Series(hits, index=pairs.index, dtype=bool)


def paired(a: pd.Series, b: pd.Series) -> dict:
    """Paired counts of two detectors on the same pairs, with the exact McNemar p-value."""
    from scipy.stats import binomtest

    a, b = a.astype(bool).to_numpy(), b.astype(bool).to_numpy()
    only_a, only_b = int((a & ~b).sum()), int((~a & b).sum())
    p = float(binomtest(only_a, only_a + only_b).pvalue) if only_a + only_b else float("nan")
    return {"both": int((a & b).sum()), "first_only": only_a, "second_only": only_b,
            "neither": int((~a & ~b).sum()), "p_value": p}


def recall(hits: pd.Series) -> dict:
    k, n = int(hits.sum()), len(hits)
    lo, hi = metrics.exact_binomial_ci(k, n)
    return {"event_ports": n, "detected": k, "recall": k / n if n else float("nan"), "recall_lo": lo,
            "recall_hi": hi}


def period_pairs(pairs: pd.DataFrame, detector: str, period: str = "test") -> pd.DataFrame:
    """One detector's scored pairs in a period, in a fixed order, so detectors line up pair by pair."""
    p = pairs[(pairs["period"] == period) & (pairs["detector"] == detector)]
    return p.sort_values(["event", "port"]).reset_index(drop=True)


def cut_to_volume(runs: pd.DataFrame, first_day: date, last_day: date) -> tuple[pd.DataFrame, int, int]:
    """The rule's runs with its alert episodes that begin from `first_day` to `last_day` cut to
    the strongest (by robust z), as many as the detectors' episodes that begin then. Episodes
    that begin earlier are kept as they are. Returns the runs kept, that number and the rule's
    own number of episodes in the period."""
    def in_period(days: pd.Series) -> pd.Series:
        return (days >= first_day) & (days <= last_day)

    flags = anomaly.alert_episodes(runs[runs["kind"].isin(anomaly.KINDS)], anomaly.EPISODE_GAP_DAYS)
    volume = int(in_period(flags["date"]).sum()) if len(flags) else 0
    rule = runs[runs["kind"] == anomaly.BASELINE]
    ids = anomaly.episode_ids(rule, anomaly.EPISODE_GAP_DAYS)
    episodes = rule.groupby(ids).agg(date=("date", "min"), score=("score", "max"))
    now = in_period(episodes["date"])
    strongest = episodes[now].sort_values("score", ascending=False, na_position="last", kind="stable")
    keep = set(strongest.index[:volume]) | set(episodes.index[~now])
    return rule[ids.isin(keep)], volume, int(now.sum())


def episodes_outside(runs: pd.DataFrame, events: list[anomaly.Event], first_day: date, last_day: date,
                     ports: int) -> tuple[int, float]:
    """Alert episodes that begin in the period, and those outside every event window per port-year."""
    ep = anomaly.alert_episodes(runs, anomaly.EPISODE_GAP_DAYS)
    ep = ep[(ep["date"] >= first_day) & (ep["date"] <= last_day)] if len(ep) else ep
    outside = int(anomaly.attach_events(ep, events).isna().sum()) if len(ep) else 0
    return len(ep), outside / (ports * ((last_day - first_day).days + 1) / 365.25)


def agreed(runs: pd.DataFrame) -> pd.DataFrame:
    """The rule's runs that share at least one day with a detector's run at the same port."""
    rule = runs[runs["kind"] == anomaly.BASELINE]
    flags = runs.loc[runs["kind"].isin(anomaly.KINDS), ["port", "date", "end_date"]]
    m = rule.reset_index().merge(flags, on="port", suffixes=("", "_flag"))
    touch = (m["date"] <= m["end_date_flag"]) & (m["end_date"] >= m["date_flag"])
    return rule.loc[sorted(set(m.loc[touch, "index"]))]


def by_event(pairs: pd.DataFrame, hits: pd.Series) -> tuple[int, int]:
    """Events with any of their ports flagged, and events scored."""
    caught = hits.groupby(pairs["event"].to_numpy()).any()
    return int(caught.sum()), len(caught)


def big_2024(pairs: pd.DataFrame) -> pd.DataFrame:
    """The 2024 pairs of the events in BIG_2024."""
    return pairs[(pairs["period"] == "2024") & pairs["event"].map(lambda n: bool(BIG_2024.search(n)))]


def recall_rows(pairs: pd.DataFrame, label: str) -> list[dict]:
    return [{"group": label, "detector": d, **recall(pairs.loc[pairs["detector"] == d, "detected"])}
            for d in DETECTORS]


def _paired_line(label: str, counts: dict, first: str, second: str) -> str:
    return (f"{label}: both {counts['both']}, {first} only {counts['first_only']}, {second} only "
            f"{counts['second_only']}, neither {counts['neither']}; exact McNemar p = {counts['p_value']:.3g}")


def main(model_dir: Path = MODEL_DIR) -> None:
    card, pairs, runs = load(model_dir)
    test_from = date.fromisoformat(str(card["test_from"]))
    data = card.get("data") or {}
    if "modelled_ports" not in data:
        raise SystemExit("the card has no list of modelled ports: run `dockwise models run anomaly` again")
    last_day = date.fromisoformat(str(data["last_day"]))
    events = [anomaly.Event(e["name"], date.fromisoformat(e["start"]), date.fromisoformat(e["end"]),
                            tuple(e["ports"]), e["source"], e["kind"]) for e in card["events"]]
    independent = [e for e in events if e.source == "independent"]

    # 1-2: recall by event length and by port group
    for period in ("test", "2024"):
        p = pairs[pairs["period"] == period]
        days = (pd.to_datetime(p["end"]) - pd.to_datetime(p["start"])).dt.days + 1
        rows = []
        for lo, hi, label in LENGTHS:
            rows += recall_rows(p[days.between(lo, hi)], label)
        logged = p["port"].isin(LOGGED_PORTS)
        rows += recall_rows(p[logged], "ports with complete pilot logs")
        rows += recall_rows(p[~logged], "other ports")
        print(f"\n## {period}: recall by event length and port group\n")
        print(common.md_table(pd.DataFrame(rows)))

    # 3: pairs at ports that are not modelled
    modelled = set(data["modelled_ports"])
    scored = [e for e in independent if e.kind not in anomaly.NOT_DISRUPTIONS]
    listed = [(e.name, p) for e in scored for p in e.ports]
    lost = sorted({p for _, p in listed if p not in modelled})
    print(f"\nEvents: {len(independent)}, of which demand shifts (not scored): {len(independent) - len(scored)}. "
          f"Event-port pairs listed: {len(listed)}; at ports that are not modelled: "
          f"{sum(p not in modelled for _, p in listed)} ({', '.join(lost)}).")

    # 4: the same test pairs, detectors against the rule
    flags, rule = period_pairs(pairs, "combined"), period_pairs(pairs, anomaly.BASELINE)
    if not flags[["event", "port"]].equals(rule[["event", "port"]]):
        raise SystemExit("events.parquet scores the detectors and the rule on different test pairs")
    print("\n## Test pairs, detectors against the 95th-percentile rule\n")
    print(_paired_line("Same test pairs", paired(flags["detected"], rule["detected"]), "detectors", "rule"))

    # 5: the rule cut to the detectors' alert volume
    kept, volume, rule_volume = cut_to_volume(runs, test_from, last_day)
    cut_hits = detected(flags, kept)
    cut_episodes, cut_outside = episodes_outside(kept, independent, test_from, last_day, int(data["ports"]))
    r = recall(cut_hits)
    print(f"\nRule cut to its {volume} strongest alert episodes beginning from {test_from} (of {rule_volume}), "
          f"as many as the detectors raise: recall {r['recall']:.3f} ({r['detected']} of {r['event_ports']}, "
          f"95% interval {r['recall_lo']:.3f} to {r['recall_hi']:.3f}); {cut_episodes} episodes, "
          f"{cut_outside:.2f} per port-year outside events")
    print(_paired_line("Detectors against the cut rule", paired(flags["detected"], cut_hits), "detectors",
                       "cut rule"))

    # 6: a strict start
    strict = {d: detected(flags, detector_runs(runs, d), strict=True) for d in DETECTORS}
    lengths = {}
    for d in DETECTORS:
        own = detector_runs(runs, d)
        lengths[d] = float(own.loc[(own["date"] >= test_from) & (own["date"] <= last_day), "days"].median())
    print(f"\nStrict start (a run must begin inside the window): detectors {int(strict['combined'].sum())}, "
          f"rule {int(strict[anomaly.BASELINE].sum())} of {len(flags)} pairs. Median run length in the test "
          f"period: detectors {lengths['combined']:g} days, rule {lengths[anomaly.BASELINE]:g}.")
    print(_paired_line("Strict start", paired(strict["combined"], strict[anomaly.BASELINE]), "detectors", "rule"))

    # 7: by event
    caught = {d: by_event(period_pairs(pairs, d), period_pairs(pairs, d)["detected"]) for d in DETECTORS}
    cut_caught, n_events = by_event(flags, cut_hits)
    print(f"\nTest events with any port flagged: detectors {caught['combined'][0]}, rule "
          f"{caught[anomaly.BASELINE][0]}, cut rule {cut_caught}, of {n_events}.")

    # 8: the big 2024 events
    big = big_2024(pairs)
    print(f"\n## 2024: Beryl, Debby, Francine, Helene, Milton, the ILA strike and the Key Bridge "
          f"({big['event'].nunique()} listed events)\n")
    print(common.md_table(pd.DataFrame(recall_rows(big, "the 2024 big events"))))

    # 9: the rule and the detectors combined
    print("\n## Test pairs, combined rules\n")
    rows = []
    for label, own in (("either", runs), ("both agree", agreed(runs))):
        n, outside = episodes_outside(own, independent, test_from, last_day, int(data["ports"]))
        rows.append({"rule": label, **recall(detected(flags, own)), "episodes": n,
                     "episodes_per_port_year_outside_events": outside})
    print(common.md_table(pd.DataFrame(rows)))


if __name__ == "__main__":
    main()
