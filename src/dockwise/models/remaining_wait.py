"""Remaining wait: for a ship already waiting, how much longer until it gets a berth.

What
    For each ship waiting at a port, the chance its wait ends at a berth within
    6, 12, 24 and 48 hours, given how long it has waited so far, and the number
    of hours after which that chance passes one half.

Why a survival model
    `wait_time` answers the question for a ship arriving tomorrow, and learns
    only from calls that ended in a berth. Long waits are exactly the ones still
    open when the data stops, and about one wait in five ends without a berth
    (lightering, bunkering, waiting for orders). A discrete-time hazard model
    uses every interval of every wait, finished or not, and treats leaving
    without a berth as a competing outcome instead of dropping it.

Which port a wait belongs to
    A ship still waiting has not berthed, so all that is known of its port is
    what the attribution rule made of its anchorage. Training uses the same:
    each wait is charged to its attributed port, and the berth that ends it is
    counted there too, even when the ship berths at a neighbouring port (three
    in ten of the waits that end in a berth). Charging finished waits to the
    port of the berth instead, as the episode table does, chooses the port with
    the outcome and moves the queue-position counts with it; EXP-08 measures
    what that costs at serving time.

How
    Each wait is cut into STEP_HOURS intervals from the hour the ship began
    waiting. In each interval the ship berths at the port, leaves the queue
    without berthing, or is still waiting; a wait still open when the data
    stops contributes its complete intervals and nothing more (right
    censoring). A gradient-boosted multinomial classifier gives the two hazards
    per interval from what is known at its start: hours waited so far, the
    port, the ship's class and length, how many ships of its class are waiting
    at the port (the ship itself included, as it is at serving time) and how
    many of the others began waiting before it, and the port's queue and berth
    activity the day before. The chance of a berth within u hours is the
    cumulative incidence: the sum over the next u / STEP_HOURS intervals of
    P(still waiting at the start) x P(berth in the interval), with the queue
    held at its value at the time of the forecast.

Idle ships
    A ship still waiting 30 days after it began is idle, not in line for a
    berth (`episodes.MAX_WAIT_DAYS`). From then on it leaves the queue counts
    and is not served; until then it counts like any other, because nobody can
    know yet. Dropping such waits from the start would use the future: the
    model would learn that long waits end more often than they do.

Serving
    Ships still waiting when the data stops, except those already idle. A
    chance is given only for a window that ends within the MAX_STEPS intervals
    a wait is followed for in training; beyond that it is missing, with the
    reason in `no_estimate_reason`.

Baseline
    life_table   the same two hazards by counting, per port, class and band of
                 hours waited, shrunk toward the class-wide hazards of the band:
                 a grouped Kaplan-Meier / Aalen-Johansen estimate.

Evaluation
    Waits are split by the day they began (test from TEST_START, as in
    `wait_time`). Training waits are censored at the test start: only their
    intervals that had finished by then are used, which is all production
    would have had. Scored on the test intervals: multinomial log loss per
    interval, a proper score that needs no censoring weights. At landmarks of
    0, 12, 24 and 48 hours waited: the Brier score and calibration of
    P(berth within 24 hours), on waits whose outcome 24 hours later is known;
    "within" is the half-open [t, t + 24 h), the same four intervals the
    forecast sums. Gate: the model is served only if its interval log loss
    beats the life table with a 95% interval above zero, resampling blocks of
    BOOT_BLOCK_DAYS consecutive days on which waits began.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier

from dockwise.evaluation import metrics
from dockwise.labels import episodes as episodes_mod
from dockwise.models import common, wait_time

logger = logging.getLogger(__name__)

NAME = "remaining_wait"
VERSION = "hazard_gbm_v2"  # v2: a ship always counts itself in its queue
STEP_HOURS = 6
MAX_STEPS = 56  # waits are followed for 14 days; longer ones are censored there
TRAINED_HOURS = MAX_STEPS * STEP_HOURS  # 336: no chance is served for a window ending later in a wait
# Bootstrap blocks of 28 consecutive start days, twice the 14 days a wait is followed: waits that
# began less than 14 days apart can be in the queue together, and the daily log-loss differences
# of the 2025-26 test waits are autocorrelated (0.07 to 0.14 at lags of 1 to 7 days).
BOOT_BLOCK_DAYS = 2 * TRAINED_HOURS // 24
HORIZONS_H = (6, 12, 24, 48)
LANDMARKS_H = (0, 12, 24, 48)
CHECK_HORIZON_H = 24
BANDS_H = (0, 6, 12, 24, 48, 96)  # lower edges of the life-table bands of hours waited
SHRINK = 30.0  # intervals of pseudo-data pulling a port's hazards toward its class-wide hazards
CONTINUE, BERTH, LEAVE = 0, 1, 2
FEATURES = (
    "elapsed_h", "port_code", "region_code", "is_tanker", "length_m",
    "queue_class_now", "ahead", "queue_prev", "berth_prev", "berth_mean7", "queue_vs_normal",
    "hour", "dow",
)
CATEGORICAL = ("port_code", "region_code", "dow")
QUEUE_POSITION = ("queue_class_now", "ahead")  # dropped in the ablation
GBM = {"max_iter": 300, "learning_rate": 0.05, "max_leaf_nodes": 31, "min_samples_leaf": 100,
       "l2_regularization": 1.0, "early_stopping": False, "random_state": 0}
STEP = pd.Timedelta(hours=STEP_HOURS)
IDLE_AFTER = pd.Timedelta(hours=episodes_mod.MAX_WAIT_HOURS)


# ── waits and intervals ───────────────────────────────────────────────────────


def waits(calls: pd.DataFrame) -> pd.DataFrame:
    """Calls that began with a wait: when it began, when and how it ended.

    `outcome` is BERTH (first berth of the call), LEAVE (the call ended without
    one) or CONTINUE (still waiting when the data stops: censored).
    """
    w = calls[calls["raw_wait_hours"] > 0].copy()
    w["start"] = w["arrival"]
    w["end"] = w["first_berth"].where(w["berthed"], w["last_end"])
    w["outcome"] = np.where(w["berthed"], BERTH, np.where(w["last_right_censored"], CONTINUE, LEAVE))
    w["dur_h"] = (w["end"] - w["start"]) / pd.Timedelta(hours=1)
    w["is_tanker"] = (w["vessel_class"] == "tanker").astype(int)
    w["start_date"] = w["start"].dt.date
    return w.reset_index(drop=True).rename_axis("wait").reset_index()


def intervals(w: pd.DataFrame) -> pd.DataFrame:
    """One row per wait per interval it was seen in, with what happened in that interval.

    An ending lands in the interval that contains it; a censored wait keeps only
    its complete intervals; nothing is followed past MAX_STEPS.
    """
    dur = w["dur_h"].to_numpy(float)
    ended = w["outcome"].to_numpy() != CONTINUE
    full = np.floor(dur / STEP_HOURS).astype(int)
    seen = np.where(ended, full + 1, full)
    n = np.minimum(seen, MAX_STEPS)
    idx = np.repeat(np.arange(len(w)), n)
    step = np.arange(len(idx)) - np.repeat(np.cumsum(n) - n, n)
    out = w.iloc[idx][["wait", "mmsi", "port", "vessel_class", "is_tanker", "length_m", "start", "start_date",
                       "left_censored"]].reset_index(drop=True)
    out["step"] = step
    out["elapsed_h"] = (step * STEP_HOURS).astype(float)
    out["t0"] = out["start"] + pd.to_timedelta(out["elapsed_h"], unit="h")
    last = step == n[idx] - 1
    in_window = (seen <= MAX_STEPS)[idx]
    out["y"] = np.where(last & ended[idx] & in_window, w["outcome"].to_numpy()[idx], CONTINUE)
    return out


def _open_counts(starts: np.ndarray, ends: np.ndarray, row_start: np.ndarray,
                 row_time: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Waits open at each row's time (start <= t < end), and how many of them began before the row's wait.

    A sweep over time with a Fenwick tree over start ranks: O((waits + rows) log waits).
    """
    n = len(starts)
    order = np.argsort(starts, kind="stable")
    sorted_starts = starts[order]
    rank = np.empty(n, dtype=np.int64)
    rank[order] = np.arange(n)
    before = np.searchsorted(sorted_starts, row_start, side="left")  # waits that began earlier
    tree = np.zeros(n + 1, dtype=np.int64)

    def add(i: int, v: int) -> None:
        i += 1
        while i <= n:
            tree[i] += v
            i += i & -i

    def prefix(i: int) -> int:  # open waits among the first i start ranks
        total = 0
        while i > 0:
            total += tree[i]
            i -= i & -i
        return total

    # at equal times: removals and additions take effect before the query
    events = sorted(
        [(e, 0, k) for k, e in enumerate(ends)] + [(s, 1, k) for k, s in enumerate(starts)]
        + [(t, 2, r) for r, t in enumerate(row_time)]
    )
    open_now = np.zeros(len(row_time), dtype=np.int64)
    ahead = np.zeros(len(row_time), dtype=np.int64)
    active = 0
    for _, kind, k in events:
        if kind == 0:
            add(rank[k], -1)
            active -= 1
        elif kind == 1:
            add(rank[k], 1)
            active += 1
        else:
            open_now[k] = active
            ahead[k] = prefix(before[k])
    return open_now, ahead


def add_queue_position(rows: pd.DataFrame, w: pd.DataFrame) -> pd.DataFrame:
    """`queue_class_now` and `ahead`, per port and class, from every wait (censored ones included).

    `queue_class_now` is the row's own ship plus the other waits of its port and
    class open at its time t0 (start <= t0 < end); `ahead` is how many of those
    others began strictly earlier. A wait stops counting once it is idle
    (IDLE_AFTER its start). The ship always counts itself, in training,
    scoring and serving alike. Counting only the waits open at t0 would not: an
    ending falls in the interval that contains it, so the last interval of a
    wait lasting a multiple of STEP_HOURS starts at its end, and the ship would
    drop out of its own queue on that row only, telling the model the wait ends
    there. At serving every wait is open, so it always counted itself.
    """
    rows = rows.copy()
    rows["queue_class_now"] = 0
    rows["ahead"] = 0
    as_ns = "datetime64[ns]"
    for (port, vclass), group in w.groupby(["port", "vessel_class"], sort=False):
        sel = (rows["port"] == port) & (rows["vessel_class"] == vclass)
        if not sel.any():
            continue
        starts = group["start"].to_numpy(as_ns).astype(np.int64)
        # a censored wait is still open at the end of the data
        ends = group["end"].to_numpy(as_ns).astype(np.int64)
        ends = np.where(group["outcome"].to_numpy() == CONTINUE, np.iinfo(np.int64).max, ends)
        ends = np.minimum(ends, starts + IDLE_AFTER.value)
        sub = rows.loc[sel]
        row_time = sub["t0"].to_numpy(as_ns).astype(np.int64)
        open_now, ahead = _open_counts(starts, ends, sub["start"].to_numpy(as_ns).astype(np.int64), row_time)
        own_end = pd.Series(ends, index=group["wait"].to_numpy()).reindex(sub["wait"].to_numpy()).to_numpy()
        others = open_now - (row_time < own_end)  # the open waits, less the row's own if it is one of them
        rows.loc[sel, "queue_class_now"] = others + 1
        rows.loc[sel, "ahead"] = ahead
    return rows


def add_context(rows: pd.DataFrame, ctx: pd.DataFrame) -> pd.DataFrame:
    """The port's queue and berth activity known at the start of each interval's day."""
    cols = ["port", "date", "port_code", "region_code", "queue_prev", "berth_prev", "berth_mean7",
            "queue_vs_normal"]
    out = rows.assign(date=rows["t0"].dt.date).merge(ctx[cols], on=["port", "date"], how="inner")
    out["hour"] = out["t0"].dt.hour
    out["dow"] = out["t0"].dt.day_of_week
    return out.drop(columns=["date"])


def _x(frame: pd.DataFrame, features: tuple[str, ...] = FEATURES) -> pd.DataFrame:
    return frame[list(features)].astype("float32")


# ── models ────────────────────────────────────────────────────────────────────


@dataclass
class HazardModel:
    clf: HistGradientBoostingClassifier
    features: tuple[str, ...] = FEATURES

    @classmethod
    def fit(cls, rows: pd.DataFrame, features: tuple[str, ...] = FEATURES) -> HazardModel:
        cats = [features.index(c) for c in CATEGORICAL if c in features]
        clf = HistGradientBoostingClassifier(categorical_features=cats, **GBM)
        return cls(clf.fit(_x(rows, features), rows["y"].to_numpy()), features)

    def hazards(self, rows: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
        p = self.clf.predict_proba(_x(rows, self.features))
        cls = list(self.clf.classes_)

        def col(k: int) -> np.ndarray:
            return p[:, cls.index(k)] if k in cls else np.zeros(len(rows))

        return col(BERTH), col(LEAVE)


def band(elapsed_h: pd.Series | np.ndarray) -> np.ndarray:
    return np.searchsorted(np.asarray(BANDS_H, float), np.asarray(elapsed_h, float), side="right") - 1


@dataclass
class LifeTable:
    """Hazards by counting, per port, class and band of hours waited (shrunk toward the class)."""

    by_port: pd.DataFrame
    by_class: pd.DataFrame

    @classmethod
    def fit(cls, rows: pd.DataFrame) -> LifeTable:
        r = rows.assign(band=band(rows["elapsed_h"]), berth=rows["y"] == BERTH, leave=rows["y"] == LEAVE)

        def count(keys: list[str]) -> pd.DataFrame:
            return r.groupby(keys).agg(n=("y", "size"), berth=("berth", "sum"), leave=("leave", "sum"))

        by_class = count(["vessel_class", "band"])
        by_class["h_berth"] = by_class["berth"] / by_class["n"]
        by_class["h_leave"] = by_class["leave"] / by_class["n"]
        by_port = count(["port", "vessel_class", "band"]).join(
            by_class[["h_berth", "h_leave"]], on=["vessel_class", "band"])
        for h, events in (("h_berth", "berth"), ("h_leave", "leave")):
            by_port[h] = (by_port[events] + SHRINK * by_port[h]) / (by_port["n"] + SHRINK)
        return cls(by_port, by_class)

    def hazards(self, rows: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
        b = band(rows["elapsed_h"])
        port = pd.MultiIndex.from_arrays([rows["port"], rows["vessel_class"], b])
        fallback = pd.MultiIndex.from_arrays([rows["vessel_class"], b])
        out = []
        for h in ("h_berth", "h_leave"):
            v = self.by_port[h].reindex(port).to_numpy(float)
            v = np.where(np.isnan(v), self.by_class[h].reindex(fallback).to_numpy(float), v)
            out.append(np.nan_to_num(v, nan=0.0))
        return out[0], out[1]


def incidence(model: HazardModel | LifeTable, state: pd.DataFrame, horizons_h=HORIZONS_H) -> dict[int, np.ndarray]:
    """P(berth within each horizon) from each row's state, advancing the hours waited and the
    clock while the queue stays as it was at the time of the forecast."""
    surv = np.ones(len(state))
    cif = np.zeros(len(state))
    out = {}
    last = max(horizons_h)
    for j in range(int(np.ceil(last / STEP_HOURS))):
        ahead = pd.to_timedelta(j * STEP_HOURS, unit="h")
        f = state.assign(elapsed_h=state["elapsed_h"] + j * STEP_HOURS)
        f["hour"] = (state["t0"] + ahead).dt.hour
        f["dow"] = (state["t0"] + ahead).dt.day_of_week
        hb, hl = model.hazards(f)
        cif = cif + surv * hb
        surv = surv * np.clip(1.0 - hb - hl, 0.0, 1.0)
        h = (j + 1) * STEP_HOURS
        if h in horizons_h:
            out[h] = cif.copy()
    return out


def hours_to_even(model: HazardModel | LifeTable, state: pd.DataFrame) -> np.ndarray:
    """Hours until the chance of a berth passes one half: NaN if it does not by the time the
    wait has lasted TRAINED_HOURS, the span the model is trained on."""
    horizons = tuple(STEP_HOURS * (j + 1) for j in range(MAX_STEPS))
    cif = incidence(model, state, horizons)
    elapsed = state["elapsed_h"].to_numpy(float)
    out = np.full(len(state), np.nan)
    for h in horizons:
        out = np.where(np.isnan(out) & (cif[h] >= 0.5) & (elapsed + h <= TRAINED_HOURS), float(h), out)
    return out


# ── evaluation ────────────────────────────────────────────────────────────────


def interval_log_loss(y: np.ndarray, hb: np.ndarray, hl: np.ndarray) -> np.ndarray:
    eps = 1e-6
    hc = np.clip(1.0 - hb - hl, eps, 1.0)
    p = np.where(y == BERTH, np.clip(hb, eps, 1.0), np.where(y == LEAVE, np.clip(hl, eps, 1.0), hc))
    return -np.log(p)


def _gain(v: np.ndarray) -> float:
    return 1.0 - v[:, 0].mean() / max(v[:, 1].mean(), 1e-12)


def improvement_ci(loss: np.ndarray, reference: np.ndarray, start_days: np.ndarray,
                   n_boot: int) -> tuple[float, float]:
    """95% CI of the relative improvement in mean log loss over `reference`, resampling
    blocks of BOOT_BLOCK_DAYS consecutive days on which waits began, each with all the
    intervals of its waits."""
    return metrics.block_bootstrap_ci(np.column_stack([loss, reference]), pd.to_datetime(start_days).to_numpy(),
                                      _gain, block=BOOT_BLOCK_DAYS, n_boot=n_boot)


def landmark_rows(rows: pd.DataFrame, w: pd.DataFrame, data_end: pd.Timestamp) -> pd.DataFrame:
    """Each test wait at 0, 12, 24 and 48 hours waited, with whether it berthed in the next 24 hours.

    "In the next 24 hours" is [t0, t0 + 24 h), the four half-open intervals whose
    berth hazards the forecast sums: a berth at exactly t0 + 24 h falls in the
    interval after them. Only waits whose state 24 hours on is inside the data
    are kept: censoring here is purely by calendar date, so dropping them does
    not bias the outcome."""
    horizon = pd.Timedelta(hours=CHECK_HORIZON_H)
    ends = w.set_index("wait")
    keep = []
    for lm in LANDMARKS_H:
        r = rows[rows["elapsed_h"] == float(lm)]
        r = r[r["t0"] + horizon <= data_end].copy()
        end = r["wait"].map(ends["end"])
        outcome = r["wait"].map(ends["outcome"])
        r["landmark_h"] = lm
        r["berthed_within"] = (outcome == BERTH) & (end < r["t0"] + horizon)
        keep.append(r)
    return pd.concat(keep, ignore_index=True)


def reliability(observed: np.ndarray, p: np.ndarray, bins: int = 10) -> pd.DataFrame:
    edges = np.linspace(0, 1, bins + 1)
    idx = np.clip(np.digitize(p, edges) - 1, 0, bins - 1)
    rows = []
    for b in range(bins):
        sel = idx == b
        if sel.sum():
            rows.append({"bin": f"{edges[b]:.1f}-{edges[b + 1]:.1f}", "waits": int(sel.sum()),
                         "predicted": float(p[sel].mean()), "observed": float(observed[sel].mean())})
    return pd.DataFrame(rows)


# ── pipeline ──────────────────────────────────────────────────────────────────


def attributed(ep: pd.DataFrame) -> pd.DataFrame:
    """Episodes with each wait charged to its attributed port, and the berth that ends it to the same port.

    The episode table charges a finished wait to the port where the ship then
    berthed (`port_final`). A wait with no attributed port keeps none, and the
    berth after it keeps its own.
    """
    ep = ep.sort_values(["mmsi", "start"]).reset_index(drop=True)
    wait_port = ep.groupby("mmsi")["port"].shift(1)
    ends_wait = (ep["state"] == "berth") & (ep["wait_hours_before"] > 0) & wait_port.notna()
    ep.loc[ends_wait, "port"] = wait_port[ends_wait]
    ep["port_final"] = ep["port"].where(ep["state"] == "waiting", ep["port_final"])
    return ep


def prepare(panel: pd.DataFrame, ep: pd.DataFrame | None = None, ports: str = "attributed",
            ) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Waits, their intervals with features, and the per-port daily context.

    `ports`: "attributed" (served) charges each wait to the port known while the
    ship waited; "berth" to the port where it then berthed (EXP-08 only).
    """
    if ep is None:
        ep = pd.read_parquet(episodes_mod.EPISODES_FILE)
    if ports == "attributed":
        ep = attributed(ep)
    elif ports != "berth":
        raise ValueError(f"ports must be 'attributed' or 'berth', not {ports!r}")
    run = (min(panel["date"]), max(panel["date"]))
    ep = ep[(ep["start"].dt.date >= run[0]) & (ep["start"].dt.date <= run[1])]
    calls = wait_time.build_calls(ep)
    calls = calls[calls["port"].isin(panel["port"].unique())]
    ctx = wait_time._daily_port_context(panel, calls)
    w = waits(calls)
    rows = add_context(add_queue_position(intervals(w), w), ctx)
    rows = rows[rows["queue_prev"].notna()].reset_index(drop=True)
    return w, rows, ctx


def current_state(w: pd.DataFrame, ctx: pd.DataFrame, data_end: pd.Timestamp) -> pd.DataFrame:
    """Ships still waiting when the data stops, described as of that hour, less those idle by then."""
    open_w = w[(w["outcome"] == CONTINUE) & ~w["left_censored"] & (data_end - w["start"] <= IDLE_AFTER)].copy()
    if open_w.empty:
        return open_w
    state = open_w[["wait", "mmsi", "port", "vessel_class", "is_tanker", "length_m", "start", "start_date",
                    "left_censored"]].copy()
    state["t0"] = data_end
    state["elapsed_h"] = (data_end - state["start"]) / pd.Timedelta(hours=1)
    return add_context(add_queue_position(state, w), ctx)


def describe_waiting(model: HazardModel | LifeTable, state: pd.DataFrame) -> pd.DataFrame:
    """The served estimate for each ship still waiting: P(berth within 6, 12, 24 and 48 h) and `hours_to_even`.

    A chance is given only for a window that ends by the time the wait has lasted
    TRAINED_HOURS: training follows a wait that far and no further, so beyond it the
    model's hazards are an extrapolation. A chance not given is NaN, and
    `no_estimate_reason` says why (None when every chance is given).
    """
    cif = incidence(model, state)
    out = state[["mmsi", "port", "vessel_class", "length_m", "start", "elapsed_h", "queue_class_now",
                 "ahead"]].rename(columns={"start": "waiting_since", "elapsed_h": "waited_hours"})
    elapsed = state["elapsed_h"].to_numpy(float)
    for h in HORIZONS_H:
        out[f"p_berth_{h}h"] = np.where(elapsed + h <= TRAINED_HOURS, cif[h], np.nan)
    out["hours_to_even"] = hours_to_even(model, state)
    out["no_estimate_reason"] = [
        None if not missing else
        f"waited {e:.0f} h; the model is trained on the first {TRAINED_HOURS} h of a wait, so no chance is "
        f"given for the next {', '.join(map(str, missing))} h"
        for e, missing in ((e, [h for h in HORIZONS_H if e + h > TRAINED_HOURS]) for e in elapsed)
    ]
    return out


def waiting_without_estimate(ep: pd.DataFrame, mmsi: set[int], modelled_ports: set[str],
                             data_end: pd.Timestamp) -> pd.DataFrame:
    """For ships waiting at `data_end` that `describe_waiting` leaves out: how long, and why no chance.

    The model describes the wait before the first berth of a call at a port it was
    trained on. A ship waiting again after a berth, or at another port, is still
    waiting, so it is reported with the length of its present wait and a reason.
    """
    ep = attributed(ep[ep["mmsi"].isin(mmsi)])
    calls = wait_time.build_calls(ep).sort_values(["mmsi", "arrival"]).drop_duplicates("mmsi", keep="last")
    berthed, port = calls.set_index("mmsi")["berthed"], calls.set_index("mmsi")["port"]
    now = ep[(ep["state"] == "waiting") & (ep["start"] < data_end) & (ep["end"] >= data_end)]
    now = now.drop_duplicates("mmsi", keep="last")
    def reason(ship: int) -> str:
        if port.get(ship) not in modelled_ports:
            return "port not modelled; the model was not trained on waits at this port"
        if berthed.get(ship, False):
            return "waiting again after a berth; the model covers only the wait before the first berth of a visit"
        return "start of wait not known; the ship was already there when its record began"
    return pd.DataFrame({"mmsi": now["mmsi"].to_numpy(),
                         "waited_hours": ((data_end - now["start"]) / pd.Timedelta(hours=1)).to_numpy(float),
                         "no_estimate_reason": [reason(m) for m in now["mmsi"]]})


def run(panel: pd.DataFrame | None = None, ep: pd.DataFrame | None = None, n_boot: int = 300) -> Path:
    panel = common.daily_panel() if panel is None else panel
    w, rows, ctx = prepare(panel, ep)
    days = sorted(panel["date"].unique())
    start = wait_time._test_start(days)
    data_end = pd.Timestamp(days[-1]) + pd.Timedelta(hours=23)
    usable = rows[~rows["left_censored"]]
    # train on what was known when the test period began: intervals of earlier waits that had
    # finished by then (later intervals are censored there, as they would be in production)
    cutoff = pd.Timestamp(start)
    train = usable[(usable["start_date"] < start)
                   & (usable["t0"] + pd.Timedelta(hours=STEP_HOURS) <= cutoff)]
    test = usable[usable["start_date"] >= start]
    logger.info("waits: %d (%d intervals train, %d test)", len(w), len(train), len(test))

    model, life = HazardModel.fit(train), LifeTable.fit(train)
    y = test["y"].to_numpy()
    loss_m = interval_log_loss(y, *model.hazards(test))
    loss_l = interval_log_loss(y, *life.hazards(test))
    start_days = test["start_date"].to_numpy()
    ci = improvement_ci(loss_m, loss_l, start_days, n_boot)
    gate = ci[0] > 0
    basis = "model" if gate else "life_table"
    # ablation: how much of the gain comes from knowing the ship's place in the queue
    no_queue = HazardModel.fit(train, tuple(f for f in FEATURES if f not in QUEUE_POSITION))
    loss_nq = interval_log_loss(y, *no_queue.hazards(test))
    ci_nq = improvement_ci(loss_m, loss_nq, start_days, n_boot)

    lm = landmark_rows(test, w, data_end)
    lm["p_model"] = incidence(model, lm, (CHECK_HORIZON_H,))[CHECK_HORIZON_H]
    lm["p_life_table"] = incidence(life, lm, (CHECK_HORIZON_H,))[CHECK_HORIZON_H]
    obs = lm["berthed_within"].to_numpy(float)
    by_landmark = []
    for h, part in lm.groupby("landmark_h"):
        o = part["berthed_within"].to_numpy(float)
        by_landmark.append({
            "hours_waited": int(h), "waits": len(part), "berthed_within_24h": float(o.mean()),
            "brier_model": float(np.mean((part["p_model"] - o) ** 2)),
            "brier_life_table": float(np.mean((part["p_life_table"] - o) ** 2)),
        })
    by_landmark = pd.DataFrame(by_landmark)
    rel = reliability(obs, lm["p_model"].to_numpy())

    out_dir = common.model_dir(NAME)
    lm[["wait", "mmsi", "port", "vessel_class", "landmark_h", "t0", "berthed_within", "p_model",
        "p_life_table"]].to_parquet(out_dir / "backtest.parquet", index=False)

    # serving: refit on every usable interval, then describe the ships still waiting
    final = HazardModel.fit(usable) if gate else LifeTable.fit(usable)
    state = current_state(w, ctx, data_end)
    still_open = (w["outcome"] == CONTINUE) & ~w["left_censored"]
    idle_now = int((still_open & (data_end - w["start"] > IDLE_AFTER)).sum())
    latest = pd.DataFrame()
    if len(state):
        latest = describe_waiting(final, state)
        latest["as_of"] = days[-1]
        latest["basis"] = basis
    latest.to_parquet(out_dir / "latest.parquet", index=False)
    beyond = int(latest["no_estimate_reason"].notna().sum()) if len(latest) else 0

    lm_m, lm_l = loss_m.mean(), loss_l.mean()
    outcomes = w["outcome"].map({BERTH: "berthed", LEAVE: "left without a berth", CONTINUE: "still waiting"})
    (out_dir / "report.md").write_text(
        f"# Remaining-wait model\n\n{len(w):,} waits ({outcomes.value_counts().to_dict()}). Train: waits "
        f"beginning before {start} ({len(train):,} intervals); test: from {start} ({len(test):,} intervals).\n\n"
        f"Interval log loss: model {lm_m:.4f}, life table {lm_l:.4f}; improvement 95% CI "
        f"{ci[0]:.1%} to {ci[1]:.1%}. Served: {basis}.\n\n"
        f"Ablation without queue position: log loss {loss_nq.mean():.4f}; the full model's improvement "
        f"over it, 95% CI {ci_nq[0]:.1%} to {ci_nq[1]:.1%}.\n\n"
        f"## P(berth within {CHECK_HORIZON_H} h) at landmarks\n\n{common.md_table(by_landmark)}\n\n"
        f"## Reliability of the model's P(berth within {CHECK_HORIZON_H} h)\n\n{common.md_table(rel)}\n"
    )
    summary = (
        f"Test waits from {start}: interval log loss {lm_m:.3f} against {lm_l:.3f} for the life table "
        f"(improvement {ci[0]:.1%} to {ci[1]:.1%}). Served: {'the model' if gate else 'the life table'}."
    )
    card = {
        "version": VERSION,
        "target": f"for a ship already waiting, P(its wait ends at a berth within {', '.join(map(str, HORIZONS_H))} h)",
        "port_of_a_wait": "the port its anchorage was attributed to while it waited, in training and serving; "
                          "the berth that ends the wait is counted there even if it is at a neighbouring port",
        "method": f"discrete-time competing-risks hazard on {STEP_HOURS}-hour intervals (berth, leave, continue): "
                  "HistGradientBoosting multinomial classifier; cumulative incidence for the forecast",
        "features": list(FEATURES),
        "data": common.panel_card(panel),
        "waits": {"total": len(w), **{str(k): int(v) for k, v in outcomes.value_counts().items()}},
        "intervals": {"train": len(train), "test": len(test)},
        "test_start": start,
        "scores": {"interval_log_loss": {"model": lm_m, "life_table": lm_l, "model_without_queue_position":
                                         float(loss_nq.mean())},
                   "improvement_ci95": list(ci), "improvement_over_no_queue_position_ci95": list(ci_nq),
                   "by_landmark": by_landmark.to_dict("records")},
        "gate": {"rule": f"serve the model if its interval log loss improves on the life table with a 95% CI "
                         f"above 0, resampling blocks of {BOOT_BLOCK_DAYS} consecutive days on which waits began",
                 "passed": bool(gate), "served": basis},
        "serving": {"ships_waiting": len(latest), "beyond_trained_range": beyond, "idle_not_served": idle_now,
                    "rule": f"a chance is given only for a window ending within the first {TRAINED_HOURS} h of a "
                            f"wait, the span training follows; otherwise it is missing and no_estimate_reason "
                            f"says why. Ships waiting over {episodes_mod.MAX_WAIT_DAYS} days are idle and not served"},
        "summary": summary,
        "caveats": [
            "The queue is held at its value at the time of the forecast; it changes as ships arrive and leave.",
            "A ship waiting beyond shore-receiver range is not seen, so its wait is not counted.",
            "Waits are followed for 14 days at most, and no chance is served beyond that.",
            "A wait counts as ending at a berth wherever the ship berths next; the port it is listed under is "
            "the attribution estimate, which for about 30% of finished waits differs from the berth port.",
        ],
    }
    common.write_card(NAME, card)
    return out_dir / "card.json"


def latest_for(as_of: date) -> pd.DataFrame:
    """The served predictions, if they describe the given data date."""
    path = common.MODELS_DIR / NAME / "latest.parquet"
    if not path.exists():
        return pd.DataFrame()
    latest = pd.read_parquet(path)
    if latest.empty or pd.to_datetime(latest["as_of"]).dt.date.iloc[0] != as_of:
        return pd.DataFrame()
    return latest
