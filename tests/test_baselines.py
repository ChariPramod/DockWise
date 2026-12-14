import numpy as np
import pytest

from dockwise.evaluation import baselines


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
