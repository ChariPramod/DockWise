"""Tier labels: the v2 definition (kept only to reproduce v2) and a model-independent one."""

from __future__ import annotations

import numpy as np

LOW, MEDIUM, HIGH = 0, 1, 2


def v2_score(value: np.ndarray, expected: np.ndarray, std: np.ndarray) -> np.ndarray:
    """The v2 congestion score: clipped z-score mapped linearly onto 0..100."""
    std = np.where(np.asarray(std, dtype=float) > 0, std, 1.0)
    z = np.clip((np.asarray(value, dtype=float) - expected) / std, -3.0, 3.0)
    return np.round((z + 3.0) / 6.0 * 100.0, 1)


def v2_tier(value: np.ndarray, expected: np.ndarray, std: np.ndarray) -> np.ndarray:
    """v2 tiers: score >= 67 HIGH, >= 33 MEDIUM, else LOW.

    Both the centre (`expected`) and the scale (`std`) come from the model being
    evaluated, so this label moves when the model changes. It is implemented
    here to measure v2 on its own terms, not because it is a sound target.
    """
    score = v2_score(value, expected, std)
    return np.where(score >= 67, HIGH, np.where(score >= 33, MEDIUM, LOW))


def quantile_tier(value: np.ndarray, low_cut: np.ndarray, high_cut: np.ndarray) -> np.ndarray:
    """Model-independent tiers from cut points frozen before the forecast is made.

    The cut points are empirical quantiles of the port's own trailing history,
    so the label depends only on observed data available at the origin.
    """
    value = np.asarray(value, dtype=float)
    return np.where(value > high_cut, HIGH, np.where(value < low_cut, LOW, MEDIUM))


def trailing_cuts(
    weekly_sums: np.ndarray, low_q: float = 0.2, high_q: float = 0.8
) -> tuple[np.ndarray, np.ndarray]:
    """Cut points per series from an array of trailing 7-day totals (n_windows, n_series)."""
    return np.quantile(weekly_sums, low_q, axis=0), np.quantile(weekly_sums, high_q, axis=0)
