"""Re-run the v2 models inside the v3 backtest, exactly as v2's own backtest.py scored them.

Nothing here is a recommendation. It exists so v2's reported numbers can be
checked against proper baselines on identical ports, origins and labels.
The model classes are imported from the untouched v2 source tree.
"""

from __future__ import annotations

import logging
import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd

V2_BACKEND = Path(__file__).resolve().parents[3] / "legacy" / "backend"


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


def run_port_origin(task: tuple[str, str, np.ndarray, np.ndarray, int, int]) -> dict:
    """One (port, origin): mirrors legacy/backend/backtest.py lines 79-190.

    `task` = (port, origin_iso, dates, values, lag_days, horizon). `values` ends
    at the last observed day. Returns per-horizon forecasts plus the label
    parameters v2 used (origin-day expectation and the two std estimates).
    """
    port, origin, dates, values, lag_days, horizon = task
    _quiet()
    if str(V2_BACKEND) not in sys.path:
        sys.path.insert(0, str(V2_BACKEND))
    from forecasting import ProphetModel, XGBoostModel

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

        p = pf["yhat"].to_numpy(float)
        x = xf["yhat"].to_numpy(float)
        decay = np.maximum(0.0, 1.0 - np.arange(horizon) * 0.15)
        out.update(
            expected=expected,
            v1_std=v1_std,
            v2_std=v2_std,
            prophet=p,
            prophet_lo=pf["yhat_lower"].to_numpy(float),
            prophet_hi=pf["yhat_upper"].to_numpy(float),
            xgboost=x,
            xgboost_lo=xf["yhat_lower"].to_numpy(float),
            xgboost_hi=xf["yhat_upper"].to_numpy(float),
            # The Ensemble forecast v2's API returned to the page (legacy/backend/api.py) ...
            v2_blend=np.maximum(0.6 * p + 0.4 * x, 0.0),
            # ... and the one its backtest and saved daily predictions used, with decaying momentum
            # (legacy/backend/backtest.py, save_predictions_v2.py).
            v2_ensemble=np.maximum(0.6 * p + 0.4 * x + momentum * decay, 0.0),
        )
    except Exception as exc:  # counted and reported by the caller, never dropped silently
        out["error"] = f"{type(exc).__name__}: {exc}"
    return out
