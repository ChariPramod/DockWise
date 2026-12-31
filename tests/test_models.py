"""Model pipelines on small synthetic data: no leakage, the gate, calls, mixtures, detectors."""

import importlib.util
import json
import re
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from dockwise.evaluation import metrics
from dockwise.models import anomaly, common, features, queue_forecast, wait_time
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


class FixedQuantile:
    def __init__(self, value: float):
        self.value = value

    def predict(self, x):
        return np.full(len(x), self.value)


def fixed_forecaster(log_quantiles: tuple[float, float, float], widen: float) -> queue_forecast.QuantileForecaster:
    models = {q: FixedQuantile(v) for q, v in zip(queue_forecast.QUANTILES, log_quantiles, strict=True)}
    return queue_forecast.QuantileForecaster(models=models, widen={1: widen}, columns=("wait_lag0",), anchor=None)


def test_a_narrowing_conformal_step_never_inverts_the_quantiles():
    rows = pd.DataFrame({"wait_lag0": [3.0], "horizon": [1]})
    # the calibration window held more than 80%, so the interval narrows, here past the median
    pred = fixed_forecaster((np.log1p(2.0), np.log1p(3.0), np.log1p(4.0)), widen=-1.0).predict(rows)
    assert pred.loc[0, ["p10", "p50", "p90"]].tolist() == pytest.approx([3.0, 3.0, 3.0])


def test_quantiles_a_hair_above_zero_ships_are_zero():
    rows = pd.DataFrame({"wait_lag0": [0.0], "horizon": [1]})
    pred = fixed_forecaster((1e-10, np.log1p(1.0), np.log1p(2.0)), widen=0.0).predict(rows)
    assert pred.loc[0, "p10"] == 0.0 and pred.loc[0, "raw_p10"] == 0.0  # an empty queue is inside
    lo, _ = queue_forecast.baseline_interval(pd.Series([0.0]), pd.Series([1]), {("ar1", 1): (1e-9, 0.5)}, "ar1")
    assert lo[0] == 0.0


def test_an_unmeasured_day_is_not_a_forecast_origin(small_gbm):
    panel = synthetic_panel(n_ports=4, n_days=200, seed=5)
    for port, first in (("P1", date(2024, 4, 1)), ("P2", date(2024, 6, 10))):  # in training, and in the test
        gap = (panel["port"] == port) & panel["date"].between(first, first + timedelta(days=2))
        panel.loc[gap, ["waiting_mean", "at_berth_mean"]] = np.nan
    rows = queue_forecast.build_rows(panel)
    assert rows["wait_lag0"].notna().all()
    bt, _, _ = queue_forecast.backtest(panel, candidate="lean_regularised")
    assert not ((bt["port"] == "P2") & bt["origin"].between(date(2024, 6, 10), date(2024, 6, 12))).any()
    assert bt[["y", "p10", "p50", "p90", *queue_forecast.BASELINES]].notna().all().all()


def gate_backtest(leak_error: float = 0.5) -> pd.DataFrame:
    """Four 10-day refit windows at 3 small ports, 1 and 2 days ahead. The model's median is 0.5
    ships off and every baseline's 1 ship off, except on the forecasts issued in the first three
    windows for a day in the fourth, where the model is `leak_error` off."""
    start = date(2025, 7, 1)
    cutoffs = [start + timedelta(days=10 * k) for k in range(4)]
    bt = pd.DataFrame([{"port": port, "origin": start + timedelta(days=k), "horizon": h,
                        "target_date": start + timedelta(days=k + h), "cutoff": cutoffs[k // 10],
                        "y": 4.0 + k % 3, "normal_p50": 1.0}
                       for k in range(40) for port in ("A", "B", "C") for h in (1, 2)])
    leaky = (bt["cutoff"] < cutoffs[3]) & (bt["target_date"] >= cutoffs[3])
    bt["p50"] = bt["y"] + np.where(leaky, leak_error, 0.5)
    bt["p10"], bt["p90"] = bt["p50"] - 1.0, bt["p50"] + 1.0
    bt["raw_p10"], bt["raw_p90"] = bt["p10"], bt["p90"]
    for name in queue_forecast.BASELINES:
        bt[name] = bt["y"] + 1.0
        bt[f"{name}_lo"], bt[f"{name}_hi"] = bt[name] - 2.0, bt[name] + 2.0
    return bt


def test_queue_intervals_resample_blocks_of_consecutive_origins(monkeypatch):
    seen = []

    def record(values, clusters, statistic, *, block, n_boot):
        seen.append((block, clusters.dtype.kind))
        return 0.1, 0.2

    monkeypatch.setattr(metrics, "block_bootstrap_ci", record)
    monkeypatch.setattr(metrics, "cluster_bootstrap_ci", lambda *a, **k: pytest.fail("origins resampled one by one"))
    bt = gate_backtest()
    queue_forecast.score(bt, n_boot=5)
    queue_forecast.decide(bt, n_boot=5)
    queue_forecast.served_score(bt, n_boot=5)
    assert len(seen) >= 6 and set(seen) == {(queue_forecast.BOOT_BLOCK_DAYS, "M")}
    assert queue_forecast.BOOT_BLOCK_DAYS == 2 * max(queue_forecast.HORIZONS) == 28


def test_the_early_gate_sees_no_forecast_for_a_day_it_is_scored_on(monkeypatch):
    def point(values, clusters, statistic, **kwargs):  # an interval of the point skill: the decision is exact
        return statistic(values), statistic(values)

    monkeypatch.setattr(metrics, "block_bootstrap_ci", point, raising=False)
    monkeypatch.setattr(metrics, "cluster_bootstrap_ci", point)
    # three forecasts per port and horizon target the scored window; counted, the model would lose there
    honest, period = queue_forecast.served_score(gate_backtest(leak_error=100.0), n_boot=5)
    assert honest.set_index("horizon")["mae_served"].tolist() == pytest.approx([0.5, 0.5])
    assert period["decided_on_targets"] == ["2025-07-02", "2025-07-30"]


def test_serving_accuracy_describes_the_served_method_on_the_later_windows():
    small = queue_forecast.SIZE_GROUPS[0]
    decisions = pd.DataFrame([{"horizon": 1, "group": small, "median": "ar1", "interval": "model"},
                              {"horizon": 2, "group": small, "median": "model", "interval": "model"}])
    decisions["label"] = [queue_forecast.label(m, i)
                          for m, i in zip(decisions["median"], decisions["interval"], strict=True)]
    acc = queue_forecast.serving_accuracy(gate_backtest(), decisions)
    assert list(acc) == [small] and sorted(acc[small]) == ["1", "2"]
    one, two = acc[small]["1"], acc[small]["2"]
    assert set(one) == {"median", "interval", "mae", "mae_ar1", "skill_vs_ar1", "coverage", "n", "scored_on"}
    assert (one["median"], one["interval"], one["n"]) == ("ar1", "model", 30)  # the last window only
    assert (one["mae"], one["mae_ar1"], one["skill_vs_ar1"], one["coverage"]) == pytest.approx((1.0, 1.0, 0.0, 1.0))
    assert one["scored_on"] == "2025-08-01 to 2025-08-10"
    assert (two["median"], two["interval"], two["scored_on"]) == ("model", "model", "2025-08-02 to 2025-08-11")
    assert (two["mae"], two["mae_ar1"], two["skill_vs_ar1"]) == pytest.approx((0.5, 1.0, 0.5))


def test_the_module_docstring_states_the_gate_the_code_applies():
    doc = queue_forecast.__doc__
    for part in ("per horizon and port-size group", "LARGE_QUEUE_SHIPS", "GATE_MIN_PORTS", "hybrid",
                 "DECIDE_ON_REFITS", "serving_accuracy", "BOOT_BLOCK_DAYS"):
        assert part in doc, part


def test_ports_are_chosen_on_the_development_year_where_the_archive_counts_them(monkeypatch):
    days = [date(2024, 1, 1) + timedelta(days=i) for i in range(547)]  # 2024, then half of 2025
    present = {"Steady": (2.0, 2.0), "LateRiser": (0.4, 3.0), "Fader": (1.2, 0.0), "Uncovered": (np.nan, 5.0)}
    rows = []
    for port, (in_2024, later) in present.items():
        for d in days:
            v = np.nan if d == date(2024, 6, 1) else (in_2024 if d.year == 2024 else later)  # 1 June: no port counted
            rows.append({"port": port, "date": d, "waiting_mean": v / 2, "at_berth_mean": v / 2})
    monkeypatch.setattr(common.registry, "load", lambda: pd.DataFrame({"name": list(present), "region": "Gulf"}))
    panel = common.daily_panel(pd.DataFrame(rows))
    assert sorted(panel["port"].unique()) == ["Fader", "Steady"] and len(panel) == 2 * len(days)
    card = common.panel_card(panel)
    assert card["ports_chosen_on"] == [date(2024, 1, 1), date(2024, 12, 31)]
    assert "2024-01-01 to 2024-12-31" in card["port_rule"] and card["modelled_ports"] == ["Fader", "Steady"]


@pytest.mark.parametrize("first_length, second_length, intervening, gap_offsets", [
    (121, 120, [], [121]),
    (120, 121, [], [120]),
    (120, 120, [], [120]),
    (120, 121, [122], [120, 121, 123]),
])
def test_panel_warns_about_discarded_long_run(monkeypatch, caplog, first_length, second_length,
                                             intervening, gap_offsets):
    start = date(2024, 1, 1)

    def day(i):
        return start + timedelta(days=i)

    second_start = max(gap_offsets) + 1
    first = list(range(first_length))
    second = list(range(second_start, second_start + second_length))
    rows = [{"port": "P", "date": day(i), "waiting_mean": float(i + 2), "at_berth_mean": 1.0}
            for i in reversed(first + intervening + second)]
    labels = pd.DataFrame(rows)
    monkeypatch.setattr(common.registry, "load", lambda: pd.DataFrame({"name": ["P"], "region": "Gulf"}))
    kept, discarded = (first, second) if first_length >= second_length else (second, first)
    expected = common.daily_panel(labels[labels["date"].isin([day(i) for i in kept])])
    caplog.clear()
    actual = common.daily_panel(labels)
    pd.testing.assert_frame_equal(actual, expected)
    warnings = [r.message for r in caplog.records if r.name == common.__name__]
    assert len(warnings) == 1
    for i in [discarded[0], discarded[-1], *gap_offsets]:
        assert str(day(i)) in warnings[0]
    for i in intervening:
        assert str(day(i)) not in warnings[0]


@pytest.mark.parametrize("samples", [[], [0, 7, 14]])
def test_panel_does_not_warn_for_isolated_sample_days(monkeypatch, caplog, samples):
    start = date(2024, 1, 1)
    daily = list(range(30, 30 + common.MIN_RUN_DAYS))
    labels = pd.DataFrame([{"port": "P", "date": start + timedelta(days=i),
                            "waiting_mean": 2.0, "at_berth_mean": 1.0}
                           for i in samples + daily])
    monkeypatch.setattr(common.registry, "load", lambda: pd.DataFrame({"name": ["P"], "region": "Gulf"}))
    panel = common.daily_panel(labels)
    assert list(panel["date"]) == [start + timedelta(days=i) for i in daily]
    assert not [r for r in caplog.records if r.name == common.__name__]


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


def two_port_panel() -> pd.DataFrame:
    days = [date(2024, 3, 1) + timedelta(days=i) for i in range(10)]
    return pd.DataFrame([{"port": p, "date": d, "port_code": i, "region_code": 0, "waiting_mean": 1.0,
                          "at_berth_mean": 1.0} for i, p in enumerate(("A", "B")) for d in days])


def test_a_call_with_no_port_known_on_arrival_is_counted_nowhere_and_left_out():
    panel = two_port_panel()
    ep = pd.DataFrame([
        episode(1, "waiting", "2024-03-02 00:00", 20, None, port_final="B"),  # no port attributed while waiting
        episode(1, "berth", "2024-03-02 21:00", 30, "B"),
        episode(2, "waiting", "2024-03-03 00:00", 10, "A"),
        episode(2, "berth", "2024-03-03 11:00", 30, "A"),
    ])
    calls = wait_time.build_calls(ep).set_index("mmsi")
    assert calls.loc[1, "port"] == "B" and pd.isna(calls.loc[1, "arrival_port"])  # not the berth's port
    assert calls.loc[2, "arrival_port"] == "A"
    ctx = wait_time._daily_port_context(panel, calls.reset_index()).set_index(["port", "date"])
    assert ctx.loc["B", "calls_per_day7"].fillna(0).sum() == 0
    out, _ = wait_time.prepare(panel, ep)
    assert out["mmsi"].tolist() == [2] and out.attrs["no_arrival_port"] == 1


def test_a_wait_over_30_days_is_capped_not_left_out():
    # leaving the ship out would use the future: on the day it arrives nobody knows it will lie idle
    ep = pd.DataFrame([
        episode(1, "waiting", "2024-03-02 00:00", 24 * 31, "A"),  # at anchor for a month
        episode(1, "berth", "2024-04-02 01:00", 30, "A"),
        episode(2, "waiting", "2024-03-03 00:00", 10, "A"),
        episode(2, "berth", "2024-03-03 11:00", 30, "A"),
    ])
    calls = wait_time.build_calls(ep).set_index("mmsi")
    assert calls["wait_hours"].to_dict() == {1: 720.0, 2: 10.0} and calls.loc[1, "raw_wait_hours"] == 744.0
    out, _ = wait_time.prepare(two_port_panel(), ep)
    assert sorted(out["mmsi"]) == [1, 2] and out.attrs["capped"] == 1


def test_wait_time_intervals_resample_blocks_of_arrival_days(monkeypatch):
    seen = []

    def record(values, clusters, statistic, *, block, n_boot):
        seen.append(block)
        return 0.0, 0.0

    monkeypatch.setattr(metrics, "block_bootstrap_ci", record)
    wait_time._paired_ci(np.ones(4), np.ones(4), np.array([date(2025, 7, 1)] * 4), 5)
    assert seen == [wait_time.BOOT_BLOCK_DAYS] == [28]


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
    assert surge["share_of_episodes_in_event_windows"] > 0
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


def test_the_detectors_start_after_28_measured_days_and_a_missing_day_blinds_them_that_day_only():
    p = synthetic_panel(n_ports=1, n_days=120, seed=2)
    p.loc[p["date"] == date(2024, 3, 1), ["waiting_mean", "at_berth_mean"]] = np.nan
    s = anomaly.scores(p)
    blind = {date(2024, 1, 1) + timedelta(days=i) for i in range(28)} | {date(2024, 3, 1)}
    assert set(s.loc[s["z"].isna(), "date"]) == blind
    assert set(s.loc[s["berth_z"].isna(), "date"]) == blind


def test_a_berth_drop_is_raised_on_its_second_day_and_its_delay_counts_from_then():
    p = detector_panel()
    runs = anomaly.runs(anomaly.flags(anomaly.scores(p)))
    closure = runs[(runs["kind"] == "berth_activity_drop") & (runs["port"] == "P2")].iloc[0]
    assert closure["date"] == date(2024, 5, 1) and closure["raised_date"] == date(2024, 5, 2)
    others = runs[runs["kind"] != "berth_activity_drop"]
    assert (others["raised_date"] == others["date"]).all()
    events = [anomaly.Event("closure", date(2024, 5, 1), date(2024, 5, 3), ("P2",), "test")]
    _, pairs = anomaly.evaluate(runs, p, events)
    assert pairs.set_index("detector").loc["berth_activity_drop", "delay_days"] == 1


def test_a_run_records_the_day_its_values_come_from():
    p = synthetic_panel(n_ports=3, n_days=150, seed=1)
    at = p["port"] == "P1"
    for day, extra in ((date(2024, 4, 10), 20.0), (date(2024, 4, 11), 40.0), (date(2024, 4, 12), 20.0)):
        p.loc[at & (p["date"] == day), "waiting_mean"] += extra
    runs = anomaly.runs(anomaly.flags(anomaly.scores(p)))
    surge = runs[(runs["kind"] == "queue_surge") & (runs["port"] == "P1")].set_index("date").loc[date(2024, 4, 10)]
    assert surge["end_date"] >= date(2024, 4, 12) and surge["peak_date"] == date(2024, 4, 11)
    assert surge["observed"] == pytest.approx(p.loc[at & (p["date"] == date(2024, 4, 11)), "waiting_mean"].iloc[0])


def flag_run(kind: str, first: date, last: date, port: str = "P0", score: float = 5.0) -> dict:
    need = anomaly.MIN_RUN_DAYS.get(kind, 1)
    return {"port": port, "date": first, "end_date": last, "kind": kind, "days": (last - first).days + 1,
            "peak_date": first, "raised_date": first + timedelta(days=need - 1), "score": score,
            "observed": 1.0, "expected": 0.0}


def test_alert_episodes_count_every_detector_and_the_baseline_the_same_way():
    d = date(2024, 5, 1)
    runs = pd.DataFrame([
        flag_run("queue_surge", d, d),
        flag_run("sustained_build_up", d, d + timedelta(days=2)),  # the same days, from another detector
        flag_run("berth_activity_drop", d + timedelta(days=3), d + timedelta(days=4)),  # the day after
        flag_run("queue_surge", d + timedelta(days=8), d + timedelta(days=8)),  # 3 quiet days on: same episode
        flag_run("queue_surge", d + timedelta(days=30), d + timedelta(days=30)),
        flag_run("p95_rule", d, d + timedelta(days=1)),
        flag_run("p95_rule", d + timedelta(days=5), d + timedelta(days=5)),  # 3 quiet days on: same episode
    ])
    flags = anomaly.alert_episodes(runs[runs["kind"].isin(anomaly.KINDS)])
    assert flags[["date", "end_date", "days", "runs"]].to_numpy().tolist() == [
        [d, d + timedelta(days=8), 6, 4], [d + timedelta(days=30), d + timedelta(days=30), 1, 1]]
    panel = pd.DataFrame({"port": "P0", "date": [date(2024, 1, 1) + timedelta(days=i) for i in range(366)]})
    storm = anomaly.Event("storm", d + timedelta(days=29), d + timedelta(days=31), ("P0",), "test", "weather")
    summary, pairs = anomaly.evaluate(runs, panel, [storm])
    s = summary.set_index("detector")
    assert s.loc["combined", ["runs", "episodes"]].tolist() == [3, 2]  # the four kinds' days counted once
    assert s.loc["queue_surge", ["runs", "episodes"]].tolist() == [3, 3]  # 7 quiet days apart: two episodes
    assert s.loc["p95_rule", ["runs", "episodes"]].tolist() == [2, 1]
    assert s.loc["combined", "episodes_per_port_year_outside_events"] == pytest.approx(365.25 / 366)
    assert s.loc["combined", "share_of_episodes_in_event_windows"] == pytest.approx(0.5)
    # detection is by run, as before, so the gate's event-port pairs do not change
    detected = pairs.set_index("detector")["detected"]
    assert detected[["combined", "queue_surge", "p95_rule"]].tolist() == [True, True, False]


def exp05_script():
    path = Path(__file__).resolve().parents[1] / "docs" / "experiments" / "scripts" / "exp05_breakdown.py"
    spec = importlib.util.spec_from_file_location("exp05_breakdown", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_the_exp05_supplement_lists_its_views_and_counts_a_strict_start():
    exp05 = exp05_script()
    assert re.findall(r"^(\d+)\. ", exp05.__doc__, flags=re.M) == [str(i) for i in range(1, 10)]
    assert "nine views" in exp05.__doc__
    d = date(2025, 3, 10)
    pairs = pd.DataFrame({"event": ["storm", "storm", "fog"], "port": ["P0", "P1", "P0"],
                          "start": [d, d, d + timedelta(days=40)], "end": [d, d, d + timedelta(days=40)]})
    runs = pd.DataFrame([flag_run("queue_surge", d - timedelta(days=10), d + timedelta(days=1)),  # on before
                         flag_run("p95_rule", d + timedelta(days=1), d + timedelta(days=1), port="P1")])
    flags = exp05.detector_runs(runs, "combined")
    assert exp05.detected(pairs, flags).tolist() == [True, False, False]
    assert exp05.detected(pairs, flags, strict=True).tolist() == [False, False, False]
    rule = exp05.detected(pairs, exp05.detector_runs(runs, "p95_rule"), strict=True)
    assert rule.tolist() == [False, True, False]
    assert exp05.paired(exp05.detected(pairs, flags), rule) == {"both": 0, "first_only": 1, "second_only": 1,
                                                                "neither": 1, "p_value": 1.0}
    assert exp05.by_event(pairs, rule) == (1, 2)  # events with any port flagged, events scored


def test_the_exp05_agreed_rule_keeps_only_runs_that_share_a_day_with_a_detector():
    exp05 = exp05_script()
    d = date(2025, 3, 10)
    runs = pd.DataFrame([
        flag_run("queue_surge", d, d + timedelta(days=2)),
        flag_run("berth_activity_drop", d + timedelta(days=1), d + timedelta(days=1)),  # a second match: kept once
        flag_run("p95_rule", d + timedelta(days=1), d + timedelta(days=4)),  # overlaps
        flag_run("p95_rule", d + timedelta(days=5), d + timedelta(days=5)),  # same port, other days
        flag_run("p95_rule", d, d, port="P1"),  # same day, other port
    ])
    kept = exp05.agreed(runs)
    assert kept[["port", "kind", "date"]].values.tolist() == [["P0", "p95_rule", d + timedelta(days=1)]]


def test_the_exp05_rule_cut_keeps_its_strongest_episodes_down_to_the_detectors_volume():
    exp05 = exp05_script()
    d = date(2025, 3, 1)
    runs = pd.DataFrame([
        flag_run("queue_surge", d, d), flag_run("sustained_build_up", d, d + timedelta(days=1)),  # one episode
        flag_run("p95_rule", d, d, score=1.0),
        flag_run("p95_rule", d + timedelta(days=3), d + timedelta(days=3), score=9.0),  # same episode: 9
        flag_run("p95_rule", d + timedelta(days=40), d + timedelta(days=40), score=3.0),
        flag_run("p95_rule", date(2024, 12, 1), date(2024, 12, 1), score=0.5),  # before the period: kept
    ])
    kept, volume, total = exp05.cut_to_volume(runs, date(2025, 1, 1), date(2025, 12, 31))
    assert (volume, total) == (1, 2)
    assert sorted(kept["date"]) == [date(2024, 12, 1), d, d + timedelta(days=3)]
    events = pd.DataFrame({"period": ["2024", "2024", "2024", "2024", "test"],
                           "event": ["Hurricane Beryl (Texas)", "ILA East and Gulf Coast strike",
                                     "Francis Scott Key Bridge collapse - restricted channel",
                                     "Philadelphia fog", "Hurricane Milton"]})
    assert exp05.big_2024(events)["event"].tolist() == events["event"].tolist()[:3]


def test_compare_lists_only_the_numbers_that_moved(tmp_path):
    from dockwise.models import compare

    card = {"trained_at": "2026-12-22", "scores": {"model": {"brier": 0.1712}, "rows": [10, 20]}, "gate": {"passed": True}}
    for folder, changed in (("reference", card), ("models", {**card, "trained_at": "2027-01-01"})):
        (tmp_path / folder / "wait_time").mkdir(parents=True)
        (tmp_path / folder / "wait_time" / "card.json").write_text(json.dumps(changed))
    (tmp_path / "reference" / "anomaly").mkdir()
    (tmp_path / "reference" / "anomaly" / "card.json").write_text("{}")
    result = compare.compare(tmp_path / "models", tmp_path / "reference")
    assert result["anomaly"] is None  # not run
    assert result["wait_time"].empty

    moved = compare.differences(card, {**card, "scores": {"model": {"brier": 0.1650, "extra": 1.0}, "rows": [10, 20]}})
    assert moved["number"].tolist() == ["scores.model.brier", "scores.model.extra"]
    with pytest.raises(FileNotFoundError, match="data-pack"):
        compare.compare(tmp_path / "models", tmp_path / "empty")
