"""Naive forecasters. A model that cannot beat these has no skill worth shipping.

Every function takes `hist`, an array of shape (n_days, n_series) ending at the
last OBSERVED day, and `steps`, the offsets (in days after that last observed
day) to forecast. With a publication lag the first step is lag + 1, not 1.
All return an array of shape (len(steps), n_series).
"""

from __future__ import annotations

from collections.abc import Callable

import numpy as np

Baseline = Callable[[np.ndarray, np.ndarray], np.ndarray]


def persistence(hist: np.ndarray, steps: np.ndarray) -> np.ndarray:
    """Tomorrow equals the last observed day."""
    return np.repeat(hist[-1][None, :], len(steps), axis=0)


def _same_weekday_indices(n: int, step: int, k: int) -> np.ndarray:
    """Indices of the k most recent observed days sharing the target's weekday."""
    weeks_back = -(-step // 7)  # ceil(step / 7)
    first = n - 1 + step - 7 * weeks_back
    return first - 7 * np.arange(k)


def seasonal_naive(hist: np.ndarray, steps: np.ndarray) -> np.ndarray:
    """Same weekday in the most recent observed week."""
    n = hist.shape[0]
    return np.stack([hist[_same_weekday_indices(n, int(s), 1)[0]] for s in steps])


def weekday_mean(k: int) -> Baseline:
    """Mean of the last k observed days that share the target's weekday."""

    def forecast(hist: np.ndarray, steps: np.ndarray) -> np.ndarray:
        n = hist.shape[0]
        return np.stack([hist[_same_weekday_indices(n, int(s), k)].mean(axis=0) for s in steps])

    forecast.__name__ = f"weekday_mean_{k}"
    return forecast


def rolling_mean(window: int) -> Baseline:
    """Flat forecast at the mean of the last `window` observed days."""

    def forecast(hist: np.ndarray, steps: np.ndarray) -> np.ndarray:
        level = hist[-window:].mean(axis=0)
        return np.repeat(level[None, :], len(steps), axis=0)

    forecast.__name__ = f"mean_{window}"
    return forecast


def weekday_profile(window: int = 364, level_window: int = 28) -> Baseline:
    """Recent level times a weekday shape learned over a longer window.

    The level adapts quickly (28 days); the weekday multipliers are estimated
    on a year, where there is enough data to see them at small ports.
    """

    def forecast(hist: np.ndarray, steps: np.ndarray) -> np.ndarray:
        n = hist.shape[0]
        long = hist[-window:]
        overall = long.mean(axis=0)
        level = hist[-level_window:].mean(axis=0)
        out = np.empty((len(steps), hist.shape[1]))
        for i, s in enumerate(steps):
            idx = _same_weekday_indices(n, int(s), window // 7)
            idx = idx[idx >= n - window]
            weekday_avg = hist[idx].mean(axis=0)
            shape = np.divide(weekday_avg, overall, out=np.ones_like(overall), where=overall > 0)
            out[i] = level * shape
        return out

    forecast.__name__ = "weekday_profile"
    return forecast


BASELINES: dict[str, Baseline] = {
    "persistence": persistence,
    "seasonal_naive": seasonal_naive,
    "weekday_mean_8": weekday_mean(8),
    "mean_28": rolling_mean(28),
    "mean_90": rolling_mean(90),
    "weekday_profile": weekday_profile(),
}


def poisson_interval(rate: np.ndarray, level: float) -> tuple[np.ndarray, np.ndarray]:
    """Central prediction interval for a Poisson count with the given rate."""
    from scipy.stats import poisson

    tail = (1.0 - level) / 2.0
    rate = np.maximum(np.asarray(rate, dtype=float), 1e-9)
    return poisson.ppf(tail, rate), poisson.ppf(1.0 - tail, rate)


def seasonal_naive_scale(hist: np.ndarray, window: int = 365) -> np.ndarray:
    """In-sample MAE of the weekly seasonal-naive forecast, the MASE denominator."""
    recent = hist[-(window + 7) :]
    return np.abs(recent[7:] - recent[:-7]).mean(axis=0)
