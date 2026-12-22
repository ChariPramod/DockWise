"""Re-run the v2 models inside the v3 backtest, as v2's API, page and backtest.py each used them.

Nothing here is a recommendation. It exists so v2's reported numbers can be
checked against proper baselines on identical ports, origins and labels.
The model classes are imported from the untouched v2 source tree.
"""

from __future__ import annotations

import logging
import os
import sys
import warnings
from pathlib import Path

import numpy as np
import pandas as pd

V2_BACKEND = Path(__file__).resolve().parents[3] / "legacy" / "backend"

# Traffic v2's API also gave XGBoost (LEADING_CHOKEPOINTS in legacy/backend/api.py). Its backtest did not.
V2_CHOKEPOINTS = ("Suez Canal", "Panama Canal", "Strait of Hormuz", "Malacca Strait")


def chokepoint_series(daily: pd.DataFrame) -> dict[str, pd.DataFrame]:
    """`n_total` per day for each of v2's chokepoints, as get_chokepoint_daily_series built it: missing days are 0."""
    out = {}
    for name in V2_CHOKEPOINTS:
        s = daily.loc[daily["portname"].str.strip() == name].drop_duplicates("date").set_index("date")["n_total"]
        if s.empty:
            raise ValueError(f"no chokepoint data for {name}")
        out[name] = s.astype(float).resample("D").sum().rename_axis("date").reset_index()
    return out


def ensure_openmp() -> None:
    """Make XGBoost importable on macOS without Homebrew.

    The macOS XGBoost wheel links against libomp but does not ship it. scikit-learn
    does ship one, and dyld only honours DYLD_LIBRARY_PATH at process start, so
    re-exec once with the path set. No-op everywhere else.
    """
    if sys.platform != "darwin" or os.environ.get("DOCKWISE_OMP_REEXEC"):
        return
    try:
        import xgboost  # noqa: F401

        return
    except Exception:
        pass
    import sklearn

    dylibs = Path(sklearn.__file__).parent / ".dylibs"
    if not (dylibs / "libomp.dylib").exists():
        return
    env = dict(os.environ)
    env["DYLD_LIBRARY_PATH"] = f"{dylibs}:{env.get('DYLD_LIBRARY_PATH', '')}".rstrip(":")
    env["DOCKWISE_OMP_REEXEC"] = "1"
    os.execve(sys.executable, [sys.executable, *sys.argv], env)


def _quiet() -> None:
    for name in ("cmdstanpy", "prophet", "forecasting"):
        logging.getLogger(name).setLevel(logging.ERROR)
        logging.getLogger(name).propagate = False


def _prophet_frame(train: pd.DataFrame) -> tuple[pd.DataFrame, str]:
    frame = train[["date", "portcalls"]].rename(columns={"date": "ds", "portcalls": "y"})
    frame["y"] = pd.to_numeric(frame["y"], errors="coerce").fillna(0).clip(lower=0)
    mode = "multiplicative" if frame["y"].min() > 0 else "additive"
    return frame, mode


def _new_prophet(mode: str):
    from prophet import Prophet

    return Prophet(
        yearly_seasonality=True,
        weekly_seasonality=True,
        daily_seasonality=False,
        seasonality_mode=mode,
        changepoint_prior_scale=0.05,
        uncertainty_samples=200,
    )


def run_port_origin(task: tuple[str, str, np.ndarray, np.ndarray, int, int, dict[str, pd.DataFrame]]) -> dict:
    """One (port, origin): mirrors legacy/backend/backtest.py lines 79-190.

    `task` = (port, origin_iso, dates, values, lag_days, horizon, chokepoints). `values`
    ends at the last observed day, and so must every chokepoint series. Returns per-horizon forecasts plus the label
    parameters v2 used (origin-day expectation and the two std estimates).
    """
    port, origin, dates, values, lag_days, horizon, chokepoints = task
    _quiet()
    if str(V2_BACKEND) not in sys.path:
        sys.path.insert(0, str(V2_BACKEND))
    from forecasting import ARIMAModel, ProphetModel, XGBoostModel

    train = pd.DataFrame({"date": pd.to_datetime(dates), "portcalls": values.astype(float)})
    out: dict = {"port": port, "origin": origin, "error": None}
    try:
        # Label centre: Prophet fitted on all but the last day, predicting that last day.
        frame, mode = _prophet_frame(train.iloc[:-1])
        base = _new_prophet(mode)
        base.fit(frame)
        bp = base.predict(pd.DataFrame({"ds": [train["date"].iloc[-1]]}))
        expected = float(max(bp["yhat"].iloc[0], 0))
        lower = float(max(bp["yhat_lower"].iloc[0], 0))
        upper = float(max(bp["yhat_upper"].iloc[0], 0))
        # v1 scale: Prophet's interval width read as if it were a 95% interval.
        v1_std = max((upper - lower) / (2 * 1.96), 1.0)

        # v2 scale: residual std of an 80%-fit over the remaining 20%.
        try:
            split = int(len(train) * 0.8)
            frame80, mode80 = _prophet_frame(train.iloc[:split])
            m80 = _new_prophet(mode80)
            m80.fit(frame80)
            val = m80.predict(pd.DataFrame({"ds": train.iloc[split:]["date"].values}))
            resid = train.iloc[split:]["portcalls"].values - np.maximum(val["yhat"].values, 0)
            v2_std = max(float(np.std(resid)), 1.0)
        except Exception:
            v2_std = v1_std

        vals = train["portcalls"].values
        momentum = float(np.mean(np.diff(vals[-4:]))) if len(vals) >= 4 else 0.0

        total = lag_days + horizon
        prophet = ProphetModel()
        prophet.fit(train)
        pf = prophet.predict(horizon=total).tail(horizon)
        xgb = XGBoostModel()
        xgb.fit(train)
        xf = xgb.predict(horizon=total).tail(horizon)
        api_xgb = XGBoostModel()
        api_xgb.fit(train, chokepoint_data=chokepoints)
        api_x = api_xgb.predict(horizon=total)["yhat"].tail(horizon).to_numpy(float)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")  # statsmodels warns on many of the orders v2's grid tries
            arima = ARIMAModel().fit(train).predict(horizon=total)["yhat"].tail(horizon).to_numpy(float)

        p = pf["yhat"].to_numpy(float)
        x = xf["yhat"].to_numpy(float)
        decay = np.maximum(0.0, 1.0 - np.arange(horizon) * 0.15)
        api = np.maximum(0.6 * p + 0.4 * api_x, 0.0)
        out.update(
            # Centre and one of the two scales of the score on v2's page (legacy/backend/api.py).
            page_mean=float(vals[-90:].mean()),
            page_std=float(vals[-90:].std()),
            expected=expected,
            v1_std=v1_std,
            v2_std=v2_std,
            prophet=p,
            prophet_lo=pf["yhat_lower"].to_numpy(float),
            prophet_hi=pf["yhat_upper"].to_numpy(float),
            xgboost=x,
            xgboost_lo=xf["yhat_lower"].to_numpy(float),
            xgboost_hi=xf["yhat_upper"].to_numpy(float),
            arima=arima,
            # The call forecasts v2's API returned: XGBoost with chokepoint traffic, and the Ensemble of
            # that and Prophet. The page did not show them.
            v2_api_xgboost=api_x,
            v2_api=api,
            # The calls behind the Ensemble's score, which the page did show: momentum that does not fade.
            v2_page=np.maximum(api + momentum, 0.0),
            # As its backtest and prediction-saving script had it: no chokepoints, momentum fading over the
            # week (legacy/backend/backtest.py, save_predictions_v2.py).
            v2_backtest=np.maximum(0.6 * p + 0.4 * x + momentum * decay, 0.0),
            # Neither chokepoints nor momentum, to show what each adds.
            v2_blend=np.maximum(0.6 * p + 0.4 * x, 0.0),
        )
    except Exception as exc:  # counted and reported by the caller, never dropped silently
        out["error"] = f"{type(exc).__name__}: {exc}"
    return out
