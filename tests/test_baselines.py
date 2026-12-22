import numpy as np
import pandas as pd
import pytest

from dockwise.evaluation import baselines
from dockwise.evaluation import run as evaluation


def weekday_series(n_days: int) -> np.ndarray:
    """Value equals the day's position in the week, so the right weekday is unmistakable."""
    return (np.arange(n_days) % 7).astype(float)[:, None]


@pytest.mark.parametrize("first_step", [1, 4, 8])
def test_seasonal_naive_returns_the_same_weekday(first_step):
    hist = weekday_series(70)
    steps = np.arange(first_step, first_step + 7)
    expected = ((70 - 1 + steps) % 7).astype(float)
    assert baselines.seasonal_naive(hist, steps)[:, 0].tolist() == expected.tolist()


def test_seasonal_naive_never_reads_past_the_last_observed_day():
    hist = weekday_series(70)
    n = hist.shape[0]
    for step in range(1, 22):
        assert baselines._same_weekday_indices(n, step, 1)[0] <= n - 1


def test_weekday_profile_recovers_a_pure_weekly_pattern():
    hist = weekday_series(400) + 1.0
    steps = np.arange(1, 8)
    expected = ((400 - 1 + steps) % 7) + 1.0
    assert baselines.weekday_profile()(hist, steps)[:, 0] == pytest.approx(expected, rel=0.02)


def test_flat_baselines_have_one_row_per_step():
    hist = np.arange(120, dtype=float).reshape(60, 2)
    steps = np.arange(3, 10)
    assert baselines.persistence(hist, steps).shape == (7, 2)
    assert baselines.rolling_mean(28)(hist, steps)[0].tolist() == hist[-28:].mean(axis=0).tolist()


def test_poisson_interval_covers_at_least_its_nominal_level():
    rng = np.random.default_rng(3)
    rate = np.full(50_000, 4.2)
    low, high = baselines.poisson_interval(rate, 0.8)
    draws = rng.poisson(rate)
    assert ((draws >= low) & (draws <= high)).mean() >= 0.8


def forecast_frame(horizon: int) -> pd.DataFrame:
    """One port and origin: 1 call a day in the first week, 100 a day after it; tiers cut at 5 and 10."""
    h = np.arange(1, horizon + 1)
    y = np.where(h <= 7, 1.0, 100.0)
    return pd.DataFrame({"port": "P", "origin": pd.Timestamp("2025-01-01"), "h": h, "y": y, "scale": 1.0,
                         "yhat_seasonal_naive": y + 1.0, "yhat_weekday_profile": y,
                         "week_low_cut": 5.0, "week_high_cut": 10.0})


def test_the_weekly_tier_and_week_mae_read_the_first_week_of_a_longer_forecast():
    df = forecast_frame(14)
    _, base = evaluation.weekly_tier_table(df, ["seasonal_naive", "weekday_profile"])
    assert base["port_weeks"] == 1 and base["actual_MEDIUM"] == 1.0  # 7 calls in the week, not 707 in 14 days
    point = evaluation.point_table(df, ["seasonal_naive"]).set_index("model")
    assert point.loc["seasonal_naive", "week_MAE"] == pytest.approx(7.0)


def test_a_forecast_shorter_than_a_week_has_no_weekly_tier(monkeypatch):
    with pytest.raises(ValueError, match="at least 7"):
        evaluation.weekly_tier_table(forecast_frame(3), ["seasonal_naive"])
    monkeypatch.setattr(evaluation, "load_matrix", lambda *a, **k: pytest.fail("data read before the check"))
    with pytest.raises(ValueError, match="at least 7"):
        evaluation.backtest(horizon=3)


def test_v2_chokepoint_inputs_stop_at_the_origin():
    from dockwise.evaluation.legacy import V2_CHOKEPOINTS, chokepoint_series
    from dockwise.evaluation.run import _legacy_tasks

    dates = pd.date_range("2026-01-01", periods=30)
    daily = pd.concat([pd.DataFrame({"date": dates, "portname": name, "n_total": np.arange(30.0) + k})
                       for k, name in enumerate((*V2_CHOKEPOINTS, "Dover Strait"))])
    gap = (daily["portname"] == "Suez Canal") & (daily["date"] == dates[3])
    series = chokepoint_series(daily[~gap])
    assert tuple(series) == V2_CHOKEPOINTS
    assert series["Suez Canal"]["n_total"].tolist()[:5] == [0, 1, 2, 0, 4]  # v2 counted a missing day as 0

    wide = pd.DataFrame({"A": np.arange(30.0), "B": np.arange(30.0)}, index=dates)
    for lag in (0, 4):
        tasks = _legacy_tasks(wide, series, [15, 20], 7, lag, 2)
        assert len(tasks) == 4
        for _, origin, seen, values, *_, known in tasks:
            last = pd.Timestamp(origin) - pd.Timedelta(days=lag)
            assert pd.Timestamp(seen[-1]) == last and len(values) == len(seen)
            assert all(s["date"].max() == last for s in known.values())
    with pytest.raises(ValueError, match="Suez Canal"):
        chokepoint_series(daily[daily["portname"] == "Dover Strait"])
