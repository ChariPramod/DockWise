"""Model pipelines on small synthetic data: no leakage, the gate, calls, mixtures, detectors."""

import json
from datetime import date, timedelta

import numpy as np
import pandas as pd
import pytest

from dockwise.evaluation import metrics
from dockwise.models import anomaly, features, queue_forecast, wait_time
from dockwise.nlp.ports import PORT_STATES


def wait_totals(n: int, mean_days: float) -> dict:
    """Panel wait totals for n memoryless waits: E[W^2] = 2 E[W]^2, so the remaining wait equals the mean."""
    return {"waits_ended": float(n), "wait_days_ended": n * mean_days, "wait_days_sq_ended": n * 2 * mean_days**2}


def synthetic_panel(n_ports: int = 6, n_days: int = 240, seed: int = 0) -> pd.DataFrame:
    """Mean-reverting queues with a weekly cycle, one row per port and day, no gaps."""
    rng = np.random.default_rng(seed)
    turnover = np.random.default_rng(seed + 100)  # separate stream, so the queues are unchanged
    start = date(2024, 1, 1)
    rows = []
    for i in range(n_ports):
        level, x = 2.0 + 3 * i, 2.0 + 3 * i
        for d in range(n_days):
            x = max(0.0, level + 0.8 * (x - level) + rng.normal(0, 1 + 0.3 * i) + (1.0 if d % 7 == 1 else 0))
            berth = max(0.0, 8 + i + rng.normal(0, 1))
            rows.append({
                "port": f"P{i}", "date": start + timedelta(days=d), "waiting_mean": x, "waiting_max": x + 2,
                "waiting_cargo_mean": 0.7 * x, "waiting_large_cargo_mean": 0.3 * x, "waiting_tanker_mean": 0.3 * x,
                "at_berth_mean": berth, "queue_share": x / (x + berth) if x + berth else 0.0,
                "berth_arrivals": 4.0, "wait_hours_mean": 10.0, "region": "East Coast" if i % 2 else "Gulf Coast",
                **wait_totals(turnover.poisson(0.22 * x), mean_days=4.5),
            })
    p = pd.DataFrame(rows)
    p["port_code"] = p["port"].astype("category").cat.codes.astype("int16")
    p["region_code"] = p["region"].astype("category").cat.codes.astype("int8")
    return p.sort_values(["port", "date"]).reset_index(drop=True)


def test_features_use_only_the_past_and_targets_align():
    panel = synthetic_panel(n_ports=2, n_days=60)
    base = features.origin_features(panel)
    changed = panel.copy()
    future = changed["date"] > date(2024, 2, 1)
    changed.loc[future, ["waiting_mean", "at_berth_mean"]] += 50
    after = features.origin_features(changed)
    past = (base["date"] <= date(2024, 2, 1)).to_numpy()
    cols = [c for c in features.ORIGIN_FEATURES if c not in ("port_code", "region_code")]
    pd.testing.assert_frame_equal(base.loc[past, cols], after.loc[past, cols])

    rows = features.stack(base, panel, [1, 3, 9])
    one = rows[(rows["port"] == "P0") & (rows["horizon"] == 3)].iloc[20]
    truth = panel[(panel["port"] == "P0") & (panel["date"] == one["target_date"])]["waiting_mean"].iloc[0]
    assert one["y"] == truth
    same = panel[(panel["port"] == "P0") & (panel["date"] == one["target_date"] - timedelta(days=7))]
    assert one["same_weekday"] == same["waiting_mean"].iloc[0]


@pytest.fixture
def small_gbm(monkeypatch):
    monkeypatch.setattr(queue_forecast, "GBM_PARAMS", {**queue_forecast.GBM_PARAMS, "max_iter": 40})


def test_queue_backtest_scores_every_horizon_and_gates(small_gbm):
    panel = synthetic_panel()
    bt, candidate, selection = queue_forecast.backtest(panel, candidate="lean_regularised")
    assert candidate == "lean_regularised" and selection.empty
    assert (bt["origin"] >= min(bt["cutoff"])).all()
    assert (pd.to_datetime(bt["target_date"]) > pd.to_datetime(bt["origin"])).all()
    table = queue_forecast.score(bt, n_boot=50)
    assert list(table["horizon"]) == list(queue_forecast.HORIZONS)
    assert table["coverage"].between(0.6, 1.0).all()
    decisions = queue_forecast.decide(bt, n_boot=50)
    assert set(decisions["horizon"]) == set(queue_forecast.HORIZONS)
    for r in decisions.itertuples():
        assert r.median in ("model", r.best_baseline)
        assert r.interval == "model" or r.median != "model"  # the model's median always comes with its interval
        assert r.label == queue_forecast.label(r.median, r.interval)
    latest = queue_forecast.forecast_latest(panel, decisions, "lean_regularised")
    assert len(latest) == panel["port"].nunique() * len(queue_forecast.HORIZONS)
    assert (latest["p10"] <= latest["p50"]).all() and (latest["p50"] <= latest["p90"]).all()
    assert set(latest["model"]) <= set(decisions["label"])


def test_served_mix_takes_each_part_from_the_gate_decision():
    frame = pd.DataFrame({"horizon": [1, 1, 2], "normal_p50": [0.5, 5.0, 5.0],
                          "p10": [1.0, 4.0, 4.0], "p50": [2.0, 6.0, 6.0], "p90": [3.0, 8.0, 8.0],
                          "ar1": [2.5, 9.0, 7.0], "ar1_lo": [2.0, 5.0, 3.0], "ar1_hi": [3.5, 12.0, 11.0]})
    for name in queue_forecast.BASELINES:
        if name != "ar1":
            frame[[name, f"{name}_lo", f"{name}_hi"]] = np.nan
    small, large = queue_forecast.SIZE_GROUPS
    decisions = pd.DataFrame([
        {"horizon": 1, "group": small, "median": "model", "interval": "model"},
        {"horizon": 1, "group": large, "median": "ar1", "interval": "model"},
        {"horizon": 2, "group": large, "median": "ar1", "interval": "baseline"},
    ])
    decisions["label"] = [queue_forecast.label(m, i)
                          for m, i in zip(decisions["median"], decisions["interval"], strict=True)]
    out = queue_forecast.served_columns(frame, decisions)
    assert out["served_p50"].tolist() == [2.0, 9.0, 7.0]
    # the model's interval, stretched to contain the baseline's median (8 -> 9); then the baseline's own
    assert out["served_p10"].tolist() == [1.0, 4.0, 3.0] and out["served_p90"].tolist() == [3.0, 9.0, 11.0]
    assert out["served_label"].iloc[1] == f"baseline:ar1 with {queue_forecast.VERSION} interval"


def test_queue_balance_rate_comes_from_remaining_waits_and_falls_back_to_ar1():
    # A: 30 waits of exactly 2 days. A ship found in the queue has 1 day left on average, so phi = exp(-1),
    # not exp(-1/2) as the mean wait alone would say. B: one 3-day wait, under MIN_WAITS: pooled rate.
    rows = pd.DataFrame({
        "port": ["A", "A", "A", "A", "B", "B", "B"],
        "horizon": [1, 1, 1, 2, 1, 1, 1],
        "wait_lag0": [10.0, 10.0, 10.0, 99.0, 2.0, 2.0, 2.0],
        "waits_ended": [10.0, 10.0, 10.0, 99.0, 0.0, 1.0, 0.0],
        "wait_days_ended": [20.0, 20.0, 20.0, 99.0, 0.0, 3.0, 0.0],
        "wait_days_sq_ended": [40.0, 40.0, 40.0, 99.0, 0.0, 9.0, 0.0],
        "wait_mean28": [8.0, 8.0, 8.0, 8.0, 1.0, 1.0, 1.0],
        "y": [9.0, 9.5, 9.0, 9.0, 1.5, 1.8, 1.5],
    })
    phi = queue_forecast.fit_queue_balance(rows)
    assert phi["A"] == pytest.approx(np.exp(-1.0))
    assert phi["B"] == pytest.approx(np.exp(-2 * 63 / 129))

    rates = queue_forecast.fit_rates(rows)
    ahead = rows.iloc[[0]].assign(horizon=3, same_weekday=10.0, wait_mean7=10.0)
    points = queue_forecast.baseline_points(ahead, rates)
    assert points["queue_balance"].iloc[0] == pytest.approx(8 + np.exp(-3.0) * 2)
    assert points["ar1"].iloc[0] == pytest.approx(8 + rates["ar1"]["A"] ** 3 * 2)

    no_totals = queue_forecast.fit_rates(rows.drop(columns="wait_days_sq_ended"))
    pd.testing.assert_series_equal(no_totals["queue_balance"], no_totals["ar1"])


def test_conformal_widening_reaches_nominal_coverage(small_gbm):
    panel = synthetic_panel(n_days=200, seed=3)
    rows = queue_forecast.build_rows(panel)
    cutoff = date(2024, 5, 15)
    train, cal = queue_forecast._split(rows, cutoff, 40)
    model = queue_forecast.QuantileForecaster.fit(train, {"max_iter": 30}, columns=queue_forecast.LEAN)
    model.calibrate(cal)
    test = rows[(rows["origin"] >= cutoff) & rows["y"].notna()]
    pred = model.predict(test)
    covered = ((test["y"] >= pred["p10"]) & (test["y"] <= pred["p90"])).mean()
    assert covered >= 0.72  # 80% nominal, small sample


def episode(mmsi, state, start, hours, port, **kw):
    start = pd.Timestamp(start)
    return {"mmsi": mmsi, "state": state, "start": start, "end": start + pd.Timedelta(hours=hours),
            "hours": float(hours), "port": port, "port_final": kw.get("port_final", port),
            "vessel_class": "cargo", "length_m": 250, "large": True, "left_censored": kw.get("left", False),
            "right_censored": False}


def test_calls_merge_dock_shifts_and_measure_the_wait_before_the_first_berth():
    ep = pd.DataFrame([
        episode(1, "waiting", "2024-03-01 00:00", 30, "Houston", port_final="Houston"),
        episode(1, "berth", "2024-03-02 08:00", 20, "Houston"),
        episode(1, "berth", "2024-03-03 06:00", 10, "Houston"),  # shifted to another dock: same call
        episode(1, "berth", "2024-03-10 00:00", 12, "Houston"),  # a week later: new call, no wait
        episode(2, "waiting", "2024-03-01 00:00", 40, "Savannah"),  # never berths
        episode(3, "berth", "2024-03-01 00:00", 1, "Savannah", left=True),
    ])
    calls = wait_time.build_calls(ep).sort_values(["mmsi", "arrival"]).reset_index(drop=True)
    assert len(calls) == 4
    first, second = calls.iloc[0], calls.iloc[1]
    assert first["wait_hours"] == 30 and first["waited"] and first["berthed"]
    assert second["wait_hours"] == 0 and not second["waited"]
    assert not calls.iloc[2]["berthed"]
    assert len(wait_time.usable(calls)) == 2



def test_arrivals_are_counted_at_the_port_known_on_arrival():
    days = [date(2024, 3, 1) + timedelta(days=i) for i in range(10)]
    panel = pd.DataFrame([{"port": p, "date": d, "port_code": i, "region_code": 0, "waiting_mean": 1.0,
                           "at_berth_mean": 1.0} for i, p in enumerate(("A", "B")) for d in days])
    ep = pd.DataFrame([
        episode(1, "waiting", "2024-03-02 00:00", 20, "A", port_final="B"),  # waited off A, berthed at B
        episode(1, "berth", "2024-03-02 21:00", 30, "B"),
    ])
    calls = wait_time.build_calls(ep)
    assert calls["port"].tolist() == ["B"] and calls["arrival_port"].tolist() == ["A"]
    ctx = wait_time._daily_port_context(panel, calls).set_index(["port", "date"])
    assert ctx.loc["A", "calls_per_day7"].sum() > 0
    assert ctx.loc["B", "calls_per_day7"].fillna(0).sum() == 0


def test_unconditional_quantiles_of_the_hurdle_mixture():
    cond = np.log1p(np.array([[2, 4, 8, 16, 32, 48]] * 3, dtype=float))  # levels .1 .25 .5 .75 .9 .95
    p = np.array([0.0, 0.3, 1.0])
    med = wait_time.unconditional(p, cond, 0.5)
    assert med[0] == 0 and med[1] == 0  # half the ships do not wait when p < 0.5
    assert med[2] == pytest.approx(8.0)
    p90 = wait_time.unconditional(p, cond, 0.9)
    # p = 0.3: level (0.9 - 0.7) / 0.3 = 0.667, between the 0.5 and 0.75 conditional quantiles
    assert 8 < p90[1] < 16 and p90[2] == pytest.approx(32.0)


def detector_panel() -> pd.DataFrame:
    p = synthetic_panel(n_ports=3, n_days=150, seed=1)
    p.loc[(p["port"] == "P1") & (p["date"] == date(2024, 4, 10)), "waiting_mean"] += 40
    drop = (p["port"] == "P2") & p["date"].between(date(2024, 5, 1), date(2024, 5, 4))
    p.loc[drop, "at_berth_mean"] = 1.0
    return p


def test_detectors_flag_a_spike_and_a_berth_closure_and_ignore_quiet_days():
    p = detector_panel()
    runs = anomaly.runs(anomaly.flags(anomaly.scores(p)))
    surge = runs[(runs["kind"] == "queue_surge") & (runs["port"] == "P1")]
    assert date(2024, 4, 10) in set(surge["date"])
    closure = runs[(runs["kind"] == "berth_activity_drop") & (runs["port"] == "P2")]
    assert len(closure) == 1 and closure.iloc[0]["date"] == date(2024, 5, 1) and closure.iloc[0]["days"] == 4
    # the first 28 days have no baseline, so nothing can be flagged there
    assert (pd.to_datetime(runs["date"]) >= pd.Timestamp("2024-01-29")).all()


def test_event_recall_counts_flags_in_the_window():
    p = detector_panel()
    runs = anomaly.runs(anomaly.flags(anomaly.scores(p)))
    events = [anomaly.Event("closure", date(2024, 5, 1), date(2024, 5, 3), ("P2",), "test"),
              anomaly.Event("nothing happened", date(2024, 3, 1), date(2024, 3, 2), ("P0",), "test")]
    summary, pairs = anomaly.evaluate(runs, p, events)
    combined = summary.set_index("detector").loc["combined"]
    assert combined["event_ports"] == 2 and combined["detected"] >= 1
    assert pairs[(pairs["detector"] == "berth_activity_drop") & (pairs["event"] == "closure")]["detected"].all()


def test_event_scoring_keeps_to_its_period_and_does_not_score_demand_shifts():
    p = detector_panel()
    runs = anomaly.runs(anomaly.flags(anomaly.scores(p)))
    events = [anomaly.Event("closure", date(2024, 5, 1), date(2024, 5, 3), ("P2",), "test", "closure"),
              anomaly.Event("tariff dip", date(2024, 4, 9), date(2024, 4, 12), ("P1",), "test", "demand"),
              anomaly.Event("storm", date(2024, 3, 1), date(2024, 3, 2), ("P0",), "test", "weather")]
    summary, pairs = anomaly.evaluate(runs, p, events, start=date(2024, 4, 1))
    combined = summary.set_index("detector").loc["combined"]
    assert combined["event_ports"] == 1 and combined["detected"] == 1  # the storm is before the period
    assert (combined["recall_lo"], combined["recall_hi"]) == pytest.approx((0.025, 1.0))
    assert set(pairs["event"]) == {"closure"}
    # the spike on 10 April falls in the demand shift's window, so it is not counted as a false alarm
    surge = summary.set_index("detector").loc["queue_surge"]
    assert surge["share_of_runs_in_event_windows"] > 0
    table = anomaly.event_table(pairs)
    assert table.loc[0, "event"] == "closure" and table.loc[0, "detected"] == 1
    assert "berth_activity_drop" in table.loc[0, "detectors"]


def test_gate_serves_the_detectors_only_if_they_catch_more_events_than_the_baseline():
    def pairs(flags: list[bool], rule: list[bool]) -> pd.DataFrame:
        rows = [{"detector": d, "event": f"e{i}", "port": "P", "detected": hit}
                for d, hits in (("combined", flags), ("p95_rule", rule)) for i, hit in enumerate(hits)]
        return pd.DataFrame(rows)

    worse = anomaly.gate(pairs([True] * 3 + [False] * 17, [True] * 15 + [False] * 5))
    assert worse["served"] == "baseline" and worse["baseline_only"] == 12 and worse["detectors_only"] == 0
    better = anomaly.gate(pairs([True] * 15 + [False] * 5, [False] * 20))
    assert better["served"] == "detectors" and better["p_value"] < 0.05
    level = anomaly.gate(pairs([True, False] * 5, [False, True] * 5))  # ahead nowhere: the baseline stays
    assert level["served"] == "baseline"


def test_exact_binomial_interval():
    assert metrics.exact_binomial_ci(0, 10) == pytest.approx((0.0, 1 - 0.025 ** 0.1))
    assert metrics.exact_binomial_ci(10, 10) == pytest.approx((0.025 ** 0.1, 1.0))
    assert metrics.exact_binomial_ci(5, 10) == pytest.approx((0.1871, 0.8129), abs=1e-4)


def test_the_independent_event_table_is_valid(monkeypatch):
    monkeypatch.setattr(anomaly.registry, "load", lambda: pd.DataFrame({"name": list(PORT_STATES)}))
    events = anomaly.independent_events()
    assert len(events) >= 50 and len({e.name for e in events}) == len(events)
    assert all(date(2024, 1, 1) <= e.start <= e.end <= date(2026, 9, 30) for e in events)
    raw = json.loads(anomaly.EVENTS_FILE.read_text())
    assert all(r["evidence"] and any(u.startswith("https://") for u in r["sources"]) for r in raw)
    assert {e.kind for e in events} <= set(anomaly.EVENT_KINDS)


def test_cusum_restarts_after_an_alarm():
    z = np.array([3.0] * 12)
    out = anomaly._cusum(z, np.array(["A"] * 12))
    assert out.max() >= anomaly.CUSUM_H and (out < anomaly.CUSUM_H).sum() > 6
