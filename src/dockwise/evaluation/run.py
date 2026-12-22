"""Rolling-origin backtest.

Protocol
--------
* An ORIGIN is the day a forecast is issued. Targets are origin+1 .. origin+horizon.
* `lag_days` hides the most recent days at each origin, because PortWatch is
  published with a delay. lag 0 reproduces v2's optimistic protocol; lag 7 is
  closer to what a user of the dashboard actually has.
* Every model is scored on the same (port, origin, horizon) rows, so every
  comparison is paired. Failures are counted and reported, never dropped quietly.
* Uncertainty comes from resampling whole origins, since the days within one
  origin are not independent.
"""

from __future__ import annotations

import json
import logging
import os
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

from dockwise import config
from dockwise.evaluation import baselines as bl
from dockwise.evaluation import metrics as mt
from dockwise.evaluation import tiers
from dockwise.ingest import portwatch

logger = logging.getLogger(__name__)

MIN_HISTORY_DAYS = 400
BUSY_PORT_MIN_DAILY_CALLS = 3.0
# v2's Ensemble is 0.6 Prophet + 0.4 XGBoost in four versions (see legacy.py): v2_api, the call forecast its
# API returned, with chokepoint traffic in XGBoost; v2_page, the calls behind the score its page showed, which
# adds momentum; v2_backtest, what its backtest scored, with fading momentum and no chokepoints; and v2_blend,
# with neither. xgboost is without chokepoints and v2_api_xgboost with them.
LEGACY_MODELS = ("prophet", "xgboost", "arima", "v2_api_xgboost", "v2_api", "v2_page", "v2_backtest", "v2_blend")
LEGACY_PAIRS = (*((m, "weekday_profile") for m in LEGACY_MODELS),
                ("v2_api_xgboost", "xgboost"), ("v2_api", "v2_blend"),
                ("v2_api", "prophet"), ("v2_api", "v2_api_xgboost"), ("v2_api", "mean_90"),
                ("v2_page", "v2_api"), ("v2_page", "prophet"), ("v2_page", "mean_90"),
                ("v2_backtest", "v2_blend"), ("v2_backtest", "prophet"))
PAGE_MIN_STD = 2.0  # the floor v2's API put on the Ensemble's scale (its backtest used 1.0)
# The weekly tier and week_MAE are about the next 7 days' total calls (v2's weekly label), and the
# tier's cut points are trailing 7-day totals, so both read the first 7 days of each forecast.
WEEK_DAYS = 7
TIER_HISTORY_DAYS = 365  # the cut points come from the past year of weekly totals


# ── data ──────────────────────────────────────────────────────────────────────


def load_matrix(top_ports: int = 0) -> pd.DataFrame:
    """Daily port calls as a (date x port) matrix, busiest port first."""
    df = portwatch.load_daily_ports()
    wide = df.pivot(index="date", columns="portname", values="portcalls").sort_index().asfreq("D")
    if wide.isna().any().any():
        gaps = int(wide.isna().sum().sum())
        raise ValueError(
            f"{gaps} port-days are missing. Refusing to zero-fill: an unpublished day is not a zero."
        )
    order = wide.mean().sort_values(ascending=False).index
    if top_ports:
        order = order[:top_ports]
    return wide[order]


def _oracle_rate(values: np.ndarray, half_window: int = 14) -> np.ndarray:
    """Leave-one-out centred mean: the level a forecaster with hindsight would use."""
    n = values.shape[0]
    padded = np.vstack([np.zeros((1, values.shape[1])), np.cumsum(values, axis=0)])
    out = np.full(values.shape, np.nan)
    for i in range(half_window, n - half_window):
        total = padded[i + half_window + 1] - padded[i - half_window]
        out[i] = (total - values[i]) / (2 * half_window)
    return out


# ── backtest ──────────────────────────────────────────────────────────────────


def _baseline_frame(
    wide: pd.DataFrame, origins: list[int], horizon: int, lag_days: int
) -> pd.DataFrame:
    values = wide.to_numpy(float)
    dates = wide.index
    ports = wide.columns.to_numpy()
    n_ports = len(ports)
    oracle = _oracle_rate(values)
    steps = np.arange(lag_days + 1, lag_days + horizon + 1)
    frames = []
    for t in origins:
        hist = values[: t - lag_days + 1]
        target_idx = np.arange(t + 1, t + horizon + 1)
        frame = {
            "port": np.tile(ports, horizon),
            "origin": np.repeat(dates[t], horizon * n_ports),
            "target": np.repeat(dates[target_idx], n_ports),
            "h": np.repeat(np.arange(1, horizon + 1), n_ports),
            "y": values[target_idx].ravel(),
            "scale": np.tile(bl.seasonal_naive_scale(hist), horizon),
            "oracle_rate": oracle[target_idx].ravel(),
        }
        for name, fn in bl.BASELINES.items():
            frame[f"yhat_{name}"] = np.maximum(fn(hist, steps), 0.0).ravel()
        for level in (80, 95):
            lo, hi = bl.poisson_interval(frame["yhat_weekday_profile"], level / 100)
            frame[f"lo{level}_weekday_profile"] = lo
            frame[f"hi{level}_weekday_profile"] = hi
        # Model-independent weekly tier cut points, frozen at the origin.
        recent = hist[-(TIER_HISTORY_DAYS + WEEK_DAYS - 1):]
        csum = np.vstack([np.zeros((1, n_ports)), np.cumsum(recent, axis=0)])
        weekly = csum[WEEK_DAYS:] - csum[:-WEEK_DAYS]
        low_cut, high_cut = tiers.trailing_cuts(weekly)
        frame["week_low_cut"] = np.tile(low_cut, horizon)
        frame["week_high_cut"] = np.tile(high_cut, horizon)
        frames.append(pd.DataFrame(frame))
    return pd.concat(frames, ignore_index=True)


def _legacy_tasks(
    wide: pd.DataFrame, chokepoints: dict[str, pd.DataFrame], origins: list[int], horizon: int,
    lag_days: int, n_ports: int,
) -> list[tuple]:
    """One task per port and origin. Ports and chokepoints both end at the last day known at the origin."""
    dates = wide.index
    ports = list(wide.columns[:n_ports])
    tasks = []
    for t in origins:
        end = t - lag_days + 1
        known = {name: s[s["date"] <= dates[end - 1]] for name, s in chokepoints.items()}
        for port in ports:
            tasks.append(
                (
                    port,
                    str(dates[t].date()),
                    dates[:end].to_numpy(),
                    wide[port].to_numpy(float)[:end],
                    lag_days,
                    horizon,
                    known,
                )
            )
    return tasks


def _run_legacy(
    wide: pd.DataFrame, origins: list[int], horizon: int, lag_days: int, n_ports: int
) -> tuple[pd.DataFrame, list[dict]]:
    from dockwise.evaluation import legacy

    chokepoints = legacy.chokepoint_series(portwatch.load_daily_chokepoints())
    behind = [name for name, s in chokepoints.items() if s["date"].max() < wide.index[max(origins) - lag_days]]
    if behind:
        raise ValueError(f"chokepoint data ends before the last origin: {behind}")
    tasks = _legacy_tasks(wide, chokepoints, origins, horizon, lag_days, n_ports)
    workers = max(1, (os.cpu_count() or 2) - 2)
    logger.info("v2 models: %d port-origins on %d workers", len(tasks), workers)
    with ProcessPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(legacy.run_port_origin, tasks, chunksize=4))

    failures = [r for r in results if r["error"]]
    rows = []
    for r in results:
        if r["error"]:
            continue
        for i in range(horizon):
            rows.append(
                {
                    "port": r["port"],
                    "origin": pd.Timestamp(r["origin"]),
                    "h": i + 1,
                    "v2_expected": r["expected"],
                    "v1_std": r["v1_std"],
                    "v2_std": r["v2_std"],
                    "yhat_prophet": r["prophet"][i],
                    "lo80_prophet": r["prophet_lo"][i],
                    "hi80_prophet": r["prophet_hi"][i],
                    "yhat_xgboost": r["xgboost"][i],
                    "lo95_xgboost": r["xgboost_lo"][i],
                    "hi95_xgboost": r["xgboost_hi"][i],
                    "page_mean": r["page_mean"],
                    "page_std": r["page_std"],
                    **{f"yhat_{m}": r[m][i] for m in ("arima", "v2_api_xgboost", "v2_api", "v2_page",
                                                      "v2_backtest", "v2_blend")},
                }
            )
    return pd.DataFrame(rows), failures


# ── summaries ─────────────────────────────────────────────────────────────────


def _skill_ci(se_model: np.ndarray, se_ref: np.ndarray, clusters: np.ndarray) -> tuple[float, float]:
    """95% CI of the MSE skill score (1 - MSE_model / MSE_ref), resampling origins."""
    per = (
        pd.DataFrame({"c": clusters, "m": se_model, "r": se_ref})
        .groupby("c")[["m", "r"]]
        .sum()
        .to_numpy()
    )
    rng = np.random.default_rng(7)
    picks = rng.integers(0, len(per), size=(2000, len(per)))
    sums = per[picks].sum(axis=1)
    skill = 1.0 - sums[:, 0] / sums[:, 1]
    return float(np.quantile(skill, 0.025)), float(np.quantile(skill, 0.975))


def first_week(df: pd.DataFrame) -> pd.DataFrame:
    """The first WEEK_DAYS days of each (port, origin) forecast, kept only where all are there.

    The weekly tier and week_MAE are totals over exactly these days. Forecasts shorter than a
    week have no such total, so they are refused rather than summed over fewer days.
    """
    if df.empty:
        return df
    longest = int(df["h"].max())
    if longest < WEEK_DAYS:
        raise ValueError(f"the weekly tier and week_MAE need forecasts of at least {WEEK_DAYS} days ahead; "
                         f"these reach {longest}")
    week = df[df["h"] <= WEEK_DAYS]
    days = week.groupby(["port", "origin"])["h"].transform("nunique")
    return week[days == WEEK_DAYS]


def point_table(df: pd.DataFrame, models: list[str], reference: str = "seasonal_naive") -> pd.DataFrame:
    """Point errors per model over every row; week_MAE is on the first week's totals (`first_week`)."""
    y = df["y"].to_numpy(float)
    scale = df["scale"].to_numpy(float)
    clusters = df["origin"].to_numpy()
    se_ref = (y - df[f"yhat_{reference}"].to_numpy(float)) ** 2
    weekly = first_week(df).groupby(["port", "origin"])[["y"] + [f"yhat_{m}" for m in models]].sum()
    rows = []
    for m in models:
        yhat = df[f"yhat_{m}"].to_numpy(float)
        se = (y - yhat) ** 2
        lo, hi = _skill_ci(se, se_ref, clusters)
        rows.append(
            {
                "model": m,
                "MAE": mt.mae(y, yhat),
                "RMSE": mt.rmse(y, yhat),
                "WAPE": mt.wape(y, yhat),
                "MASE": mt.mase(y, yhat, scale),
                "bias": float(np.mean(yhat - y)),
                "week_MAE": mt.mae(weekly["y"].to_numpy(), weekly[f"yhat_{m}"].to_numpy()),
                "skill_vs_naive": 1.0 - se.sum() / se_ref.sum(),
                "skill_lo": lo,
                "skill_hi": hi,
            }
        )
    return pd.DataFrame(rows).sort_values("RMSE").reset_index(drop=True)


def paired_table(df: pd.DataFrame, pairs: tuple[tuple[str, str], ...]) -> pd.DataFrame:
    """RMSE of one model minus another on the same rows, with a 95% interval from resampling origins."""
    rng = np.random.default_rng(7)
    rows = []
    for a, b in pairs:
        per = (pd.DataFrame({"c": df["origin"], "a": (df["y"] - df[f"yhat_{a}"]) ** 2,
                             "b": (df["y"] - df[f"yhat_{b}"]) ** 2, "n": 1})
               .groupby("c")[["a", "b", "n"]].sum().to_numpy(float))
        sums = per[rng.integers(0, len(per), size=(4000, len(per)))].sum(axis=1)
        diff = np.sqrt(sums[:, 0] / sums[:, 2]) - np.sqrt(sums[:, 1] / sums[:, 2])
        total = per.sum(axis=0)
        rows.append({"model": a, "minus": b,
                     "rmse_diff": float(np.sqrt(total[0] / total[2]) - np.sqrt(total[1] / total[2])),
                     "lo": float(np.quantile(diff, 0.025)), "hi": float(np.quantile(diff, 0.975))})
    return pd.DataFrame(rows)


def noise_floor(df: pd.DataFrame, models: list[str]) -> dict:
    """How close the best model is to the error of someone who already knows the level."""
    sub = df.dropna(subset=["oracle_rate"])
    if sub.empty:
        return {}
    y = sub["y"].to_numpy(float)
    rate = sub["oracle_rate"].to_numpy(float)
    _, poisson_rmse = mt.poisson_noise_floor(rate)
    best = min(models, key=lambda m: mt.rmse(y, sub[f"yhat_{m}"].to_numpy(float)))
    return {
        "rows": int(len(sub)),
        "poisson_theory_rmse": poisson_rmse,
        "oracle_level_rmse": mt.rmse(y, rate),
        "best_model": best,
        "best_model_rmse": mt.rmse(y, sub[f"yhat_{best}"].to_numpy(float)),
        "dispersion_var_over_mean": float(np.mean((y - rate) ** 2) / np.mean(rate)),
    }


def interval_table(df: pd.DataFrame) -> pd.DataFrame:
    specs = [
        ("weekday_profile (Poisson)", "weekday_profile", 80, 80),
        ("weekday_profile (Poisson)", "weekday_profile", 95, 95),
        ("prophet (v2 reads it as 95%)", "prophet", 80, 80),
        ("xgboost (+/-1.96 in-sample std)", "xgboost", 95, 95),
    ]
    rows = []
    for label, model, level, nominal in specs:
        lo_col, hi_col = f"lo{level}_{model}", f"hi{level}_{model}"
        if lo_col not in df:
            continue
        sub = df.dropna(subset=[lo_col, hi_col])
        if sub.empty:
            continue
        y, lo, hi = (sub[c].to_numpy(float) for c in ("y", lo_col, hi_col))
        rows.append(
            {
                "interval": label,
                "nominal": f"{nominal}%",
                "coverage": mt.coverage(y, lo, hi),
                "mean_width": float(np.mean(hi - lo)),
                "rows": len(sub),
            }
        )
    return pd.DataFrame(rows)


def v2_tier_table(
    df: pd.DataFrame, models: list[str], std_col: str, centre_col: str = "v2_expected"
) -> tuple[pd.DataFrame, dict]:
    """Tier accuracy under v2's own label, next to the trivial always-MEDIUM forecaster."""
    sub = df.dropna(subset=[centre_col, std_col])
    expected = sub[centre_col].to_numpy(float)
    std = sub[std_col].to_numpy(float)
    actual = tiers.v2_tier(sub["y"].to_numpy(float), expected, std)
    base = {
        "rows": int(len(sub)),
        "actual_LOW": float(np.mean(actual == tiers.LOW)),
        "actual_MEDIUM": float(np.mean(actual == tiers.MEDIUM)),
        "actual_HIGH": float(np.mean(actual == tiers.HIGH)),
    }
    rows = [
        {
            "model": "always MEDIUM",
            "tier_accuracy": base["actual_MEDIUM"],
            "kappa": 0.0,
            "HIGH_recall": 0.0,
            "pred_MEDIUM_share": 1.0,
        }
    ]
    for m in models:
        pred = tiers.v2_tier(sub[f"yhat_{m}"].to_numpy(float), expected, std)
        high = actual == tiers.HIGH
        rows.append(
            {
                "model": m,
                "tier_accuracy": float(np.mean(pred == actual)),
                "kappa": mt.cohen_kappa(actual, pred),
                "HIGH_recall": float(np.mean(pred[high] == tiers.HIGH)) if high.any() else float("nan"),
                "pred_MEDIUM_share": float(np.mean(pred == tiers.MEDIUM)),
            }
        )
    table = pd.DataFrame(rows).sort_values("tier_accuracy", ascending=False).reset_index(drop=True)
    return table, base


def weekly_tier_table(df: pd.DataFrame, models: list[str]) -> tuple[pd.DataFrame, dict]:
    """A label that does not depend on any model: next week's total vs the port's own past year.

    The week is the first WEEK_DAYS days of each forecast (`first_week`), matching the cut
    points, which are trailing WEEK_DAYS-day totals; a longer horizon does not stretch it.
    """
    cols = ["y"] + [f"yhat_{m}" for m in models]
    week = first_week(df).groupby(["port", "origin"]).agg(
        {**{c: "sum" for c in cols}, "week_low_cut": "first", "week_high_cut": "first"}
    )
    # A port whose cut points coincide has no meaningful tiers (too little traffic).
    week = week[week["week_high_cut"] > week["week_low_cut"]]
    low, high = week["week_low_cut"].to_numpy(), week["week_high_cut"].to_numpy()
    actual = tiers.quantile_tier(week["y"].to_numpy(), low, high)
    base = {
        "port_weeks": int(len(week)),
        "actual_LOW": float(np.mean(actual == tiers.LOW)),
        "actual_MEDIUM": float(np.mean(actual == tiers.MEDIUM)),
        "actual_HIGH": float(np.mean(actual == tiers.HIGH)),
    }
    rows = [{"model": "always MEDIUM", "tier_accuracy": base["actual_MEDIUM"], "weighted_kappa": 0.0}]
    for m in models:
        pred = tiers.quantile_tier(week[f"yhat_{m}"].to_numpy(), low, high)
        rows.append(
            {
                "model": m,
                "tier_accuracy": float(np.mean(pred == actual)),
                "weighted_kappa": mt.cohen_kappa(actual, pred, quadratic=True),
            }
        )
    table = pd.DataFrame(rows).sort_values("weighted_kappa", ascending=False).reset_index(drop=True)
    return table, base


def _md(table: pd.DataFrame, digits: int = 3) -> str:
    if table.empty:
        return "_no rows_\n"
    fmt = table.copy()
    for col in fmt.columns:
        if pd.api.types.is_float_dtype(fmt[col]):
            fmt[col] = fmt[col].map(lambda v: "" if pd.isna(v) else f"{v:.{digits}f}")
    header = "| " + " | ".join(fmt.columns) + " |"
    rule = "|" + "|".join("---" for _ in fmt.columns) + "|"
    body = ["| " + " | ".join(str(v) for v in row) + " |" for row in fmt.to_numpy()]
    return "\n".join([header, rule, *body]) + "\n"


# ── entry point ───────────────────────────────────────────────────────────────


def backtest(
    *,
    n_origins: int = 52,
    horizon: int = 7,
    lag_days: int = 0,
    top_ports: int = 0,
    legacy: bool = False,
    legacy_ports: int = 20,
    legacy_origins: int = 26,
    tag: str = "default",
) -> Path:
    if horizon < WEEK_DAYS:
        raise ValueError(f"horizon must be at least {WEEK_DAYS} days: the report's weekly tier and week_MAE "
                         f"are next-week totals; got {horizon}")
    if legacy:
        from dockwise.evaluation.legacy import ensure_openmp

        ensure_openmp()

    wide = load_matrix(top_ports)
    n = len(wide)
    last_origin = n - 1 - horizon
    origins = [last_origin - 7 * k for k in range(n_origins)][::-1]
    origins = [t for t in origins if t - lag_days >= MIN_HISTORY_DAYS]
    if not origins:
        raise ValueError("not enough history for a single origin")
    logger.info(
        "backtest: %d ports, %d origins (%s .. %s), horizon %d, lag %d",
        wide.shape[1], len(origins), wide.index[origins[0]].date(),
        wide.index[origins[-1]].date(), horizon, lag_days,
    )

    df = _baseline_frame(wide, origins, horizon, lag_days)
    baseline_models = list(bl.BASELINES)
    failures: list[dict] = []
    if legacy:
        legacy_df, failures = _run_legacy(
            wide, origins[-legacy_origins:], horizon, lag_days, min(legacy_ports, wide.shape[1])
        )
        df = df.merge(legacy_df, on=["port", "origin", "h"], how="left")

    out_dir = config.PROCESSED / "backtests" / tag
    out_dir.mkdir(parents=True, exist_ok=True)
    df.to_parquet(out_dir / "predictions.parquet", index=False)

    mean_calls = wide.mean()
    busy = set(mean_calls[mean_calls >= BUSY_PORT_MIN_DAILY_CALLS].index)
    all_table = point_table(df, baseline_models)
    busy_df = df[df["port"].isin(busy)]
    busy_table = point_table(busy_df, baseline_models)
    by_h = (
        df.assign(
            ae_naive=(df["y"] - df["yhat_seasonal_naive"]).abs(),
            ae_profile=(df["y"] - df["yhat_weekday_profile"]).abs(),
        )
        .groupby("h")[["ae_naive", "ae_profile"]]
        .mean()
        .reset_index()
        .rename(columns={"ae_naive": "MAE_seasonal_naive", "ae_profile": "MAE_weekday_profile"})
    )
    week_table, week_base = weekly_tier_table(busy_df, baseline_models)
    floor_all = noise_floor(df, baseline_models)
    floor_busy = noise_floor(busy_df, baseline_models)

    lines = [
        f"# Backtest report: `{tag}`",
        "",
        f"- Ports: {wide.shape[1]} ({len(busy)} with at least {BUSY_PORT_MIN_DAILY_CALLS:g} calls/day)",
        f"- Origins: {len(origins)} weekly, {wide.index[origins[0]].date()} to {wide.index[origins[-1]].date()}",
        f"- Horizon: {horizon} days. Publication lag hidden at each origin: {lag_days} days",
        f"- Data: PortWatch daily port calls through {wide.index[-1].date()}",
        "",
        "Skill is `1 - MSE / MSE(seasonal_naive)`; the bracket is a 95% interval from "
        "resampling whole origins. MASE below 1 beats same-weekday-last-week.",
        "",
        "## 1. Point forecasts, all ports",
        "",
        _md(all_table),
        f"## 2. Point forecasts, the {len(busy)} busy ports",
        "",
        _md(busy_table),
        "## 3. Error by horizon, all ports",
        "",
        _md(by_h),
        "## 4. How much signal is there to find?",
        "",
        "`oracle_level_rmse` is the error of a forecaster that already knows each day's "
        "surrounding 4-week average. `poisson_theory_rmse` is what pure Poisson noise "
        "around that level would give. If the best model is close to both, the remaining "
        "error is arrival noise and no model will remove it.",
        "",
        _md(pd.DataFrame([{"segment": "all ports", **floor_all}, {"segment": "busy ports", **floor_busy}])),
        "## 5. Model-independent weekly tier (busy ports)",
        "",
        f"Label: the next {WEEK_DAYS} days' total calls (the first {WEEK_DAYS} days of a longer "
        "forecast) against the 20th and 80th percentile of the port's own trailing-year weekly "
        "totals, frozen at the origin.",
        "",
        f"Actual mix: LOW {week_base['actual_LOW']:.1%}, MEDIUM {week_base['actual_MEDIUM']:.1%}, "
        f"HIGH {week_base['actual_HIGH']:.1%} over {week_base['port_weeks']} port-weeks.",
        "",
        _md(week_table),
    ]

    summary: dict = {
        "tag": tag,
        "ports": int(wide.shape[1]),
        "origins": len(origins),
        "horizon": horizon,
        "lag_days": lag_days,
        "data_through": str(wide.index[-1].date()),
        "point_all": all_table.to_dict("records"),
        "point_busy": busy_table.to_dict("records"),
        "noise_floor_all": floor_all,
        "noise_floor_busy": floor_busy,
        "weekly_tier_busy": {"base": week_base, "table": week_table.to_dict("records")},
    }

    if legacy:
        sub = df.dropna(subset=["yhat_v2_backtest"])
        models = baseline_models + list(LEGACY_MODELS)
        legacy_table = point_table(sub, models)
        paired = paired_table(sub, LEGACY_PAIRS)
        v2_table, v2_base = v2_tier_table(sub, models, "v2_std")
        v1_table, v1_base = v2_tier_table(sub, ["prophet", "seasonal_naive", "weekday_profile"], "v1_std")
        pe_table, pe_base = v2_tier_table(sub.assign(scale=sub["v2_std"].clip(lower=PAGE_MIN_STD)),
                                          ["v2_page", "v2_api", "weekday_profile"], "scale", "page_mean")
        ps_table, ps_base = v2_tier_table(sub, ["prophet", "v2_api_xgboost", "arima", "weekday_profile"],
                                          "page_std", "page_mean")
        intervals = interval_table(sub)
        lw_table, lw_base = weekly_tier_table(sub, models)
        attempted = min(legacy_ports, wide.shape[1]) * min(legacy_origins, len(origins))
        lines += [
            f"## 6. v2 models against baselines ({sub['port'].nunique()} busiest ports, "
            f"{sub['origin'].nunique()} origins, {len(sub)} predictions)",
            "",
            f"Port-origins attempted: {attempted}. Failed: {len(failures)}.",
            "",
            _md(legacy_table),
            "`v2_api` is the call forecast v2's API returned for its Ensemble (0.6 Prophet + 0.4 XGBoost, with "
            "traffic at four chokepoints as inputs to XGBoost, `v2_api_xgboost`). `v2_page` is the call count "
            "behind the score its page showed: `v2_api` plus momentum. `v2_backtest` is what v2's own backtest "
            "scored: no chokepoints, and momentum that fades over the week. `v2_blend` has neither.",
            "",
            "Paired differences in RMSE, 95% intervals from resampling whole origins:",
            "",
            _md(paired),
            "## 7. Tier accuracy under v2's own label",
            "",
            "Label exactly as `legacy/backend/backtest.py`: centre = Prophet's value for the "
            "origin day, scale = residual std of an 80/20 Prophet fit, tiers at score 33 and 67.",
            "",
            f"Actual mix: LOW {v2_base['actual_LOW']:.1%}, MEDIUM {v2_base['actual_MEDIUM']:.1%}, "
            f"HIGH {v2_base['actual_HIGH']:.1%}.",
            "",
            _md(v2_table),
            "### Same, with the v1 scale (Prophet interval width / 3.92)",
            "",
            f"Actual mix: LOW {v1_base['actual_LOW']:.1%}, MEDIUM {v1_base['actual_MEDIUM']:.1%}, "
            f"HIGH {v1_base['actual_HIGH']:.1%}.",
            "",
            _md(v1_table),
            "### The tiers v2's page showed",
            "",
            "Centre = the mean of the last 90 days. The actual tier puts the day's calls on the same scale.",
            "",
            f"Ensemble (scale = the 80/20 residual std, at least {PAGE_MIN_STD:g}). Actual mix: "
            f"LOW {pe_base['actual_LOW']:.1%}, MEDIUM {pe_base['actual_MEDIUM']:.1%}, "
            f"HIGH {pe_base['actual_HIGH']:.1%}.",
            "",
            _md(pe_table),
            "Single models (scale = the std of the last 90 days). Actual mix: "
            f"LOW {ps_base['actual_LOW']:.1%}, MEDIUM {ps_base['actual_MEDIUM']:.1%}, "
            f"HIGH {ps_base['actual_HIGH']:.1%}.",
            "",
            _md(ps_table),
            "## 8. Prediction intervals",
            "",
            _md(intervals),
            "## 9. Model-independent weekly tier, v2 subset",
            "",
            f"Actual mix: LOW {lw_base['actual_LOW']:.1%}, MEDIUM {lw_base['actual_MEDIUM']:.1%}, "
            f"HIGH {lw_base['actual_HIGH']:.1%} over {lw_base['port_weeks']} port-weeks.",
            "",
            _md(lw_table),
        ]
        if failures:
            lines += ["## Failures", ""] + [
                f"- {f['port']} @ {f['origin']}: {f['error']}" for f in failures[:20]
            ]
        summary.update(
            legacy_point=legacy_table.to_dict("records"),
            legacy_paired=paired.to_dict("records"),
            v2_tier={"base": v2_base, "table": v2_table.to_dict("records")},
            v1_tier={"base": v1_base, "table": v1_table.to_dict("records")},
            page_tier_ensemble={"base": pe_base, "table": pe_table.to_dict("records")},
            page_tier_single={"base": ps_base, "table": ps_table.to_dict("records")},
            intervals=intervals.to_dict("records"),
            legacy_weekly_tier={"base": lw_base, "table": lw_table.to_dict("records")},
            legacy_failures=len(failures),
            legacy_attempted=attempted,
        )

    report = out_dir / "report.md"
    report.write_text("\n".join(lines))
    (out_dir / "summary.json").write_text(json.dumps(summary, indent=2, default=str))
    return report
