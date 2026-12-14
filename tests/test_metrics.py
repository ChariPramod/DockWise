import numpy as np
import pytest

from dockwise.evaluation import metrics, tiers


def test_wape_is_total_error_over_total_volume():
    y = np.array([0.0, 2.0, 8.0])
    yhat = np.array([1.0, 2.0, 6.0])
    assert metrics.wape(y, yhat) == pytest.approx(3.0 / 10.0)


def test_wape_undefined_when_nothing_happened():
    assert np.isnan(metrics.wape(np.zeros(3), np.ones(3)))


def test_mase_skips_series_with_no_activity():
    y = np.array([1.0, 5.0])
    yhat = np.array([3.0, 4.0])
    scale = np.array([0.0, 2.0])
    assert metrics.mase(y, yhat, scale) == pytest.approx(0.5)


def test_poisson_noise_floor_matches_simulation():
    rng = np.random.default_rng(0)
    rate = np.full(200_000, 6.5)
    draws = rng.poisson(rate)
    floor_mae, floor_rmse = metrics.poisson_noise_floor(rate)
    assert floor_mae == pytest.approx(np.abs(draws - rate).mean(), rel=0.01)
    assert floor_rmse == pytest.approx(np.sqrt(((draws - rate) ** 2).mean()), rel=0.01)


def test_kappa_is_zero_for_a_constant_prediction_and_one_for_a_perfect_one():
    actual = np.array([0, 1, 1, 1, 2, 1, 0, 2])
    assert metrics.cohen_kappa(actual, np.ones_like(actual)) == pytest.approx(0.0)
    assert metrics.cohen_kappa(actual, actual) == pytest.approx(1.0)


def test_quadratic_kappa_punishes_low_high_confusion_more():
    actual = np.array([0, 0, 2, 2, 1, 1])
    near_miss = np.array([1, 0, 2, 1, 1, 1])
    far_miss = np.array([2, 0, 2, 0, 1, 1])
    assert metrics.cohen_kappa(actual, far_miss, quadratic=True) < metrics.cohen_kappa(
        actual, near_miss, quadratic=True
    )


def test_cluster_bootstrap_interval_brackets_the_statistic():
    rng = np.random.default_rng(1)
    clusters = np.repeat(np.arange(40), 7)
    values = rng.normal(2.0, 1.0, clusters.size)
    low, high = metrics.cluster_bootstrap_ci(values, clusters, np.mean, n_boot=300)
    assert low < values.mean() < high


def test_v2_tier_boundaries():
    # score = (z + 3) / 6 * 100, so z = -1 -> 33.3 (MEDIUM) and z = 1.02 -> 67 (HIGH)
    expected, std = np.array([10.0]), np.array([2.0])
    assert tiers.v2_tier(np.array([7.9]), expected, std)[0] == tiers.LOW
    assert tiers.v2_tier(np.array([10.0]), expected, std)[0] == tiers.MEDIUM
    assert tiers.v2_tier(np.array([12.1]), expected, std)[0] == tiers.HIGH


def test_quantile_tier_uses_frozen_cuts():
    out = tiers.quantile_tier(np.array([3.0, 5.0, 9.0]), np.array([4.0] * 3), np.array([8.0] * 3))
    assert out.tolist() == [tiers.LOW, tiers.MEDIUM, tiers.HIGH]
