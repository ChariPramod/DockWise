"""Waiting time: for a ship arriving now, the chance it has to wait and for how long.

Unit: a CALL, one visit of one ship to one port. Episodes (waiting and berth
spells, `labels/episodes.py`) of the same ship at the same port less than 24
hours apart are one call, so a ship that shifts between docks on a river is
not counted as a new arrival that "did not wait". A call's wait is the total
time spent waiting before its first berth. Calls that never reach a berth
(bunkering, lightering, waiting for orders, or still waiting when the data
ends) are counted but not used as training examples; calls that began before
the data started are dropped, since their wait is unknown. A wait counts for
at most 30 days (`episodes.MAX_WAIT_DAYS`): after that the labels call the ship
idle, not queueing. The call is capped, not dropped, because on the day it
arrives nobody knows it will lie idle.

What is estimated, for a ship of a given class and length arriving on day d:

    p_wait                probability of waiting at least 2 hours
    wait_hours_p50, p90   median and 90th percentile of the wait, zeros included
    wait_hours_if_wait    median wait among ships that do wait

How (a hurdle model, because most ships at most ports do not wait at all):

    1. a gradient-boosted classifier for p_wait;
    2. gradient-boosted quantile regressions of log1p(hours) on the ships
       that waited, at several levels;
    3. the unconditional quantile at level tau is 0 when tau <= 1 - p_wait,
       else the conditional quantile at level (tau - (1 - p_wait)) / p_wait,
       interpolated between the fitted levels;
    4. a Poisson-loss regression for the mean wait, to compare with Little's law.

Features are known when the ship arrives: the port, class, length, the queue
and berth occupancy at the port over the previous days, how many calls
arrived recently, the port's recent share of waiting ships and typical wait,
season and weekday.

Baselines:
    history      per port and class, the training-period share of calls that
                 waited and the empirical wait quantiles
    recent       the share that waited over the previous 90 days at the port
    littles_law  mean wait = 24 * ships waiting / calls arriving per day,
                 both over the previous 7 days (Little's law, L = lambda * W)

Split: training calls are those that arrived more than two weeks before the
test start and had berthed by it (`resolved`): what production would have
known, without keeping only the short waits of the last few days. Calls
arriving from the test start are the test set. The two weeks before the data
ends are not scored, for the same reason: a long wait that started then may
not have ended yet. The served model is refitted by the same rule on the last
day of data.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.metrics import brier_score_loss, log_loss, roc_auc_score

from dockwise.evaluation import metrics
from dockwise.labels import episodes as episodes_mod
from dockwise.models import common

logger = logging.getLogger(__name__)

NAME = "wait_time"
VERSION = "hurdle_gbm_v1"
CALL_GAP_HOURS = 24
WAIT_MIN_HOURS = 2.0
LEVELS = (0.1, 0.25, 0.5, 0.75, 0.9, 0.95)
TEST_START = date(2025, 7, 1)
UNSCORED_TAIL_DAYS = 14
# Bootstrap blocks of 28 consecutive arrival days: a call's wait takes up to UNSCORED_TAIL_DAYS
# to resolve, calls arriving within that span wait in the same queue, and their daily losses are
# correlated (the daily p50 loss differences of the 2025-26 test calls: 0.14-0.16 at lags 7 and 14).
BOOT_BLOCK_DAYS = 2 * UNSCORED_TAIL_DAYS
RECENT_DAYS = 90
MIN_CALLS_FOR_ESTIMATE = 30
GRID_LENGTHS = (120.0, 200.0, 280.0, 360.0)
GATE_MARGIN = 0.0
FEATURES = (
    "port_code", "region_code", "is_tanker", "length_m", "large",
    "queue_prev", "queue_mean7", "berth_prev", "berth_mean7", "queue_vs_normal",
    "calls_per_day7", "recent_p_wait", "recent_log_wait",
    "month", "dow", "arrival_hour",
)
CATEGORICAL = ("port_code", "region_code", "dow")
GBM = {"max_iter": 300, "learning_rate": 0.05, "max_leaf_nodes": 31, "min_samples_leaf": 40,
       "l2_regularization": 1.0, "early_stopping": False, "random_state": 0}


# ── calls ─────────────────────────────────────────────────────────────────────


def build_calls(ep: pd.DataFrame) -> pd.DataFrame:
    """One row per call: arrival time, wait before the first berth, ship details.

    `arrival_port` is the port the call's first spell was attributed to when it
    began, and nothing later: for a call that begins with a wait, the waiting
    spell's own port, never the berth's. It is missing when that spell had no
    attributed port. `wait_hours` is zero under WAIT_MIN_HOURS and capped at
    `episodes.MAX_WAIT_HOURS`; `raw_wait_hours` is neither.
    """
    ep = ep[ep["state"].isin(["waiting", "berth"])].copy()
    ep["call_port"] = np.where(ep["state"] == "waiting", ep["port_final"], ep["port"])
    ep = ep[ep["call_port"].notna()].sort_values(["mmsi", "start"]).reset_index(drop=True)
    prev_end = ep.groupby("mmsi")["end"].shift()
    prev_port = ep.groupby("mmsi")["call_port"].shift()
    new = (prev_end.isna() | (ep["call_port"] != prev_port)
           | (ep["start"] - prev_end > pd.Timedelta(hours=CALL_GAP_HOURS)))
    ep["call"] = new.cumsum()
    berth_start = ep["start"].where(ep["state"] == "berth")
    ep["first_berth"] = berth_start.groupby(ep["call"]).transform("min")
    before = (ep["state"] == "waiting") & (ep["first_berth"].isna() | (ep["start"] < ep["first_berth"]))
    ep["wait_part"] = np.where(before, ep["hours"], 0.0)
    g = ep.groupby("call")
    calls = g.agg(
        mmsi=("mmsi", "first"), port=("call_port", "first"),
        arrival=("start", "min"),
        first_berth=("first_berth", "first"), wait_hours=("wait_part", "sum"),
        vessel_class=("vessel_class", "first"), length_m=("length_m", "max"), large=("large", "max"),
        left_censored=("left_censored", "first"), last_right_censored=("right_censored", "last"),
        last_end=("end", "max"),
    )
    # the first spell's own port, missing values included ("first" would skip a missing one)
    calls.insert(2, "arrival_port", ep.groupby("call").head(1).set_index("call")["port"])
    calls = calls.reset_index(drop=True)
    calls["berthed"] = calls["first_berth"].notna()
    calls["raw_wait_hours"] = calls["wait_hours"]
    calls["waited"] = calls["wait_hours"] >= WAIT_MIN_HOURS
    calls["wait_hours"] = np.where(calls["waited"], calls["wait_hours"].clip(upper=episodes_mod.MAX_WAIT_HOURS), 0.0)
    calls["arrival_date"] = calls["arrival"].dt.date
    return calls


def usable(calls: pd.DataFrame) -> pd.DataFrame:
    """Calls whose wait is fully observed."""
    return calls[calls["berthed"] & ~calls["left_censored"]].copy()


def resolved(calls: pd.DataFrame, cutoff: date) -> pd.DataFrame:
    """Training calls for a model fitted on `cutoff`: what would have been known by then, without bias.

    A call counts only if it arrived at least UNSCORED_TAIL_DAYS before the cutoff
    and had berthed by it. Taking every call that had berthed by the cutoff would
    keep the short waits of the last few days' arrivals and drop their long ones,
    so the most recent, most relevant training data would say waits are short.
    """
    return calls[(calls["arrival_date"] < cutoff - timedelta(days=UNSCORED_TAIL_DAYS))
                 & (calls["first_berth"] < pd.Timestamp(cutoff))]


# ── features ──────────────────────────────────────────────────────────────────


def _daily_port_context(panel: pd.DataFrame, calls: pd.DataFrame) -> pd.DataFrame:
    """Per port and day, what was known at the START of that day (previous days only).

    The panel is extended by one empty day, so the context for a ship arriving the
    day after the data ends is computed by exactly the same code as for training.
    """
    last = max(panel["date"])
    extra = panel[panel["date"] == last][["port", "port_code", "region_code"]].assign(
        date=last + timedelta(days=1))
    p = pd.concat([panel, extra], ignore_index=True).sort_values(["port", "date"])
    g = p.groupby("port", sort=False)
    ctx = p[["port", "date", "port_code", "region_code"]].copy()
    ctx["queue_prev"] = g["waiting_mean"].shift(1)
    ctx["queue_mean7"] = g["waiting_mean"].transform(lambda s: s.shift(1).rolling(7, min_periods=3).mean())
    ctx["berth_prev"] = g["at_berth_mean"].shift(1)
    ctx["berth_mean7"] = g["at_berth_mean"].transform(lambda s: s.shift(1).rolling(7, min_periods=3).mean())
    normal = g["waiting_mean"].transform(lambda s: s.shift(1).rolling(365, min_periods=28).median())
    ctx["queue_vs_normal"] = ctx["queue_mean7"] - normal
    # calls per day, each counted at the port it was attributed to on arrival: where a waiting ship
    # will berth is not known on the day, so training must not use it either (EXP-04, EXP-08)
    at = "arrival_port" if "arrival_port" in calls else "port"
    daily = calls.groupby([at, "arrival_date"]).size().rename("n").reset_index()
    daily = daily.rename(columns={at: "port", "arrival_date": "date"})
    # the recent share waiting and typical wait, from calls that had berthed (their port is known)
    done = calls[calls["berthed"]].assign(date=lambda d: d["first_berth"].dt.date)
    agg = done.groupby(["port", "date"]).agg(
        n_done=("waited", "size"), n_wait=("waited", "sum"),
        log_wait_sum=("wait_hours", lambda s: np.log1p(s[s > 0]).sum()))
    ctx = ctx.merge(daily, on=["port", "date"], how="left").merge(agg.reset_index(), on=["port", "date"],
                                                                     how="left")
    for c in ("n", "n_done", "n_wait", "log_wait_sum"):
        ctx[c] = ctx[c].fillna(0.0)
    g = ctx.groupby("port", sort=False)
    ctx["calls_per_day7"] = g["n"].transform(lambda s: s.shift(1).rolling(7, min_periods=3).mean())

    def trailing(col: str) -> pd.Series:
        return g[col].transform(lambda s: s.shift(1).rolling(RECENT_DAYS, min_periods=14).sum())

    done_n, wait_n, log_sum = trailing("n_done"), trailing("n_wait"), trailing("log_wait_sum")
    ctx["recent_p_wait"] = wait_n / done_n.where(done_n >= 5)
    ctx["recent_log_wait"] = log_sum / wait_n.where(wait_n >= 3)
    return ctx.drop(columns=["n", "n_done", "n_wait", "log_wait_sum"])


def add_features(calls: pd.DataFrame, ctx: pd.DataFrame) -> pd.DataFrame:
    out = calls.merge(ctx, left_on=["port", "arrival_date"], right_on=["port", "date"], how="inner")
    out["is_tanker"] = (out["vessel_class"] == "tanker").astype(int)
    out["large"] = out["large"].astype(int)
    out["month"] = out["arrival"].dt.month
    out["dow"] = out["arrival"].dt.day_of_week
    out["arrival_hour"] = out["arrival"].dt.hour
    return out.drop(columns=["date"])


def _x(frame: pd.DataFrame) -> pd.DataFrame:
    return frame[list(FEATURES)].astype("float32")


# ── model ─────────────────────────────────────────────────────────────────────


@dataclass
class HurdleModel:
    clf: HistGradientBoostingClassifier | None = None
    cond: dict[float, HistGradientBoostingRegressor] = field(default_factory=dict)
    mean: HistGradientBoostingRegressor | None = None

    @classmethod
    def fit(cls, train: pd.DataFrame) -> HurdleModel:
        cats = [FEATURES.index(c) for c in CATEGORICAL]
        x = _x(train)
        m = cls()
        m.clf = HistGradientBoostingClassifier(categorical_features=cats, **GBM).fit(x, train["waited"])
        waited = train[train["waited"]]
        xw, yw = _x(waited), np.log1p(waited["wait_hours"].to_numpy())
        for q in LEVELS:
            m.cond[q] = HistGradientBoostingRegressor(loss="quantile", quantile=q, categorical_features=cats,
                                                      **GBM).fit(xw, yw)
        m.mean = HistGradientBoostingRegressor(loss="poisson", categorical_features=cats, **GBM).fit(
            x, train["wait_hours"])
        return m

    def predict(self, frame: pd.DataFrame) -> pd.DataFrame:
        x = _x(frame)
        p = self.clf.predict_proba(x)[:, 1]
        cond = np.sort(np.column_stack([self.cond[q].predict(x) for q in LEVELS]), axis=1)
        out = pd.DataFrame(index=frame.index)
        out["p_wait"] = p
        out["p50"] = unconditional(p, cond, 0.5)
        out["p90"] = unconditional(p, cond, 0.9)
        out["if_wait_p50"] = np.expm1(cond[:, LEVELS.index(0.5)])
        out["mean"] = self.mean.predict(x)
        return out


def unconditional(p_wait: np.ndarray, cond_log: np.ndarray, tau: float) -> np.ndarray:
    """Quantile of the mixture 'no wait with prob 1-p, else the conditional distribution'."""
    p = np.clip(np.asarray(p_wait, dtype=float), 1e-6, 1.0)
    level = (tau - (1.0 - p)) / p
    out = np.zeros(len(p))
    pos = level > 0
    if pos.any():
        lv = np.clip(level[pos], LEVELS[0], LEVELS[-1])
        rows = cond_log[pos]
        vals = np.array([np.interp(v, LEVELS, r) for v, r in zip(lv, rows, strict=True)])
        out[pos] = np.expm1(vals)
    return out


# ── baselines ─────────────────────────────────────────────────────────────────


@dataclass
class HistoryBaseline:
    """Per port and class: training-period share waiting and empirical wait quantiles."""

    table: pd.DataFrame
    overall: dict

    @classmethod
    def fit(cls, train: pd.DataFrame) -> HistoryBaseline:
        def summarise(d: pd.DataFrame) -> pd.Series:
            w = d.loc[d["waited"], "wait_hours"]
            return pd.Series({
                "n": len(d), "p_wait": d["waited"].mean(),
                "p50": d["wait_hours"].quantile(0.5), "p90": d["wait_hours"].quantile(0.9),
                "if_wait_p50": w.median() if len(w) else 0.0, "mean": d["wait_hours"].mean(),
            })

        table = train.groupby(["port", "vessel_class"]).apply(summarise, include_groups=False)
        return cls(table, summarise(train).to_dict())

    def predict(self, frame: pd.DataFrame) -> pd.DataFrame:
        keys = pd.MultiIndex.from_arrays([frame["port"], frame["vessel_class"]])
        t = self.table.reindex(keys)
        thin = t["n"].fillna(0).to_numpy() < MIN_CALLS_FOR_ESTIMATE
        out = pd.DataFrame(index=frame.index)
        for col in ("p_wait", "p50", "p90", "if_wait_p50", "mean"):
            v = t[col].to_numpy(dtype=float)
            out[col] = np.where(thin | np.isnan(v), self.overall[col], v)
        return out


def littles_law(frame: pd.DataFrame) -> np.ndarray:
    lam = frame["calls_per_day7"].to_numpy(dtype=float)
    queue = frame["queue_mean7"].to_numpy(dtype=float)
    w = 24.0 * queue / np.where(lam > 0, lam, np.nan)
    return np.nan_to_num(w, nan=0.0)


# ── evaluation ────────────────────────────────────────────────────────────────


def _scores(y_wait: np.ndarray, waited: np.ndarray, pred: pd.DataFrame) -> dict:
    p = np.clip(pred["p_wait"].to_numpy(), 1e-4, 1 - 1e-4)
    out = {
        "brier": brier_score_loss(waited, p),
        "log_loss": log_loss(waited, p, labels=[False, True]),
        "pinball_p50": metrics.pinball(y_wait, pred["p50"].to_numpy(), 0.5),
        "pinball_p90": metrics.pinball(y_wait, pred["p90"].to_numpy(), 0.9),
        "share_below_p90": float(np.mean(y_wait <= pred["p90"].to_numpy())),
        "mae_mean": metrics.mae(y_wait, pred["mean"].to_numpy()),
    }
    out["auc"] = roc_auc_score(waited, p) if 0 < waited.mean() < 1 else float("nan")
    return out


def reliability(waited: np.ndarray, p: np.ndarray, bins: int = 10) -> pd.DataFrame:
    edges = np.linspace(0, 1, bins + 1)
    idx = np.clip(np.digitize(p, edges) - 1, 0, bins - 1)
    rows = []
    for b in range(bins):
        sel = idx == b
        if sel.sum():
            rows.append({"bin": f"{edges[b]:.1f}-{edges[b + 1]:.1f}", "calls": int(sel.sum()),
                         "predicted": float(p[sel].mean()), "observed": float(waited[sel].mean())})
    return pd.DataFrame(rows)


def _paired_ci(loss_a: np.ndarray, loss_b: np.ndarray, clusters: np.ndarray, n_boot: int) -> tuple[float, float]:
    """95% CI of the relative improvement 1 - mean(a)/mean(b), resampling blocks of
    BOOT_BLOCK_DAYS consecutive arrival days, each with all its calls."""

    def stat(v: np.ndarray) -> float:
        return 1.0 - v[:, 0].mean() / max(v[:, 1].mean(), 1e-12)

    return metrics.block_bootstrap_ci(np.column_stack([loss_a, loss_b]), clusters, stat, block=BOOT_BLOCK_DAYS,
                                      n_boot=n_boot)


def evaluate(test: pd.DataFrame, model_pred: pd.DataFrame, hist_pred: pd.DataFrame, n_boot: int = 300) -> dict:
    y, waited = test["wait_hours"].to_numpy(), test["waited"].to_numpy()
    recent = hist_pred.copy()
    recent["p_wait"] = test["recent_p_wait"].fillna(pd.Series(hist_pred["p_wait"], index=test.index)).to_numpy()
    little = hist_pred.copy()
    little["mean"] = littles_law(test)
    table = pd.DataFrame({"model": _scores(y, waited, model_pred), "history": _scores(y, waited, hist_pred),
                          "recent_90d": _scores(y, waited, recent), "littles_law": _scores(y, waited, little)})
    # only the columns each baseline actually changes are meaningful
    table.loc[["brier", "log_loss", "auc"], "littles_law"] = np.nan
    for row in ("pinball_p50", "pinball_p90", "share_below_p90", "mae_mean"):
        table.loc[row, "recent_90d"] = np.nan
    for row in ("pinball_p50", "pinball_p90", "share_below_p90"):
        table.loc[row, "littles_law"] = np.nan
    clusters = pd.to_datetime(test["arrival_date"]).to_numpy()
    p_m = np.clip(model_pred["p_wait"].to_numpy(), 1e-4, 1 - 1e-4)
    p_h = np.clip(hist_pred["p_wait"].to_numpy(), 1e-4, 1 - 1e-4)
    ci = {
        "brier": _paired_ci((p_m - waited) ** 2, (p_h - waited) ** 2, clusters, n_boot),
        "pinball_p50": _paired_ci(_pin(y, model_pred["p50"], 0.5), _pin(y, hist_pred["p50"], 0.5), clusters, n_boot),
        "pinball_p90": _paired_ci(_pin(y, model_pred["p90"], 0.9), _pin(y, hist_pred["p90"], 0.9), clusters, n_boot),
    }
    return {"table": table, "ci_vs_history": ci}


def _pin(y: np.ndarray, q: pd.Series, tau: float) -> np.ndarray:
    d = y - np.asarray(q, dtype=float)
    return np.maximum(tau * d, (tau - 1) * d)


def by_queue_state(test: pd.DataFrame, model_pred: pd.DataFrame, hist_pred: pd.DataFrame) -> pd.DataFrame:
    """Does the model help most when the queue is unusual? Split by queue vs normal at arrival."""
    state = np.where(test["queue_vs_normal"].fillna(0) > 1.0, "queue above normal", "queue normal or below")
    rows = []
    for s in np.unique(state):
        sel = state == s
        y, w = test["wait_hours"].to_numpy()[sel], test["waited"].to_numpy()[sel]
        rows.append({
            "arrivals": s, "calls": int(sel.sum()), "share_waited": float(w.mean()),
            "brier_model": brier_score_loss(w, model_pred["p_wait"].to_numpy()[sel]),
            "brier_history": brier_score_loss(w, hist_pred["p_wait"].to_numpy()[sel]),
            "pinball_p90_model": metrics.pinball(y, model_pred["p90"].to_numpy()[sel], 0.9),
            "pinball_p90_history": metrics.pinball(y, hist_pred["p90"].to_numpy()[sel], 0.9),
        })
    return pd.DataFrame(rows)


# ── pipeline ──────────────────────────────────────────────────────────────────


def _test_start(days: list[date]) -> date:
    first, last = days[0], days[-1]
    if (TEST_START - first).days >= 365 and (last - TEST_START).days >= 60:
        return TEST_START
    return first + timedelta(days=int(0.7 * (last - first).days))


def prepare(panel: pd.DataFrame | None = None, ep: pd.DataFrame | None = None) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The calls at modelled ports with features (for training and scoring) and the per-port daily context.

    A call whose first spell had no attributed port is counted as an arrival
    nowhere and is not a training or test example; the first frame's
    `attrs["no_arrival_port"]` says how many there were at modelled ports, and
    `attrs["capped"]` how many of the rest had their wait cut to 30 days.
    """
    panel = common.daily_panel() if panel is None else panel
    if ep is None:
        ep = pd.read_parquet(episodes_mod.EPISODES_FILE)
    run = (min(panel["date"]), max(panel["date"]))
    ep = ep[(ep["start"].dt.date >= run[0]) & (ep["start"].dt.date <= run[1])]
    calls = build_calls(ep)
    ports = panel["port"].unique()
    here = calls["port"].isin(ports)
    n_unplaced = int((here & calls["arrival_port"].isna()).sum())
    ctx = _daily_port_context(panel, calls)  # every call, so arrivals count wherever they later berth
    calls = calls[calls["port"].isin(ports) & calls["arrival_port"].notna()]
    n_capped = int((calls["raw_wait_hours"] > episodes_mod.MAX_WAIT_HOURS).sum())
    logger.info("%d calls left out (no port known on arrival), %d waits capped at %d days", n_unplaced, n_capped,
                episodes_mod.MAX_WAIT_DAYS)
    out = add_features(calls, ctx)
    out.attrs.update(no_arrival_port=n_unplaced, capped=n_capped)
    return out, ctx


def grid(model: HurdleModel, hist: HistoryBaseline, ctx: pd.DataFrame, as_of: date, basis: str,
         counts: pd.Series) -> pd.DataFrame:
    """Estimates for a ship arriving the day after `as_of`, per port, class and length."""
    day = as_of + timedelta(days=1)
    nxt = ctx[ctx["date"] == day]
    rows = []
    for r in nxt.itertuples(index=False):
        for vclass in ("cargo", "tanker"):
            n = int(counts.get((r.port, vclass), 0))
            if n < MIN_CALLS_FOR_ESTIMATE:
                continue
            for length in GRID_LENGTHS:
                rows.append({**r._asdict(), "vessel_class": vclass, "length_m": length, "n_history": n,
                             "is_tanker": int(vclass == "tanker"), "large": int(length >= 200),
                             "month": day.month, "dow": day.weekday(), "arrival_hour": 12})
    frame = pd.DataFrame(rows)
    if frame.empty:
        return frame
    pred = model.predict(frame) if basis == "model" else hist.predict(frame)
    out = frame[["port", "vessel_class", "length_m", "n_history"]].copy()
    out["p_wait"] = pred["p_wait"].to_numpy()
    out["wait_hours_p50"] = pred["p50"].to_numpy()
    out["wait_hours_p90"] = pred["p90"].to_numpy()
    out["wait_hours_if_wait_p50"] = pred["if_wait_p50"].to_numpy()
    out["basis"] = basis
    return out


def run(panel: pd.DataFrame | None = None, ep: pd.DataFrame | None = None, n_boot: int = 300) -> Path:
    panel = common.daily_panel() if panel is None else panel
    calls, ctx = prepare(panel, ep)
    no_arrival_port, capped = calls.attrs.get("no_arrival_port", 0), calls.attrs.get("capped", 0)
    days = sorted(panel["date"].unique())
    start, last = _test_start(days), days[-1]
    data = usable(calls)
    data = data[data["queue_prev"].notna()]
    train = resolved(data, start)
    test = data[(data["arrival_date"] >= start)
                & (data["arrival_date"] <= last - timedelta(days=UNSCORED_TAIL_DAYS))]
    logger.info("calls: %d usable (%d train, %d test), %d never berthed", len(data), len(train), len(test),
                int((~calls["berthed"]).sum()))
    model, hist = HurdleModel.fit(train), HistoryBaseline.fit(train)
    m_pred, h_pred = model.predict(test), hist.predict(test)
    ev = evaluate(test, m_pred, h_pred, n_boot=n_boot)
    table, ci = ev["table"], ev["ci_vs_history"]
    rel = reliability(test["waited"].to_numpy(), m_pred["p_wait"].to_numpy())
    states = by_queue_state(test, m_pred, h_pred)
    gate = all(lo > GATE_MARGIN for lo, _ in ci.values())
    basis = "model" if gate else "history"

    out_dir = common.model_dir(NAME)
    scored = test[["mmsi", "port", "vessel_class", "length_m", "arrival", "wait_hours", "waited"]].copy()
    scored = scored.join(m_pred.add_prefix("model_")).join(h_pred.add_prefix("history_"))
    scored["littles_law_mean"] = littles_law(test)
    scored.to_parquet(out_dir / "backtest.parquet", index=False)

    # serving: refit on every usable call, then estimate for an arrival after the last day
    known = resolved(data, last + timedelta(days=1))
    final_model, final_hist = HurdleModel.fit(known), HistoryBaseline.fit(known)
    counts = known.groupby(["port", "vessel_class"]).size()
    latest = grid(final_model, final_hist, ctx, last, basis, counts)
    latest.to_parquet(out_dir / "grid_latest.parquet", index=False)

    tab = table.reset_index().rename(columns={"index": "metric"})
    ci_tab = pd.DataFrame([{"metric": k, "improvement_lo": lo, "improvement_hi": hi} for k, (lo, hi) in ci.items()])
    (out_dir / "report.md").write_text(
        f"# Waiting-time model\n\nTrain: {len(train):,} calls arriving {train['arrival_date'].min()} to "
        f"{train['arrival_date'].max()}. Test: {len(test):,} calls arriving {test['arrival_date'].min()} to "
        f"{test['arrival_date'].max()}. Share of test calls that waited: {test['waited'].mean():.1%}.\n\n"
        f"## Scores (lower is better except auc and share_below_p90, which should be near 0.9)\n\n"
        f"{common.md_table(tab)}\n\n## Improvement over the history baseline, 95% CI\n\n{common.md_table(ci_tab)}\n\n"
        f"## Reliability of p_wait\n\n{common.md_table(rel)}\n\n## By queue state at arrival\n\n"
        f"{common.md_table(states)}\n"
    )
    m, h = table["model"], table["history"]
    summary = (
        f"Test calls {test['arrival_date'].min()} to {test['arrival_date'].max()} ({len(test):,} calls, "
        f"{test['waited'].mean():.0%} waited): chance-of-waiting Brier score {m['brier']:.3f} against "
        f"{h['brier']:.3f} for each port's history (AUC {m['auc']:.2f}); 90th-percentile wait loss "
        f"{m['pinball_p90']:.1f} against {h['pinball_p90']:.1f}; {m['share_below_p90']:.0%} of waits were "
        f"under the predicted 90th percentile. Served: {'the model' if gate else 'per-port history'}."
    )
    card = {
        "version": VERSION,
        "target": f"hours waiting before the first berth of a call (a wait is at least {WAIT_MIN_HOURS:g} h)",
        "method": "hurdle model: HistGradientBoosting classifier for P(wait) and quantile regressions of "
                  "log1p(hours) for ships that wait; unconditional quantiles from the mixture",
        "features": list(FEATURES),
        "data": common.panel_card(panel),
        "calls": {"usable": len(data), "train": len(train), "test": len(test),
                  "never_berthed": int((~calls["berthed"]).sum()),
                  "left_censored": int(calls["left_censored"].sum()), "no_port_on_arrival": no_arrival_port,
                  "capped_at_30_days": capped},
        "scores": table.to_dict(),
        "improvement_vs_history_ci95": {k: list(v) for k, v in ci.items()},
        "bootstrap": f"blocks of {BOOT_BLOCK_DAYS} consecutive arrival days",
        "by_queue_state": states.to_dict("records"),
        "gate": {"rule": "serve the model if Brier, p50 and p90 pinball all improve on per-port history with a "
                         "95% CI above 0", "passed": gate, "served": basis},
        "summary": summary,
        "caveats": [
            "Waits are measured from AIS: a ship waiting beyond shore-receiver range is not seen.",
            "Calls whose wait began before the data starts are excluded; waits still running at the end are not scored.",
            "Estimates are for a ship arriving the day after the data date, with the queue as it was then.",
        ],
    }
    common.write_card(NAME, card)
    return out_dir / "card.json"
