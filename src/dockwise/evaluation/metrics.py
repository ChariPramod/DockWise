"""Forecast metrics for count data, intervals and ordinal tiers.

Deliberately absent: MAPE and SMAPE. The median US port in PortWatch has 0.6
calls a day and zero calls on half its days, so percentage errors are either
undefined or reward forecasting exactly zero.
"""

from __future__ import annotations

import numpy as np

TIERS = ("LOW", "MEDIUM", "HIGH")
# Bounds computed in floating point land a hair off the value they meant (an expm1 of
# 1e-10 instead of 0, say); far below one ship-hour, so a value this close is inside.
COVERAGE_TOL = 1e-6


def mae(y: np.ndarray, yhat: np.ndarray) -> float:
    return float(np.mean(np.abs(y - yhat)))


def rmse(y: np.ndarray, yhat: np.ndarray) -> float:
    return float(np.sqrt(np.mean((y - yhat) ** 2)))


def wape(y: np.ndarray, yhat: np.ndarray) -> float:
    """Weighted absolute percentage error: total absolute error over total volume."""
    denom = float(np.sum(np.abs(y)))
    return float(np.sum(np.abs(y - yhat)) / denom) if denom > 0 else float("nan")


def mase(y: np.ndarray, yhat: np.ndarray, scale: np.ndarray) -> float:
    """Mean absolute scaled error. `scale` is the in-sample seasonal-naive MAE per row.

    Below 1 beats "same weekday last week" on that series; above 1 loses to it.
    Rows whose scale is zero (a port with no activity in the window) are skipped.
    """
    ok = scale > 0
    if not ok.any():
        return float("nan")
    return float(np.mean(np.abs(y[ok] - yhat[ok]) / scale[ok]))


def pinball(y: np.ndarray, q_pred: np.ndarray, q: float) -> float:
    """Quantile loss. Averaged over several q it approximates CRPS."""
    diff = y - q_pred
    return float(np.mean(np.maximum(q * diff, (q - 1) * diff)))


def coverage(y: np.ndarray, lower: np.ndarray, upper: np.ndarray, tol: float = COVERAGE_TOL) -> float:
    """Share of values inside [lower, upper], counting a value within `tol` of a bound as inside."""
    y, lower, upper = (np.asarray(v, dtype=float) for v in (y, lower, upper))
    return float(np.mean((y >= lower - tol) & (y <= upper + tol)))


def poisson_noise_floor(rate: np.ndarray) -> tuple[float, float]:
    """Irreducible daily error if arrivals were Poisson with a perfectly known rate.

    Returns (MAE, RMSE). No forecaster of independent Poisson counts can average
    below this, which makes it the yardstick for "is there any signal left?".
    """
    rate = np.asarray(rate, dtype=float)
    rate = rate[rate > 0]
    if rate.size == 0:
        return float("nan"), float("nan")
    from scipy.stats import poisson

    floor = np.floor(rate)
    # Mean absolute deviation of Poisson(lam) about its mean: 2*lam*pmf(floor(lam); lam)
    mad = 2.0 * rate * poisson.pmf(floor, rate)
    return float(np.mean(mad)), float(np.sqrt(np.mean(rate)))


def confusion(actual: np.ndarray, predicted: np.ndarray, k: int = 3) -> np.ndarray:
    """k x k matrix, rows = actual class, columns = predicted class."""
    matrix = np.zeros((k, k), dtype=int)
    np.add.at(matrix, (actual.astype(int), predicted.astype(int)), 1)
    return matrix


def cohen_kappa(actual: np.ndarray, predicted: np.ndarray, k: int = 3, quadratic: bool = False) -> float:
    """Agreement beyond chance. With `quadratic`, LOW-vs-HIGH costs more than LOW-vs-MEDIUM."""
    observed = confusion(actual, predicted, k).astype(float)
    n = observed.sum()
    if n == 0:
        return float("nan")
    expected = np.outer(observed.sum(axis=1), observed.sum(axis=0)) / n
    if quadratic:
        idx = np.arange(k)
        weights = ((idx[:, None] - idx[None, :]) ** 2) / float((k - 1) ** 2)
    else:
        weights = 1.0 - np.eye(k)
    denom = float((weights * expected).sum())
    if denom == 0:
        return float("nan")
    return float(1.0 - (weights * observed).sum() / denom)


def exact_binomial_ci(k: int, n: int, alpha: float = 0.05) -> tuple[float, float]:
    """Clopper-Pearson interval for a share of k in n: exact, so it holds at the
    small counts of event recall (a share of 0 or 1 still gets a proper interval)."""
    if n <= 0:
        return float("nan"), float("nan")
    from scipy.stats import beta

    lower = 0.0 if k <= 0 else float(beta.ppf(alpha / 2, k, n - k + 1))
    upper = 1.0 if k >= n else float(beta.ppf(1 - alpha / 2, k + 1, n - k))
    return lower, upper


def cluster_bootstrap_ci(
    values: np.ndarray,
    clusters: np.ndarray,
    statistic,
    *,
    n_boot: int = 1000,
    alpha: float = 0.05,
    seed: int = 7,
) -> tuple[float, float]:
    """Percentile CI that resamples whole clusters (forecast origins), not rows.

    Seven consecutive days from one origin share a fit and a level error; treating
    them as independent, as v2 did, makes intervals far too narrow.
    """
    rng = np.random.default_rng(seed)
    unique, inverse = np.unique(clusters, return_inverse=True)
    groups = [np.flatnonzero(inverse == i) for i in range(len(unique))]
    stats = np.empty(n_boot)
    for b in range(n_boot):
        pick = rng.integers(0, len(groups), len(groups))
        idx = np.concatenate([groups[i] for i in pick])
        stats[b] = statistic(values[idx])
    return float(np.quantile(stats, alpha / 2)), float(np.quantile(stats, 1 - alpha / 2))


def block_bootstrap_ci(
    values: np.ndarray,
    clusters: np.ndarray,
    statistic,
    *,
    block: int,
    n_boot: int = 1000,
    alpha: float = 0.05,
    seed: int = 7,
) -> tuple[float, float]:
    """Percentile CI from a circular block bootstrap over consecutive clusters (days).

    The clusters (forecast origins, arrival days) are sorted, so dates run in time
    order, and drawn in blocks of `block` consecutive clusters, wrapping from the
    last back to the first (Politis and Romano's circular blocks, so every day is
    equally likely to be drawn), until the resample has as many clusters as the
    data. Every row of a drawn cluster comes with it. Losses on neighbouring days
    are correlated: forecasts issued a few days apart share target days and the
    same queue spell. Resampling days one at a time (`cluster_bootstrap_ci`, which
    this equals with block = 1) treats them as independent and makes intervals too
    narrow. A block longer than the data is cut to the data's length.
    """
    rng = np.random.default_rng(seed)
    unique, inverse = np.unique(clusters, return_inverse=True)
    n = len(unique)
    order = np.argsort(inverse, kind="stable")  # rows grouped by cluster, in cluster order
    counts = np.bincount(inverse, minlength=n)
    first = np.cumsum(counts) - counts  # where each cluster's rows start in `order`
    length = max(1, min(int(block), n))
    n_blocks = -(-n // length)
    stats = np.empty(n_boot)
    for b in range(n_boot):
        starts = rng.integers(0, n, n_blocks)
        pick = ((starts[:, None] + np.arange(length)[None, :]) % n).ravel()[:n]
        sizes = counts[pick]
        shift = np.repeat(first[pick] - (np.cumsum(sizes) - sizes), sizes)
        idx = order[shift + np.arange(int(sizes.sum()))]
        stats[b] = statistic(values[idx])
    return float(np.quantile(stats, alpha / 2)), float(np.quantile(stats, 1 - alpha / 2))
