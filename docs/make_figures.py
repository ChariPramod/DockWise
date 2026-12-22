"""Figures for docs/PLAN.md. Reads only files the pipeline wrote.

    uv run --with matplotlib python docs/make_figures.py .
"""
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.dates as mdates  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

from dockwise.labels.validate import HELD_OUT_FROM, OFFSHORE_QUEUE_START, PORT_SERIES  # noqa: E402

root = Path(sys.argv[1])
out = root / "docs" / "img"
BLUE, ORANGE, INK, MUTED, GRID = "#257de0", "#f47230", "#191919", "#666666", "#e6e6e6"
GRAY = "#949494"  # a comparison line kept in the background
plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 10, "axes.edgecolor": GRID, "axes.labelcolor": MUTED,
    "xtick.color": MUTED, "ytick.color": MUTED, "axes.spines.top": False, "axes.spines.right": False,
    "axes.spines.left": False, "axes.grid": True, "axes.grid.axis": "y", "grid.color": GRID,
    "grid.linewidth": 1, "axes.axisbelow": True, "figure.dpi": 160, "savefig.bbox": "tight",
})

# ── Figure 1: AIS-derived queue against the official count ──────────────────
# Rows are the two ports BTS counts on their own; columns are the period the label rules
# were tuned on and the held-out period, each on the same time scale. Dates are BTS
# survey dates that have a classified AIS day.
LINES = (  # column, colour, line width, legend label, legend position; drawn in this order
    ("waiting_cargo_mean", GRAY, 1.2, "AIS: all cargo ships waiting", 2),
    ("official", BLUE, 1.7, "Official: container ships awaiting berth (BTS)", 0),
    ("waiting_container_mean", ORANGE, 1.7, "AIS: ships tagged as container ships, waiting", 1),
)
MAX_GAP_DAYS = 35  # break the lines across longer gaps, such as the autumn 2025 BTS pause


def with_breaks(d: pd.DataFrame) -> pd.DataFrame:
    """Add an empty row inside each long gap between dates, so the lines are not drawn across it."""
    gap = d["date"].diff().dt.days > MAX_GAP_DAYS
    blanks = pd.DataFrame({"date": d.loc[gap, "date"] - pd.Timedelta(days=1)})
    return pd.concat([d, blanks], ignore_index=True).sort_values("date")


j = pd.read_parquet(root / "data/processed/labels/validation_bts.parquet")
j["date"] = pd.to_datetime(j["date"])
j = j[j["series"].isin(PORT_SERIES)]
held = j["date"] >= pd.Timestamp(HELD_OUT_FROM)
periods = (j[~held], j[held])
pad = pd.Timedelta(days=20)
spans = [(p["date"].max() - p["date"].min() + 2 * pad).days for p in periods]
fig, axes = plt.subplots(2, 2, figsize=(10, 6.8), sharex="col", sharey="row",
                         gridspec_kw={"width_ratios": spans})
for r, (series, port) in enumerate(PORT_SERIES.items()):
    for c, part in enumerate(periods):
        ax = axes[r, c]
        d = with_breaks(part[part["series"] == series].sort_values("date"))
        for col, color, lw, *_ in LINES:
            ax.plot(d["date"], d[col], color=color, lw=lw, solid_capstyle="round", solid_joinstyle="round")
        ax.set_xlim(part["date"].min() - pad, part["date"].max() + pad)
        ax.xaxis.set_major_locator(mdates.MonthLocator(bymonth=(1, 7)))
        ax.xaxis.set_major_formatter(mdates.DateFormatter("%b\n%Y"))
        ax.tick_params(length=0)
    axes[r, 0].set_title(port, loc="left", color=INK, fontsize=11, fontweight="bold", pad=8)
    axes[r, 0].set_ylabel("ships waiting")
axes[0, 0].set_ylim(0, 118)
axes[1, 0].set_ylim(0, None)
axes[1, 0].set_xlabel("Tuning period: the label rules were set on these dates", color=INK, labelpad=8)
axes[1, 1].set_xlabel("Held out: these official counts set no rule", color=INK, labelpad=8)

# LA-LB from 16 November 2021: the queue left the range of the shore receivers.
offshore = pd.Timestamp(OFFSHORE_QUEUE_START)
axes[0, 0].axvline(offshore, color=MUTED, lw=1.1, ls=(0, (4, 3)), zorder=0)
axes[0, 0].text(offshore + pd.Timedelta(days=8), 116, "16 Nov 2021", color=MUTED, fontsize=8.5, va="top")
axes[0, 0].text(pd.Timestamp("2022-05-10"), 96,
                "From the dashed line, ships\nwaited far offshore, out of\nrange of the shore receivers.\n"
                "BTS kept counting them.",
                color=MUTED, fontsize=8.5, va="top", linespacing=1.35)

# Name the lines where the LA-LB held-out panel is empty, and label the largest
# held-out Savannah queue with its two values.
keyed = sorted(LINES, key=lambda line: line[4])
axes[0, 1].legend([plt.Line2D([], [], color=line[1], lw=2) for line in keyed], [line[3] for line in keyed],
                  loc="upper left", frameon=False, fontsize=9, labelcolor=INK, handlelength=1.8,
                  borderaxespad=0.2)
sav = periods[1][periods[1]["series"] == "Savannah awaiting berth"]
if len(sav):
    peak = sav.loc[sav["official"].idxmax()]
    ax = axes[1, 1]
    for col, color in (("official", BLUE), ("waiting_container_mean", ORANGE)):
        ax.plot([peak["date"]], [peak[col]], "o", color=color, ms=5.5, mec="white", mew=1.4, zorder=5)
    left = peak["date"] < sav["date"].min() + (sav["date"].max() - sav["date"].min()) * 0.6
    ax.annotate(f"{peak['date']:%-d %b %Y}: official {peak['official']:.0f},\n"
                f"container tag {peak['waiting_container_mean']:.0f}",
                (peak["date"], max(peak["official"], peak["waiting_container_mean"])),
                xytext=(8 if left else -8, 10), textcoords="offset points", ha="left" if left else "right",
                va="bottom", color=INK, fontsize=8.5, linespacing=1.35)
fig.subplots_adjust(top=0.95, bottom=0.12, wspace=0.05, hspace=0.38)
fig.savefig(out / "queue_validation.png")
plt.close(fig)

# ── Figure 2: v2 models against trivial baselines ───────────────────────────
p = pd.read_parquet(root / "data/processed/backtests/v2_vs_baselines_lag0/predictions.parquet")
p = p[p["yhat_v2_backtest"].notna()]
names = {"weekday_profile": "Weekday profile (trivial)", "mean_90": "90-day mean (trivial)",
         "mean_28": "28-day mean (trivial)", "weekday_mean_8": "Same-weekday mean, 8 weeks (trivial)",
         "seasonal_naive": "Same weekday last week (trivial)", "persistence": "Yesterday's value (trivial)"}
v2_names = {"prophet": "v2 Prophet", "v2_api_xgboost": "v2 XGBoost", "arima": "v2 ARIMA",
            "v2_api": "v2 Ensemble, its API's call forecast", "v2_backtest": "v2 Ensemble, as its backtest scored it",
            "v2_page": "v2 Ensemble, behind the page's score"}
names |= v2_names
rmse = {m: float(np.sqrt(np.mean((p["y"] - p[f"yhat_{m}"]) ** 2))) for m in names}
floor = float(np.sqrt(p["oracle_rate"].mean()))
order = sorted(rmse, key=rmse.get)
fig, ax = plt.subplots(figsize=(9, 5.4))
y = np.arange(len(order))[::-1]
colors = [ORANGE if m in v2_names else BLUE for m in order]
ax.barh(y, [rmse[m] for m in order], height=0.52, color=colors)
for yi, m in zip(y, order, strict=True):
    ax.text(rmse[m] + 0.03, yi, f"{rmse[m]:.2f}", va="center", color=INK, fontsize=9.5)
ax.set_yticks(y, [names[m] for m in order], color=INK)
ax.axvline(floor, color=MUTED, lw=1, zorder=0)
ax.set_xlabel("Forecast error (RMSE, ship calls per day; lower is better)")
ax.set_xlim(0, max(rmse.values()) * 1.12)
ax.grid(axis="y", visible=False)
ax.grid(axis="x", visible=True)
ax.tick_params(length=0)
handles = [plt.Rectangle((0, 0), 1, 1, color=ORANGE), plt.Rectangle((0, 0), 1, 1, color=BLUE),
           plt.Line2D([], [], color=MUTED, lw=1)]
ax.legend(handles, ["v2 models", "Trivial baselines",
                    f"Error if arrivals were pure random noise around a known average ({floor:.2f})"],
          loc="lower left", bbox_to_anchor=(-0.42, 1.01), ncol=3, frameon=False, labelcolor=INK,
          fontsize=9.5, handlelength=1.4, columnspacing=1.6)
for t in ax.texts:
    t.set_bbox(dict(facecolor="white", edgecolor="none", pad=1.2))
fig.savefig(out / "v2_vs_baselines.png")
plt.close(fig)
print({k: round(v, 3) for k, v in rmse.items()}, "floor", round(floor, 3), "rows", len(p))
