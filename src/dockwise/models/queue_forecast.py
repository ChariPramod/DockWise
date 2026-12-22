"""Queue forecast: ships waiting at each port, 1 to 14 days ahead, with 80% intervals.

What
    For every modelled port and every horizon h = 1..14 days: the median (p50)
    and an 80% interval (p10..p90) of the daily average number of ships waiting.

How
    One pooled gradient-boosted model per quantile (scikit-learn
    HistGradientBoostingRegressor, quantile loss) across all ports and
    horizons, with the horizon as a feature. The target is the change from
    today's level on a log scale, log1p(y[t+h]) - log1p(y[t]): a port with 40
    ships and a port with 2 then share one model of relative change, and the
    trees learn corrections to "same as today" instead of having to rebuild
    the identity function out of steps. Quantiles shift with a known offset,
    so the forecast quantile is expm1(log1p(y[t]) + predicted change). Quantile models alone are usually over-confident, so the
    interval is then widened by conformalized quantile regression (CQR,
    Romano et al. 2019): on a calibration window the model never saw, measure
    how far outside its own interval the truth fell, per horizon, and widen
    by the 80th percentile of that distance. Under exchangeability this gives
    at least 80% coverage on new data. The widening is negative when the raw
    interval already held more than 80%; it never moves the median, so an
    interval narrowed past the median stops there (p10 <= p50 <= p90). Values
    within ZERO_LOG_TOL of zero ships are zero, so an empty queue is inside
    an interval that starts at zero.

Baselines, the bar a model has to clear
    persistence      tomorrow (and every later day) equals today
    seasonal_naive   the most recent observed day with the same weekday
    mean7            the average of the last 7 days
    ar1              the queue decays towards its 28-day mean at a per-port
                     rate fitted on the training days
    queue_balance    the same decay, at the rate implied by how long the
                     ships in the queue still have to wait, worked out from
                     the lengths of past waits (`fit_queue_balance`) instead
                     of being fitted to the queue
    Each baseline gets an 80% interval from its own residuals on the same
    calibration window, so interval comparisons are fair too.

Backtest
    Rolling origin: every day from the test start is an origin. The model is
    refitted every 91 days, each time on targets observed before the
    calibration window, and calibrated on that window. Nothing after an
    origin is used for its forecast. Every confidence interval (skill, the
    gate, the out-of-sample score) is a circular block bootstrap over blocks
    of BOOT_BLOCK_DAYS consecutive origins, each with all its forecasts
    (`metrics.block_bootstrap_ci`): forecasts from nearby origins share target
    days, so their errors are correlated.

Release gate, per horizon and port-size group (`decide`, PLAN.md section 5.6)
    Forecasts are split by the port's normal queue at the origin (under
    LARGE_QUEUE_SHIPS ships, or at least that). In each horizon and group the
    best baseline is the one with the lowest MAE.
    Median: the model's is served if its MAE skill against that baseline has
    a 95% interval above zero and it beats the baseline at GATE_MIN_PORTS of
    the group's ports (all of them, if fewer); otherwise the baseline's.
    Interval: with the model's median, the model's own. With the baseline's
    median, the model's interval stretched to contain that median (the
    hybrid), if its interval loss (pinball at p10 and p90) beats the
    baseline's own interval with a 95% interval above zero; otherwise the
    baseline's. Each served horizon is labelled with its method (`label`).
    The gate is also decided on the first DECIDE_ON_REFITS refit windows,
    from forecasts whose targets fall before the next window, and scored on
    the later windows (`served_score`); `serving_accuracy` is the served
    method's accuracy on those later windows.

Assumes a live feed
    The backtest issues each forecast with data up to the origin day. NOAA's
    archive is published months late, so in production this needs the live
    AIS collector; with only the archive the "forecast" is a hindcast.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor

from dockwise.evaluation import metrics
from dockwise.models import common, features

logger = logging.getLogger(__name__)

NAME = "queue_forecast"
VERSION = "gbm_quantile_cqr_v1"
QUANTILES = (0.1, 0.5, 0.9)
HORIZONS = tuple(range(1, 15))
ALPHA = 0.2  # 80% intervals
CALIBRATION_DAYS = 91
REFIT_EVERY_DAYS = 91
MIN_TEST_DAYS = 28  # a last refit window shorter than this is folded into the one before
TEST_START = date(2025, 7, 1)
MIN_TRAIN_ORIGINS = 45
GATE_MIN_PORTS = 10
LARGE_QUEUE_SHIPS = 3.0  # a port whose normal queue (trailing-year median) is at least this is gated apart
SIZE_GROUPS = ("normal queue under 3 ships", "normal queue of 3 or more")
DECIDE_ON_REFITS = 3  # the served mix is also scored on refit windows after the ones it was decided on
# Bootstrap blocks of 28 consecutive origins, twice the longest horizon: origins under 14 days
# apart share target days, and a block twice that span keeps most such pairs together.
BOOT_BLOCK_DAYS = 2 * max(HORIZONS)
# Log-scale quantiles this close to 0 are 0 ships: the trees put many lower quantiles a hair
# above 0 (1e-10), and expm1 of that would count an empty queue as outside its interval.
ZERO_LOG_TOL = 1e-6
BASELINES = ("persistence", "seasonal_naive", "mean7", "ar1", "queue_balance")
DECAY_BASELINES = ("ar1", "queue_balance")  # today's gap to the 28-day mean shrinks by a factor phi a day
MIN_WAITS = 20  # finished waits a port needs for its own queue_balance rate; fewer get the pooled rate
GBM_PARAMS = {
    "max_iter": 400,
    "learning_rate": 0.05,
    "max_leaf_nodes": 31,
    "min_samples_leaf": 40,
    "l2_regularization": 1.0,
    "early_stopping": False,
    "random_state": 0,
}
REGULARISED = {"max_iter": 150, "min_samples_leaf": 200, "max_leaf_nodes": 15}
NO_IDENTITY = tuple(c for c in features.FEATURES if c not in ("port_code", "region_code"))
LEAN = ("wait_lag0", "wait_lag1", "wait_lag6", "wait_mean7", "wait_mean28", "wait_trend7", "normal_p50",
        "normal_p90", "berth0", "berth_mean7", "horizon", "dow_target", "same_weekday")
# name -> (features, GBM overrides, anchor). The anchor is the forecast the model corrects:
# today's level ("wait_lag0") or the ar1 baseline's forecast ("ar1_point").
# Chosen on a validation window that ends before the test period starts (see `select`).
CANDIDATES: dict[str, tuple[tuple[str, ...], dict, str]] = {
    "full": (features.FEATURES, {}, "wait_lag0"),
    "no_identity": (NO_IDENTITY, {}, "wait_lag0"),
    "no_identity_regularised": (NO_IDENTITY, REGULARISED, "wait_lag0"),
    "lean_regularised": (LEAN, REGULARISED, "wait_lag0"),
    "lean_regularised_ar1_anchor": (LEAN, REGULARISED, "ar1_point"),
    # tests whether last year's seasonal pattern helps; see features.py on why season is not a default
    "lean_regularised_season": ((*LEAN, *features.SEASON_FEATURES), REGULARISED, "wait_lag0"),
}


# ── the model ─────────────────────────────────────────────────────────────────


@dataclass
class QuantileForecaster:
    models: dict[float, HistGradientBoostingRegressor] = field(default_factory=dict)
    widen: dict[int, float] = field(default_factory=dict)  # horizon -> CQR widening, log scale
    columns: tuple[str, ...] = features.FEATURES
    anchor: str | None = "wait_lag0"

    def _anchor(self, rows: pd.DataFrame) -> np.ndarray | float:
        return np.log1p(rows[self.anchor].to_numpy(dtype=float)) if self.anchor else 0.0

    @classmethod
    def fit(cls, rows: pd.DataFrame, params: dict | None = None, columns: tuple[str, ...] = features.FEATURES,
            anchor: str | None = "wait_lag0") -> QuantileForecaster:
        out = cls(columns=tuple(columns), anchor=anchor)
        x = features.design(rows, out.columns)
        y = np.log1p(rows["y"].to_numpy()) - out._anchor(rows)
        cats = [out.columns.index(c) for c in features.CATEGORICAL if c in out.columns]
        for q in QUANTILES:
            m = HistGradientBoostingRegressor(loss="quantile", quantile=q, categorical_features=cats or None,
                                              **{**GBM_PARAMS, **(params or {})})
            out.models[q] = m.fit(x, y)
        return out

    def raw_log(self, rows: pd.DataFrame) -> np.ndarray:
        """(n, 3) log-scale quantiles of the target, sorted so p10 <= p50 <= p90."""
        x = features.design(rows, self.columns)
        q = np.column_stack([self.models[q].predict(x) for q in QUANTILES])
        if self.anchor:
            q = q + self._anchor(rows)[:, None]
        return np.sort(q, axis=1)

    def calibrate(self, rows: pd.DataFrame) -> dict[int, float]:
        q = self.raw_log(rows)
        y = np.log1p(rows["y"].to_numpy())
        score = np.maximum(q[:, 0] - y, y - q[:, 2])
        self.widen = {}
        for h in HORIZONS:
            s = score[rows["horizon"].to_numpy() == h]
            if len(s):
                level = min(1.0, np.ceil((len(s) + 1) * (1 - ALPHA)) / len(s))
                self.widen[h] = float(np.quantile(s, level))
        return self.widen

    def predict(self, rows: pd.DataFrame) -> pd.DataFrame:
        """p10, p50 and p90 in ships after the CQR widening, with p10 <= p50 <= p90, and the raw interval.

        A negative widening narrows the interval; it never moves the median, so an
        interval narrowed past the median stops at it.
        """
        q = self.raw_log(rows)
        w = rows["horizon"].map(self.widen).fillna(0.0).to_numpy()
        mid = q[:, 1]
        out = pd.DataFrame(index=rows.index)
        out["p10"] = _ships(np.minimum(q[:, 0] - w, mid))
        out["p50"] = _ships(mid)
        out["p90"] = _ships(np.maximum(q[:, 2] + w, mid))
        out["raw_p10"] = _ships(q[:, 0])
        out["raw_p90"] = _ships(q[:, 2])
        return out


def _ships(log_values: np.ndarray) -> np.ndarray:
    """Log-scale values back to ships: below ZERO_LOG_TOL (negative ones included) is 0 ships."""
    v = np.asarray(log_values, dtype=float)
    return np.expm1(np.where(v < ZERO_LOG_TOL, 0.0, v))


# ── baselines ─────────────────────────────────────────────────────────────────


def fit_ar1(train: pd.DataFrame) -> pd.Series:
    """Per-port decay rate of the deviation from the 28-day mean, from one-day-ahead rows."""
    r = train[(train["horizon"] == 1) & train["wait_mean28"].notna()]
    dev0 = r["wait_lag0"] - r["wait_mean28"]
    dev1 = r["y"] - r["wait_mean28"]
    num = (dev0 * dev1).groupby(r["port"]).sum()
    den = (dev0 * dev0).groupby(r["port"]).sum()
    pooled = float(np.clip((dev0 * dev1).sum() / max((dev0 * dev0).sum(), 1e-9), 0, 1))
    phi = (num / den.where(den > 1e-6)).clip(0, 1)
    return phi.fillna(pooled)


def wait_totals(train: pd.DataFrame) -> pd.DataFrame:
    """Per port: the waits that ended on the training days, their total length and squared length (days)."""
    cols = list(features.WAIT_TOTALS)
    if not set(cols) <= set(train.columns):
        return pd.DataFrame(columns=cols)
    r = train[train["horizon"] == 1].dropna(subset=cols)
    return r.groupby("port")[cols].sum()


def fit_queue_balance(train: pd.DataFrame) -> pd.Series:
    """Per-port daily decay rate implied by the lengths of past waits; nothing is fitted to the target.

    If ships keep arriving at a steady rate and each waits independently, the
    ships in the queue today leave as their remaining waits run out, and
    newcomers replace them on average, so the forecast is the steady level plus
    today's gap times the share of today's queue still waiting h days later.
    That share is set by the remaining waits of the ships in the queue. Their
    mean is not the mean wait W but E[W^2] / 2E[W]. A ship picked from the queue
    at random is more likely to be a long waiter (the inspection paradox),
    and waits are very uneven: most are a few hours, a few last weeks. The
    rate is exp(-1 / that mean), the exponential with the same mean.
    Empty when the panel has no wait totals.
    """
    totals = wait_totals(train)
    if totals.empty or totals["wait_days_sq_ended"].sum() <= 0:
        return pd.Series(dtype=float)
    pooled = float(np.exp(-2 * totals["wait_days_ended"].sum() / totals["wait_days_sq_ended"].sum()))
    own = (totals["waits_ended"] >= MIN_WAITS) & (totals["wait_days_sq_ended"] > 0)
    return np.exp(-2 * totals["wait_days_ended"] / totals["wait_days_sq_ended"].where(own)).fillna(pooled)


def fit_rates(train: pd.DataFrame) -> dict[str, pd.Series]:
    """Daily decay rates for the two mean-reverting baselines, per port."""
    ar1 = fit_ar1(train)
    balance = fit_queue_balance(train)
    if balance.empty:
        logger.info("no waits_ended counts in the panel: queue_balance uses the ar1 rates")
        balance = ar1
    return {"ar1": ar1, "queue_balance": balance}


def with_ar1(rows: pd.DataFrame, rates: dict[str, pd.Series]) -> pd.DataFrame:
    """Add the ar1 baseline's forecast as a column, for models anchored on it."""
    return rows.assign(ar1_point=baseline_points(rows, rates)["ar1"].to_numpy())


def baseline_points(rows: pd.DataFrame, rates: dict[str, pd.Series]) -> pd.DataFrame:
    m28 = rows["wait_mean28"].fillna(rows["wait_lag0"]).to_numpy()
    gap = rows["wait_lag0"].to_numpy() - m28
    h = rows["horizon"].to_numpy()
    out = {
        "persistence": rows["wait_lag0"].to_numpy(),
        "seasonal_naive": rows["same_weekday"].fillna(rows["wait_lag0"]).to_numpy(),
        "mean7": rows["wait_mean7"].fillna(rows["wait_lag0"]).to_numpy(),
    }
    for name in DECAY_BASELINES:
        phi = rates[name]
        p = rows["port"].map(phi).fillna(phi.median() if len(phi) else 0.5).to_numpy()
        out[name] = m28 + p**h * gap
    return pd.DataFrame(out, index=rows.index).clip(lower=0.0)


def residual_bands(cal: pd.DataFrame, points: pd.DataFrame) -> dict[tuple[str, int], tuple[float, float]]:
    """Per baseline and horizon: log-scale residual quantiles giving an 80% interval."""
    y = np.log1p(cal["y"].to_numpy())
    bands = {}
    for name in BASELINES:
        resid = y - np.log1p(points[name].to_numpy())
        for h in HORIZONS:
            r = resid[cal["horizon"].to_numpy() == h]
            if len(r):
                bands[(name, h)] = (float(np.quantile(r, ALPHA / 2)), float(np.quantile(r, 1 - ALPHA / 2)))
    return bands


def baseline_interval(points: pd.Series, horizon: pd.Series, bands: dict, name: str) -> tuple[np.ndarray, np.ndarray]:
    lo = horizon.map(lambda h: bands.get((name, h), (0.0, 0.0))[0]).to_numpy()
    hi = horizon.map(lambda h: bands.get((name, h), (0.0, 0.0))[1]).to_numpy()
    base = np.log1p(points.to_numpy())
    return _ships(base + lo), _ships(base + hi)


# ── data ──────────────────────────────────────────────────────────────────────


def build_rows(panel: pd.DataFrame) -> pd.DataFrame:
    """Forecast rows for origins with two weeks of history whose own day was measured.

    A day the panel has no count for (NaN: a port or day the archive does not
    cover) is not an origin: there is no "today" to forecast from. It can still
    be a lag, which the trees treat as missing, and a target day stays NaN, so
    it is never scored or trained on.
    """
    feats = features.origin_features(panel)
    rows = features.stack(feats, panel, HORIZONS)
    # two weeks of history at the origin, so every lag exists
    return rows[rows["wait_lag13"].notna() & rows["wait_lag0"].notna()].reset_index(drop=True)


def _test_start(days: list[date]) -> date:
    """TEST_START when the data allows a year of training before it, else the last 30% of days."""
    first, last = days[0], days[-1]
    if (TEST_START - first).days >= 365 and (last - TEST_START).days >= 60:
        return TEST_START
    return first + timedelta(days=int(0.7 * (last - first).days))


def _calibration_days(days: list[date]) -> int:
    """91 days once there is more than a year of data; a smaller share of a short run."""
    span = (days[-1] - days[0]).days
    return CALIBRATION_DAYS if span >= 365 else max(14, int(0.2 * span))


def _split(rows: pd.DataFrame, cutoff: date, calibration_days: int = CALIBRATION_DAYS
           ) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Training rows (targets before the calibration window) and calibration rows."""
    known = rows["y"].notna() & (rows["target_date"] < cutoff)
    cal_from = cutoff - timedelta(days=calibration_days)
    train = rows[known & (rows["target_date"] < cal_from)]
    cal = rows[known & (rows["target_date"] >= cal_from)]
    return train, cal


# ── backtest ──────────────────────────────────────────────────────────────────


def select(rows: pd.DataFrame, first_cutoff: date, cal_days: int) -> tuple[str, pd.DataFrame]:
    """Pick the candidate with the lowest pinball loss on a window before the test period.

    The window is the `cal_days` before the first fold's calibration window, so the
    test period and the conformal calibration data play no part in the choice.
    """
    val_end = first_cutoff - timedelta(days=cal_days)
    val_start = val_end - timedelta(days=cal_days)
    known = rows["y"].notna()
    train = rows[known & (rows["target_date"] < val_start)]
    val = rows[known & (rows["target_date"] >= val_start) & (rows["target_date"] < val_end)]
    if train["origin"].nunique() < MIN_TRAIN_ORIGINS // 2 or val.empty:
        logger.warning("model selection skipped: too little data before %s", val_start)
        return "no_identity_regularised", pd.DataFrame()
    rates = fit_rates(train)
    train, val = with_ar1(train, rates), with_ar1(val, rates)
    y = val["y"].to_numpy()
    out = []
    for name, (cols, params, anchor) in CANDIDATES.items():
        fitted = QuantileForecaster.fit(train, params, columns=cols, anchor=anchor)
        q = np.expm1(np.maximum(fitted.raw_log(val), 0))
        out.append({"candidate": name, "features": len(cols), "pinball": _pinball3(y, q[:, 0], q[:, 1], q[:, 2]),
                    "mae_p50": metrics.mae(y, q[:, 1])})
    out.append({"candidate": "persistence (reference)", "features": 1, "pinball": np.nan,
                "mae_p50": metrics.mae(y, val["wait_lag0"].to_numpy())})
    table = pd.DataFrame(out)
    best = table.dropna(subset=["pinball"]).sort_values("pinball").iloc[0]["candidate"]
    logger.info("model selection on %s to %s: %s", val_start, val_end, best)
    return str(best), table.assign(window=f"{val_start} to {val_end - timedelta(days=1)}")


def backtest(panel: pd.DataFrame, candidate: str | None = None) -> tuple[pd.DataFrame, str, pd.DataFrame]:
    """Rolling-origin predictions for every test (port, origin, horizon) with an observed target.

    Returns the predictions, the candidate used and the selection table.
    """
    rows = build_rows(panel)
    days = sorted(panel["date"].unique())
    start, last = _test_start(days), days[-1]
    cal_days = _calibration_days(days)
    if candidate is None:
        candidate, selection = select(rows, start, cal_days)
    else:
        selection = pd.DataFrame()
    cols, params, anchor = CANDIDATES[candidate]
    cutoffs = [start]
    while cutoffs[-1] + timedelta(days=REFIT_EVERY_DAYS + MIN_TEST_DAYS) <= last:
        cutoffs.append(cutoffs[-1] + timedelta(days=REFIT_EVERY_DAYS))
    out = []
    for i, cutoff in enumerate(cutoffs):
        end = cutoffs[i + 1] if i + 1 < len(cutoffs) else last + timedelta(days=1)
        train, cal = _split(rows, cutoff, cal_days)
        if train["origin"].nunique() < MIN_TRAIN_ORIGINS or cal.empty:
            logger.warning("cutoff %s: too little training data, skipped", cutoff)
            continue
        test = rows[(rows["origin"] >= cutoff) & (rows["origin"] < end) & rows["y"].notna()]
        if test.empty:
            continue
        logger.info("cutoff %s: train %d rows, calibrate %d, test %d", cutoff, len(train), len(cal), len(test))
        rates = fit_rates(train)
        train, cal, test = with_ar1(train, rates), with_ar1(cal, rates), with_ar1(test, rates)
        model = QuantileForecaster.fit(train, params, columns=cols, anchor=anchor)
        model.calibrate(cal)
        bands = residual_bands(cal, baseline_points(cal, rates))
        pred = model.predict(test)
        base = baseline_points(test, rates)
        frame = test[["port", "origin", "horizon", "target_date", "y", "normal_p50"]].copy()
        frame["cutoff"] = cutoff
        frame = frame.join(pred).join(base)
        for name in BASELINES:
            frame[f"{name}_lo"], frame[f"{name}_hi"] = baseline_interval(base[name], test["horizon"], bands, name)
        out.append(frame)
    if not out:
        raise RuntimeError("no backtest folds could be run; the labelled range is too short")
    return pd.concat(out, ignore_index=True), candidate, selection


def _pinball3(y, lo, mid, hi) -> float:
    lo, mid, hi = (np.asarray(v, dtype=float) for v in (lo, mid, hi))
    return float(np.mean([metrics.pinball(y, lo, 0.1), metrics.pinball(y, mid, 0.5),
                          metrics.pinball(y, hi, 0.9)]))


def _ci(values: np.ndarray, origins: pd.Series, statistic, n_boot: int) -> tuple[float, float]:
    """95% CI of `statistic`, resampling blocks of BOOT_BLOCK_DAYS consecutive origins with all their forecasts."""
    return metrics.block_bootstrap_ci(values, pd.to_datetime(origins).to_numpy(), statistic,
                                      block=BOOT_BLOCK_DAYS, n_boot=n_boot)


def score(bt: pd.DataFrame, n_boot: int = 500) -> pd.DataFrame:
    """Per-horizon accuracy, skill with 95% intervals, interval quality and the gate decision."""
    rows = []
    for h, d in bt.groupby("horizon"):
        y = d["y"].to_numpy()
        maes = {name: metrics.mae(y, d[name].to_numpy()) for name in BASELINES}
        best = min(maes, key=maes.get)
        err_model = np.abs(y - d["p50"].to_numpy())
        err_best = np.abs(y - d[best].to_numpy())
        err_pers = np.abs(y - d["persistence"].to_numpy())

        def skill(v: np.ndarray) -> float:
            return 1.0 - v[:, 0].mean() / max(v[:, 1].mean(), 1e-9)

        lo_b, hi_b = _ci(np.column_stack([err_model, err_best]), d["origin"], skill, n_boot)
        lo_p, hi_p = _ci(np.column_stack([err_model, err_pers]), d["origin"], skill, n_boot)
        per_port = d.assign(e_m=err_model, e_b=err_best).groupby("port")[["e_m", "e_b"]].mean()
        won = int((per_port["e_m"] < per_port["e_b"]).sum())
        skill_best = 1.0 - err_model.mean() / max(err_best.mean(), 1e-9)
        rows.append({
            "horizon": int(h),
            "n": len(d),
            "origins": int(d["origin"].nunique()),
            "mae_model": err_model.mean(),
            **{f"mae_{k}": v for k, v in maes.items()},
            "best_baseline": best,
            "skill_vs_best": skill_best,
            "skill_vs_best_lo": lo_b,
            "skill_vs_best_hi": hi_b,
            "skill_vs_persistence": 1.0 - err_model.mean() / max(err_pers.mean(), 1e-9),
            "skill_vs_persistence_lo": lo_p,
            "skill_vs_persistence_hi": hi_p,
            "rmse_model": metrics.rmse(y, d["p50"].to_numpy()),
            "rmse_best": metrics.rmse(y, d[best].to_numpy()),
            "ports_won": won,
            "ports": len(per_port),
            "coverage_raw": metrics.coverage(y, d["raw_p10"].to_numpy(), d["raw_p90"].to_numpy()),
            "coverage": metrics.coverage(y, d["p10"].to_numpy(), d["p90"].to_numpy()),
            "width": float((d["p90"] - d["p10"]).mean()),
            "coverage_best": metrics.coverage(y, d[f"{best}_lo"].to_numpy(), d[f"{best}_hi"].to_numpy()),
            "width_best": float((d[f"{best}_hi"] - d[f"{best}_lo"]).mean()),
            "pinball_model": _pinball3(y, d["p10"], d["p50"], d["p90"]),
            "pinball_best": _pinball3(y, d[f"{best}_lo"], d[best], d[f"{best}_hi"]),
        })
    return pd.DataFrame(rows)


# ── the gate ──────────────────────────────────────────────────────────────────


def size_group(normal_p50: pd.Series) -> np.ndarray:
    big = pd.Series(normal_p50).fillna(0).to_numpy(dtype=float) >= LARGE_QUEUE_SHIPS
    return np.where(big, SIZE_GROUPS[1], SIZE_GROUPS[0])


def _interval_loss(y, lo, hi) -> np.ndarray:
    """Per forecast, the pinball loss of the 10th and the 90th percentile (lower is better)."""
    y, lo, hi = (np.asarray(v, dtype=float) for v in (y, lo, hi))
    d_lo, d_hi = y - lo, y - hi
    return np.maximum(0.1 * d_lo, -0.9 * d_lo) + np.maximum(0.9 * d_hi, -0.1 * d_hi)


def _skill(v: np.ndarray) -> float:
    return 1.0 - v[:, 0].mean() / max(v[:, 1].mean(), 1e-9)


def label(median: str, interval: str) -> str:
    """How a served forecast is named: the model, a baseline, or a baseline with the model's interval."""
    if median == "model":
        return VERSION
    return f"baseline:{median}" + (f" with {VERSION} interval" if interval == "model" else "")


def decide(bt: pd.DataFrame, n_boot: int = 500) -> pd.DataFrame:
    """The gate, per horizon and port-size group: which median and which interval are served.

    Median: the model's when its MAE skill against the group's best baseline has a
    95% CI above zero and it beats that baseline at GATE_MIN_PORTS of the group's
    ports (all of them, if fewer); otherwise the baseline's. Interval: with the
    model's median, the model's own. With a baseline's median, the model's interval
    stretched to contain that median, when its interval loss (pinball at p10 and p90)
    beats the baseline's own interval with a 95% CI above zero; otherwise the
    baseline's interval. Every CI resamples blocks of BOOT_BLOCK_DAYS consecutive
    forecast origins, each with all its forecasts.
    """
    rows = []
    framed = bt.assign(group=size_group(bt["normal_p50"]))
    for (h, g), d in framed.groupby(["horizon", "group"]):
        y = d["y"].to_numpy()
        maes = {name: metrics.mae(y, d[name].to_numpy()) for name in BASELINES}
        best = min(maes, key=maes.get)
        errs = np.column_stack([np.abs(y - d["p50"].to_numpy()), np.abs(y - d[best].to_numpy())])
        lo, hi = _ci(errs, d["origin"], _skill, n_boot)
        per_port = pd.DataFrame(errs, columns=["m", "b"], index=d.index).groupby(d["port"]).mean()
        won = int((per_port["m"] < per_port["b"]).sum())
        model_median = bool(lo > 0 and won >= min(GATE_MIN_PORTS, len(per_port)))
        row = {"horizon": int(h), "group": g, "ports": len(per_port), "n": len(d), "best_baseline": best,
               "mae_model": errs[:, 0].mean(), "mae_best": errs[:, 1].mean(), "skill": _skill(errs),
               "skill_lo": lo, "skill_hi": hi, "ports_won": won, "median": "model" if model_median else best,
               "interval": "model", "interval_gain": np.nan, "interval_gain_lo": np.nan, "interval_gain_hi": np.nan}
        if not model_median:
            mid = d[best].to_numpy()
            losses = np.column_stack([
                _interval_loss(y, np.minimum(d["p10"].to_numpy(), mid), np.maximum(d["p90"].to_numpy(), mid)),
                _interval_loss(y, d[f"{best}_lo"], d[f"{best}_hi"]),
            ])
            ilo, ihi = _ci(losses, d["origin"], _skill, n_boot)
            row.update(interval="model" if ilo > 0 else "baseline", interval_gain=_skill(losses),
                       interval_gain_lo=ilo, interval_gain_hi=ihi)
        row["label"] = label(row["median"], row["interval"])
        rows.append(row)
    return pd.DataFrame(rows)


def served_columns(frame: pd.DataFrame, decisions: pd.DataFrame, base: pd.DataFrame | None = None,
                   bands: dict | None = None) -> pd.DataFrame:
    """The p10, p50 and p90 served for each forecast under `decisions`, the label, and the
    decision applied (`served_median`, `served_interval`: as in `decide`).

    `frame` holds the model's p10/p50/p90, `horizon` and `normal_p50`. Baseline
    medians and intervals come from `frame` itself (a backtest, which carries them)
    or, for live forecasts, from `base` (baseline points) and `bands`.
    """
    key = pd.MultiIndex.from_arrays([frame["horizon"].astype(int), size_group(frame["normal_p50"])])
    cols = ["median", "interval", "label"]
    dec = decisions.set_index(["horizon", "group"])[cols].reindex(key).to_numpy(dtype=object)
    missing = pd.isna(dec[:, 0])
    if missing.any():  # a group the backtest never saw at this horizon: use the horizon's other group
        other = decisions.drop_duplicates("horizon").set_index("horizon")[cols]
        dec[missing] = other.reindex(frame["horizon"].astype(int).to_numpy()).to_numpy(dtype=object)[missing]
    if pd.isna(dec[:, 0]).any():
        raise ValueError("no gate decision for some horizons")
    med, itv = dec[:, 0], dec[:, 1]
    p50 = frame["p50"].to_numpy(dtype=float).copy()
    lo, hi = frame["p10"].to_numpy(dtype=float).copy(), frame["p90"].to_numpy(dtype=float).copy()
    for name in BASELINES:
        sel = med == name
        if not sel.any():
            continue
        if base is None:
            mid, b_lo, b_hi = (frame[c].to_numpy(dtype=float) for c in (name, f"{name}_lo", f"{name}_hi"))
        else:
            mid = base[name].to_numpy(dtype=float)
            b_lo, b_hi = baseline_interval(base[name], frame["horizon"], bands, name)
        p50[sel] = mid[sel]
        own = sel & (itv == "baseline")
        lo[own], hi[own] = np.asarray(b_lo)[own], np.asarray(b_hi)[own]
        stretched = sel & (itv == "model")
        lo[stretched] = np.minimum(lo[stretched], p50[stretched])
        hi[stretched] = np.maximum(hi[stretched], p50[stretched])
    return pd.DataFrame({"served_p10": lo, "served_p50": p50, "served_p90": hi,
                         "served_label": dec[:, 2], "size_group": key.get_level_values(1),
                         "served_median": med, "served_interval": itv},
                        index=frame.index)


def _windows(bt: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame] | None:
    """The forecasts the early gate may be decided on, and the later refit windows to score it on.

    Later: forecasts issued in the refit windows after the first DECIDE_ON_REFITS.
    Early: forecasts issued in those first windows whose target day is before the
    first later window starts. A forecast issued days before that date can target a
    day inside it; deciding on it would use the scored days. None when the backtest
    has no later window.
    """
    cutoffs = sorted(bt["cutoff"].unique())
    if len(cutoffs) <= DECIDE_ON_REFITS:
        return None
    first_scored = pd.Timestamp(cutoffs[DECIDE_ON_REFITS])
    early = bt[bt["cutoff"].isin(cutoffs[:DECIDE_ON_REFITS]) & (pd.to_datetime(bt["target_date"]) < first_scored)]
    late = bt[bt["cutoff"].isin(cutoffs[DECIDE_ON_REFITS:])]
    return early, late


def served_score(bt: pd.DataFrame, n_boot: int = 500) -> tuple[pd.DataFrame, dict]:
    """The served mix, scored on refit windows it was not decided on.

    The gate is decided on the forecasts of the first DECIDE_ON_REFITS refit windows
    whose targets fall before the next window (`_windows`), and what it would then
    have served is scored on the later windows against their single best baseline.
    (What is actually served is decided on the whole backtest.)
    """
    windows = _windows(bt)
    if windows is None:
        return pd.DataFrame(), {}
    early, late = windows
    late = late[late["horizon"].isin(early["horizon"].unique())]  # a horizon never decided is not scored
    late = late.join(served_columns(late, decide(early, n_boot=n_boot)))
    rows = []
    for h, d in late.groupby("horizon"):
        y = d["y"].to_numpy()
        maes = {name: metrics.mae(y, d[name].to_numpy()) for name in BASELINES}
        best = min(maes, key=maes.get)
        errs = np.column_stack([np.abs(y - d["served_p50"].to_numpy()), np.abs(y - d[best].to_numpy())])
        losses = np.column_stack([_interval_loss(y, d["served_p10"], d["served_p90"]),
                                  _interval_loss(y, d[f"{best}_lo"], d[f"{best}_hi"])])
        lo, hi = _ci(errs, d["origin"], _skill, n_boot)
        ilo, ihi = _ci(losses, d["origin"], _skill, n_boot)
        rows.append({
            "horizon": int(h), "n": len(d), "best_baseline": best, "mae_served": errs[:, 0].mean(),
            "mae_best": errs[:, 1].mean(), "skill": _skill(errs), "skill_lo": lo, "skill_hi": hi,
            "coverage_served": metrics.coverage(y, d["served_p10"].to_numpy(), d["served_p90"].to_numpy()),
            "width_served": float((d["served_p90"] - d["served_p10"]).mean()),
            "coverage_best": metrics.coverage(y, d[f"{best}_lo"].to_numpy(), d[f"{best}_hi"].to_numpy()),
            "width_best": float((d[f"{best}_hi"] - d[f"{best}_lo"]).mean()),
            "interval_gain": _skill(losses), "interval_gain_lo": ilo, "interval_gain_hi": ihi,
        })
    period = {"decided_on_origins": [min(early["origin"]).isoformat(), max(early["origin"]).isoformat()],
              "decided_on_targets": [min(early["target_date"]).isoformat(), max(early["target_date"]).isoformat()],
              "scored_on_origins": [min(late["origin"]).isoformat(), max(late["origin"]).isoformat()]}
    return pd.DataFrame(rows), period


def serving_accuracy(bt: pd.DataFrame, decisions: pd.DataFrame) -> dict:
    """The served method's accuracy on the later refit windows: what the forecast API shows.

    `[size group][horizon as str]` = {median, interval, mae, mae_ar1, skill_vs_ar1,
    coverage, n, scored_on}. The method is the one served (`decisions`, the gate on
    the whole backtest): `median` is "model" or a baseline's name, `interval` is
    "model" (with a baseline's median, the model's interval stretched to contain it)
    or the baseline's name. Its accuracy is measured on the forecasts issued in the
    refit windows after the first DECIDE_ON_REFITS (those `served_score` scores):
    the MAE of the served median, AR(1)'s MAE on the same forecasts, the skill
    1 - mae / mae_ar1, the share of actual values inside the served p10-p90 (0 to
    1), the number of forecasts, and their first and last target day. Empty when
    the backtest has no later window.
    """
    windows = _windows(bt)
    if windows is None:
        return {}
    late = windows[1]
    late = late.join(served_columns(late, decisions))
    out: dict = {}
    for (g, h), d in late.groupby(["size_group", "horizon"]):
        y = d["y"].to_numpy()
        median, interval = str(d["served_median"].iloc[0]), str(d["served_interval"].iloc[0])
        mae, mae_ar1 = metrics.mae(y, d["served_p50"].to_numpy()), metrics.mae(y, d["ar1"].to_numpy())
        out.setdefault(str(g), {})[str(int(h))] = {
            "median": median,
            "interval": "model" if interval == "model" else median,
            "mae": mae,
            "mae_ar1": mae_ar1,
            "skill_vs_ar1": 1.0 - mae / mae_ar1 if mae_ar1 > 0 else float("nan"),
            "coverage": metrics.coverage(y, d["served_p10"].to_numpy(), d["served_p90"].to_numpy()),
            "n": len(d),
            "scored_on": f"{min(d['target_date']).isoformat()} to {max(d['target_date']).isoformat()}",
        }
    return out


def by_port_size(bt: pd.DataFrame, horizon: int = 7) -> pd.DataFrame:
    """MAE at one horizon for ports that normally have a queue and ports that normally do not."""
    d = bt[bt["horizon"] == horizon].copy()
    d["group"] = size_group(d["normal_p50"])
    out = []
    for g, part in d.groupby("group"):
        y = part["y"].to_numpy()
        row = {"group": g, "ports": part["port"].nunique(), "n": len(part),
               "mae_model": metrics.mae(y, part["p50"].to_numpy())}
        for name in BASELINES:
            row[f"mae_{name}"] = metrics.mae(y, part[name].to_numpy())
        row["coverage"] = metrics.coverage(y, part["p10"].to_numpy(), part["p90"].to_numpy())
        out.append(row)
    return pd.DataFrame(out)


# ── serving ───────────────────────────────────────────────────────────────────


def forecast_latest(panel: pd.DataFrame, decisions: pd.DataFrame, candidate: str) -> pd.DataFrame:
    """Forecasts issued at the last day of the panel, served per horizon and port-size group as the gate chose."""
    rows = build_rows(panel)
    days = sorted(panel["date"].unique())
    as_of = days[-1]
    train, cal = _split(rows, as_of + timedelta(days=1), _calibration_days(days))
    cols, params, anchor = CANDIDATES[candidate]
    rates = fit_rates(train)
    origin = with_ar1(rows[rows["origin"] == as_of], rates)
    train, cal = with_ar1(train, rates), with_ar1(cal, rates)
    model = QuantileForecaster.fit(train, params, columns=cols, anchor=anchor)
    model.calibrate(cal)
    bands = residual_bands(cal, baseline_points(cal, rates))
    pred = model.predict(origin)
    base = baseline_points(origin, rates)
    frame = origin[["horizon", "normal_p50"]].copy()
    frame[["p10", "p50", "p90"]] = pred[["p10", "p50", "p90"]].to_numpy()
    chosen = served_columns(frame, decisions, base=base, bands=bands)
    out = origin[["port", "origin", "horizon", "target_date"]].rename(columns={"target_date": "date"}).copy()
    out["p10"], out["p50"], out["p90"] = chosen["served_p10"], chosen["served_p50"], chosen["served_p90"]
    out["model"], out["size_group"] = chosen["served_label"], chosen["size_group"]
    return out.reset_index(drop=True)


def _half_life(phi: pd.Series) -> pd.Series:
    """Days for a gap to the 28-day mean to halve at daily decay rate phi (inf when it never decays)."""
    with np.errstate(divide="ignore"):
        return pd.Series(np.where(phi >= 1, np.inf, np.log(0.5) / np.log(phi.clip(1e-9, None))), index=phi.index)


def decay_rates(panel: pd.DataFrame) -> pd.DataFrame:
    """Per port, three daily decay rates of the gap to the 28-day mean, on the served model's training days.

    phi_ar1            fitted to the queue itself
    phi_queue_balance  implied by the remaining waits of ships in the queue (the baseline)
    phi_turnover       implied by the mean wait alone, exp(-1 / W): what the
                       decay would be if every wait were memoryless
    `wait_days_vs_queue` is total wait length over total ship-days in the queue,
    a check on the bookkeeping: by Little's law it is close to 1 when waits and
    queue counts agree. Ports with less than one ship waiting on an average day
    are left out: their gap to normal is too small for the rate to matter.
    """
    rows = build_rows(panel)
    days = sorted(panel["date"].unique())
    train, _ = _split(rows, days[-1] + timedelta(days=1), _calibration_days(days))
    rates = fit_rates(train)
    one = train[train["horizon"] == 1]
    table = pd.DataFrame({"mean_waiting": one.groupby("port")["wait_lag0"].mean()})
    totals = wait_totals(train)
    if not totals.empty:
        n, t1, t2 = (totals[c] for c in features.WAIT_TOTALS)
        table["waits"] = n
        table["mean_wait_days"] = t1 / n.where(n > 0)
        table["mean_remaining_days"] = t2 / (2 * t1.where(t1 > 0))
        table["phi_turnover"] = np.exp(-n / t1.where(t1 > 0))
        queue_days = one.dropna(subset=list(features.WAIT_TOTALS)).groupby("port")["wait_lag0"].sum()
        table["wait_days_vs_queue"] = t1 / queue_days.where(queue_days > 0)
    table["phi_queue_balance"] = rates["queue_balance"]
    table["phi_ar1"] = rates["ar1"]
    table["half_life_balance_days"] = _half_life(table["phi_queue_balance"])
    table["half_life_ar1_days"] = _half_life(table["phi_ar1"])
    table = table[table["mean_waiting"] >= 1].sort_values("mean_waiting", ascending=False)
    return table.rename_axis("port").reset_index()


def _decay_summary(rates: pd.DataFrame) -> dict:
    if rates.empty or "phi_turnover" not in rates:
        return {"ports": int(len(rates)), "note": "no wait totals in the panel: queue_balance used the ar1 rates"}

    def rank_corr(a: str, b: str) -> float | None:
        return float(rates[a].corr(rates[b], method="spearman")) if len(rates) > 2 else None

    return {
        "ports": int(len(rates)),
        "median_phi": {c: float(rates[c].median()) for c in ("phi_turnover", "phi_queue_balance", "phi_ar1")},
        "median_half_life_days": {"queue_balance": float(rates["half_life_balance_days"].median()),
                                  "ar1": float(rates["half_life_ar1_days"].median())},
        "share_ar1_slower_than_queue_balance": float((rates["phi_ar1"] > rates["phi_queue_balance"]).mean()),
        "spearman_ar1_vs_queue_balance": rank_corr("phi_ar1", "phi_queue_balance"),
        "spearman_ar1_vs_turnover": rank_corr("phi_ar1", "phi_turnover"),
        "median_wait_days_vs_queue": float(rates["wait_days_vs_queue"].median()),
    }


def _served_spans(decisions: pd.DataFrame, group: str) -> str:
    part = decisions[decisions["group"] == group].sort_values("horizon")
    runs: list[list] = []
    for h, lab in zip(part["horizon"], part["label"], strict=True):
        if runs and runs[-1][0] == lab and runs[-1][2] == h - 1:
            runs[-1][2] = int(h)
        else:
            runs.append([lab, int(h), int(h)])
    return "; ".join(f"{lab} (day {a})" if a == b else f"{lab} (days {a}-{b})" for lab, a, b in runs)


def _summary_sentence(table: pd.DataFrame, decisions: pd.DataFrame, honest: pd.DataFrame,
                      period: tuple[date, date]) -> str:
    at = table.set_index("horizon")
    h = 7 if 7 in at.index else int(at.index.max())
    r = at.loc[h]
    text = (
        f"Backtest {period[0]} to {period[1]}: at {h} days the model's median is off by {r['mae_model']:.2f} "
        f"ships on average against {r[f'mae_{r.best_baseline}']:.2f} for the best simple rule "
        f"({r.best_baseline}), skill {100 * r.skill_vs_best:.1f}% (95% CI {100 * r.skill_vs_best_lo:.1f} to "
        f"{100 * r.skill_vs_best_hi:.1f}%). Served: "
        + "; ".join(f"{g}: {_served_spans(decisions, g)}" for g in SIZE_GROUPS
                    if (decisions["group"] == g).any()) + "."
    )
    if len(honest) and h in set(honest["horizon"]):
        o = honest.set_index("horizon").loc[h]
        text += (f" Scored on later refit windows than it was decided on, the served forecast's {h}-day MAE is "
                 f"{o['mae_served']:.2f} against {o['mae_best']:.2f} for {o['best_baseline']}, and its 80% "
                 f"intervals held {100 * o['coverage_served']:.0f}% of actual values at a mean width of "
                 f"{o['width_served']:.1f} ships ({o['best_baseline']}: {100 * o['coverage_best']:.0f}%, "
                 f"{o['width_best']:.1f}).")
    return text


def run(panel: pd.DataFrame | None = None, n_boot: int = 500) -> Path:
    """Backtest, score, apply the gate, write the serving forecast and the model card."""
    panel = common.daily_panel() if panel is None else panel
    out_dir = common.model_dir(NAME)
    bt, candidate, selection = backtest(panel)
    bt.to_parquet(out_dir / "backtest.parquet", index=False)
    table = score(bt, n_boot=n_boot)
    sizes = by_port_size(bt)
    decisions = decide(bt, n_boot=n_boot)
    honest, honest_period = served_score(bt, n_boot=n_boot)
    latest = forecast_latest(panel, decisions, candidate)
    latest.to_parquet(out_dir / "forecast_latest.parquet", index=False)
    period = (min(bt["origin"]), max(bt["target_date"]))
    rates = decay_rates(panel)
    (out_dir / "report.md").write_text(
        f"# Queue forecast backtest\n\nOrigins {period[0]} to {max(bt['origin'])}, "
        f"{bt['port'].nunique()} ports, {len(bt):,} scored forecasts.\n\n"
        f"## Model selection (validation window before the test period)\n\n"
        f"{common.md_table(selection) if len(selection) else 'skipped'}\n\nUsed: `{candidate}`.\n\n"
        f"## By horizon\n\n{common.md_table(table)}\n\n## By port size, 7 days ahead\n\n"
        f"{common.md_table(sizes)}\n\n## The gate, per horizon and port-size group\n\n"
        f"{common.md_table(decisions)}\n\n## What the gate serves, scored on later refit windows\n\n"
        f"Decided on origins {' to '.join(honest_period.get('decided_on_origins', []))} with targets "
        f"{' to '.join(honest_period.get('decided_on_targets', []))}, scored on origins "
        f"{' to '.join(honest_period.get('scored_on_origins', []))}.\n\n"
        f"{common.md_table(honest) if len(honest) else 'too few refit windows'}\n\n"
        f"## Decay rates: implied by wait lengths, and fitted to the queue\n\n"
        f"Daily factor by which a gap to the 28-day mean shrinks, for ports with at least one ship "
        f"waiting on an average day, on the served model's training days: `phi_turnover` from the mean "
        f"wait alone, `phi_queue_balance` from the remaining waits of ships in the queue (the baseline), "
        f"`phi_ar1` fitted to the queue. `wait_days_vs_queue` near 1 means the waits add up to the queue "
        f"counts (Little's law).\n\n"
        f"{common.md_table(rates)}\n"
    )
    days = sorted(panel["date"].unique())
    card = {
        "version": VERSION,
        "target": "daily mean number of ships waiting for a berth",
        "method": "pooled HistGradientBoosting quantile regression (p10/p50/p90) on log1p(ships waiting), "
                  "horizon as a feature, intervals widened by conformalized quantile regression",
        "candidate": candidate,
        "features": list(CANDIDATES[candidate][0]),
        "params": {**GBM_PARAMS, **CANDIDATES[candidate][1]},
        "anchor": CANDIDATES[candidate][2],
        "selection": selection.to_dict("records"),
        "data": common.panel_card(panel),
        "backtest": {"origins_from": period[0], "targets_to": period[1], "refit_every_days": REFIT_EVERY_DAYS,
                     "calibration_days": _calibration_days(days), "rows": len(bt)},
        "by_horizon": table.to_dict("records"),
        "by_port_size_7d": sizes.to_dict("records"),
        "decay_rates": {"summary": _decay_summary(rates), "by_port": rates.to_dict("records")},
        "gate": {
            "rule": (f"per horizon and port-size group (normal queue under or at least {LARGE_QUEUE_SHIPS:g} "
                     f"ships): serve the model's median if its MAE skill against the group's best baseline has "
                     f"a 95% CI above 0 and it wins at {GATE_MIN_PORTS} of the group's ports; with a baseline's "
                     f"median, serve the model's interval if its p10/p90 pinball loss beats the baseline's "
                     f"interval with a 95% CI above 0. Every CI resamples blocks of {BOOT_BLOCK_DAYS} "
                     f"consecutive forecast origins"),
            "served": {g: {str(int(r.horizon)): r.label for r in part.itertuples()}
                       for g, part in decisions.groupby("group")},
            "decisions": decisions.to_dict("records"),
        },
        "served_out_of_sample": {**honest_period, "by_horizon": honest.to_dict("records")},
        "serving_accuracy": serving_accuracy(bt, decisions),
        "serving_accuracy_basis": (f"the served method per size group and horizon, scored on the forecasts issued "
                                   f"from {honest_period['scored_on_origins'][0]}, the refit windows after the "
                                   f"first {DECIDE_ON_REFITS}" if honest_period else
                                   f"not scored: the backtest has no refit window after the first {DECIDE_ON_REFITS}"),
        "summary": _summary_sentence(table, decisions, honest, period),
        "caveats": [
            "Forecasts are issued from data up to the origin day; in production that requires the live AIS feed.",
            "Labels are AIS-derived counts of all cargo ships and tankers waiting, not container ships only.",
            "Queues held far offshore (beyond shore-receiver range) are not visible in NOAA data.",
        ],
    }
    common.write_card(NAME, card)
    return out_dir / "card.json"
