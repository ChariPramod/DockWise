"""Features for the queue forecaster: what was known about a port at the end of a day.

The forecast is issued at the end of an ORIGIN day t, from data up to and
including t, for target days t+1 .. t+14. Every feature here is computed from
days <= t, so a row can be used for any horizon without leaking the target.
`stack` then adds the horizon and the horizon-dependent features (calendar of
the target day, the same weekday a week earlier) and the target itself.

Groups, and why each is there:

* level: the queue now and over the last few days. Queues are persistent, so
  this is most of the signal at short horizons.
* trend and spread: whether the queue is building or clearing, and how noisy it is.
* service: ships at berth and berth arrivals; a queue clears only as fast as
  berths turn over.
* mix: share of the queue that is cargo, large cargo or tankers, because they
  use different terminals.
* normal: the port's own median and 90th percentile over the trailing year.
  At longer horizons a queue drifts back towards normal; this tells the model
  where normal is.
* calendar: weekday of the target day. Season (day of year) is not a default
  feature: with less than two years of training data a tree can memorise the
  dates it saw rather than learn a season. An early development run with it
  scored far better in sample than out of sample. The
  `lean_regularised_season` candidate in model selection measures whether it
  helps (EXP-03).
* identity: port and region codes, so the pooled model can learn per-port behaviour.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

LAGS = (0, 1, 2, 3, 6, 13)
NORMAL_DAYS = 365
NORMAL_MIN_DAYS = 28

ORIGIN_FEATURES = (
    *(f"wait_lag{k}" for k in LAGS),
    "wait_max0",
    "wait_mean7",
    "wait_mean28",
    "wait_std28",
    "wait_trend7",
    "berth0",
    "berth_mean7",
    "berth_trend7",
    "queue_share0",
    "cargo_share7",
    "large_share7",
    "tanker_share7",
    "arrivals_mean7",
    "wait_hours_mean7",
    "normal_p50",
    "normal_p90",
    "level_vs_normal",
    "port_code",
    "region_code",
)
HORIZON_FEATURES = ("horizon", "same_weekday", "dow_target")
SEASON_FEATURES = ("doy_sin", "doy_cos")  # not in FEATURES: added by the candidate sets that use them
FEATURES = (*ORIGIN_FEATURES, *HORIZON_FEATURES)
CATEGORICAL = ("port_code", "region_code", "dow_target")
WAIT_TOTALS = ("waits_ended", "wait_days_ended", "wait_days_sq_ended")  # waits that ended on the origin day


def _roll(g, col: str, window: int, fn: str = "mean", min_periods: int | None = None) -> pd.Series:
    mp = min_periods if min_periods is not None else max(2, window // 2)
    return g[col].transform(lambda s: getattr(s.rolling(window, min_periods=mp), fn)())


def _share(part: pd.Series, total: pd.Series) -> pd.Series:
    return (part / total.where(total > 0)).astype(float)


def origin_features(panel: pd.DataFrame) -> pd.DataFrame:
    """One row per (port, origin day), from a panel sorted by port then date with no gaps."""
    p = panel
    g = p.groupby("port", sort=False)
    f = p[["port", "date", "port_code", "region_code"]].copy()
    for k in LAGS:
        f[f"wait_lag{k}"] = g["waiting_mean"].shift(k)
    f["wait_max0"] = p["waiting_max"]
    f["wait_mean7"] = _roll(g, "waiting_mean", 7)
    f["wait_mean28"] = _roll(g, "waiting_mean", 28)
    f["wait_std28"] = _roll(g, "waiting_mean", 28, "std")
    f["wait_trend7"] = f["wait_mean7"] - f.groupby("port", sort=False)["wait_mean7"].shift(7)
    f["berth0"] = p["at_berth_mean"]
    f["berth_mean7"] = _roll(g, "at_berth_mean", 7)
    f["berth_trend7"] = f["berth_mean7"] - f.groupby("port", sort=False)["berth_mean7"].shift(7)
    f["queue_share0"] = p["queue_share"]
    w7 = f["wait_mean7"]
    for name, col in (("cargo", "waiting_cargo_mean"), ("large", "waiting_large_cargo_mean"),
                      ("tanker", "waiting_tanker_mean")):
        f[f"{name}_share7"] = _share(_roll(g, col, 7), w7)
    for name, col in (("arrivals_mean7", "berth_arrivals"), ("wait_hours_mean7", "wait_hours_mean")):
        f[name] = _roll(g, col, 7, min_periods=1) if col in p else np.nan
    # not model features: the queue_balance baseline's decay rate is computed from them
    for col in WAIT_TOTALS:
        f[col] = p.get(col, np.nan)
    f["normal_p50"] = g["waiting_mean"].transform(
        lambda s: s.rolling(NORMAL_DAYS, min_periods=NORMAL_MIN_DAYS).quantile(0.5))
    f["normal_p90"] = g["waiting_mean"].transform(
        lambda s: s.rolling(NORMAL_DAYS, min_periods=NORMAL_MIN_DAYS).quantile(0.9))
    f["level_vs_normal"] = f["wait_mean7"] - f["normal_p50"]
    return f


def stack(feats: pd.DataFrame, panel: pd.DataFrame, horizons) -> pd.DataFrame:
    """(port, origin, horizon) rows with horizon features and the target `y` (NaN past the data)."""
    g = panel.groupby("port", sort=False)["waiting_mean"]
    dates = pd.to_datetime(feats["date"])
    frames = []
    for h in horizons:
        rows = feats.copy()
        target = dates + pd.Timedelta(days=int(h))
        rows["horizon"] = int(h)
        rows["target_date"] = target.dt.date
        rows["y"] = g.shift(-int(h)).to_numpy()
        # the most recent observed day with the target's weekday
        back = 7 * int(np.ceil(h / 7)) - int(h)
        rows["same_weekday"] = g.shift(back).to_numpy()
        rows["dow_target"] = target.dt.day_of_week.astype("int8").to_numpy()
        doy = target.dt.day_of_year.to_numpy()
        rows["doy_sin"] = np.sin(2 * np.pi * doy / 365.25)
        rows["doy_cos"] = np.cos(2 * np.pi * doy / 365.25)
        frames.append(rows)
    out = pd.concat(frames, ignore_index=True)
    out["origin"] = out.pop("date")
    return out


def design(rows: pd.DataFrame, columns=FEATURES) -> pd.DataFrame:
    """The model matrix, in a fixed column order."""
    return rows[list(columns)].astype("float32")
