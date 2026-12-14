"""Figures for docs/PLAN.md. Reads only files the pipeline wrote.

    uv run --extra legacy python docs/make_figures.py .
"""
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.dates as mdates  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

root = Path(sys.argv[1])
out = root / "docs" / "img"
BLUE, ORANGE, INK, MUTED, GRID = "#257de0", "#f47230", "#191919", "#666666", "#e6e6e6"
plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 10, "axes.edgecolor": GRID, "axes.labelcolor": MUTED,
    "xtick.color": MUTED, "ytick.color": MUTED, "axes.spines.top": False, "axes.spines.right": False,
    "axes.spines.left": False, "axes.grid": True, "axes.grid.axis": "y", "grid.color": GRID,
    "grid.linewidth": 1, "axes.axisbelow": True, "figure.dpi": 160, "savefig.bbox": "tight",
})

# ── Figure 1: AIS-derived queue against the official count ──────────────────
j = pd.read_parquet(root / "data/processed/labels/validation_bts.parquet")
j["date"] = pd.to_datetime(j["date"])
j = j[j["date"] < "2024-01-01"]  # the tuning period; the held-out days are tabulated in the plan
fig, axes = plt.subplots(2, 1, figsize=(9, 6.4), sharex=True)
for ax, port in zip(axes, ["Los Angeles-Long Beach", "Savannah"], strict=True):
    d = j[j.port == port].sort_values("date")
    ax.plot(d.date, d.bts_awaiting_berth, color=BLUE, lw=2, marker="o", ms=4.5, mec="white", mew=1, solid_capstyle="round")
    ax.plot(d.date, d.waiting_cargo_mean, color=ORANGE, lw=2, marker="o", ms=4.5, mec="white", mew=1, solid_capstyle="round")
    ax.set_title(port, loc="left", color=INK, fontsize=11, fontweight="bold", pad=10)
    ax.set_ylabel("ships waiting")
    ax.set_ylim(0, None)
    ax.tick_params(length=0)
axes[0].axvline(pd.Timestamp("2021-11-16"), color=MUTED, lw=1)
axes[0].set_ylim(0, 110)
axes[0].text(pd.Timestamp("2022-03-20"), 104,
             "Vertical line, 16 Nov 2021: the queue was moved far offshore,\n"
             "out of range of the shore receivers NOAA's data comes from.\n"
             "The official count kept including those ships.",
             color=MUTED, fontsize=9, va="top", linespacing=1.4)
axes[1].xaxis.set_major_locator(mdates.MonthLocator(bymonth=(1, 4, 7, 10)))
axes[1].xaxis.set_major_formatter(mdates.DateFormatter("%b\n%Y"))
handles = [plt.Line2D([], [], color=BLUE, lw=2, marker="o", ms=5, mec="white"),
           plt.Line2D([], [], color=ORANGE, lw=2, marker="o", ms=5, mec="white")]
fig.legend(handles, ["Official: containerships awaiting berth (BTS)", "This project: cargo ships classified as waiting, from NOAA AIS"],
           loc="upper left", bbox_to_anchor=(0.06, 1.0), ncol=1, frameon=False, fontsize=9.5, labelcolor=INK)
fig.suptitle("")
fig.subplots_adjust(top=0.86, hspace=0.28)
fig.savefig(out / "queue_validation.png")
plt.close(fig)

# ── Figure 2: v2 models against trivial baselines ───────────────────────────
p = pd.read_parquet(root / "data/processed/backtests/v2_vs_baselines_lag0/predictions.parquet")
p = p[p["yhat_v2_ensemble"].notna()]
names = {"weekday_profile": "Weekday average (trivial)", "xgboost": "v2 XGBoost", "prophet": "v2 Prophet",
         "mean_90": "90-day mean (trivial)", "mean_28": "28-day mean (trivial)",
         "weekday_mean_8": "Same-weekday mean, 8 weeks (trivial)", "v2_ensemble": "v2 Ensemble (deployed default)",
         "seasonal_naive": "Same weekday last week (trivial)", "persistence": "Yesterday's value (trivial)"}
rmse = {m: float(np.sqrt(np.mean((p["y"] - p[f"yhat_{m}"]) ** 2))) for m in names}
floor = float(np.sqrt(p["oracle_rate"].mean()))
order = sorted(rmse, key=rmse.get)
fig, ax = plt.subplots(figsize=(9, 4.6))
y = np.arange(len(order))[::-1]
colors = [ORANGE if m in ("xgboost", "prophet", "v2_ensemble") else BLUE for m in order]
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
