"""How many large ships does Open Waters' live feed hear at the monitored ports, and through whom?

Used for research note 07 on 22 December 2026. Run it again after 1 January 2027, when
Open Waters loses AISHub and aisstream.io, to see which ports it still covers.

For each port it asks the anonymous API for cargo ships and tankers (AIS types 70-89)
heard in the last 2 hours within 0.35 degrees of the port, keeps those of 100 m or more,
and compares the count with NOAA's average hour in the same box (17-30 September 2026,
column `noaa_ships` of data/live-coverage-2026-12-22.csv). Each ship carries only the
source of its latest report, so a source's count is a lower bound; more rounds help.

One round takes about 70 seconds and stays inside the anonymous limit of 20 area queries
a minute. Nothing is written unless --out is given, and then only counts per port.

    uv run python docs/research/scripts/live_coverage.py [--rounds 5] [--out counts.csv]
"""

from __future__ import annotations

import argparse
import json
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

import pandas as pd

API = "https://ais.openwaters.io/v1/vessels"
BASELINE = Path(__file__).parents[1] / "data" / "live-coverage-2026-12-22.csv"
HALF_BOX_DEG = 0.35
MIN_LENGTH_M = 100
PORTS_PER_QUERY = 5
PAUSE_S = 3.6  # 16 queries a minute at most
ROUND_EVERY_S = 120
RELAYED = ("aishub", "aisstream")  # every other source is a volunteer receiver or a government feed


def fetch(ports: pd.DataFrame) -> list[dict]:
    h = HALF_BOX_DEG
    boxes = [("bbox", f"{p.lat - h:.3f},{p.lon - h:.3f},{p.lat + h:.3f},{p.lon + h:.3f}") for p in ports.itertuples()]
    query = urllib.parse.urlencode([*boxes, ("kind", "vessel"), ("type", "70-89"), ("max_age", "2h")])
    request = urllib.request.Request(f"{API}?{query}", headers={"User-Agent": "ais-coverage-check/0.1"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)["features"]


def sample(ports: pd.DataFrame, rounds: int) -> tuple[dict, dict]:
    """Each large ship's last position, and every source seen for it."""
    where, sources = {}, defaultdict(set)
    for n in range(rounds):
        started = time.monotonic()
        for i in range(0, len(ports), PORTS_PER_QUERY):
            for ship in fetch(ports.iloc[i:i + PORTS_PER_QUERY]):
                p = ship["properties"]
                if (p.get("length") or 0) >= MIN_LENGTH_M:
                    where[ship["id"]] = ship["geometry"]["coordinates"]
                    sources[ship["id"]].add(p["source"] if p["source"] in RELAYED else "volunteer")
            time.sleep(PAUSE_S)
        if n < rounds - 1:
            time.sleep(max(0.0, ROUND_EVERY_S - (time.monotonic() - started)))
    return where, sources


def count(ports: pd.DataFrame, where: dict, sources: dict) -> pd.DataFrame:
    rows = []
    for p in ports.itertuples():
        near = [i for i, (lon, lat) in where.items()
                if abs(lat - p.lat) <= HALF_BOX_DEG and abs(lon - p.lon) <= HALF_BOX_DEG]
        rows.append({"port": p.port, "lat": p.lat, "lon": p.lon, "noaa_ships": p.noaa_ships, "all": len(near),
                     **{s: sum(s in sources[i] for i in near) for s in (*RELAYED, "volunteer")}})
    return pd.DataFrame(rows)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--rounds", type=int, default=1)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    ports = pd.read_csv(BASELINE)
    where, sources = sample(ports, args.rounds)
    counts = count(ports, where, sources)
    print(counts.drop(columns=["lat", "lon"]).sort_values("noaa_ships", ascending=False).to_string(index=False))
    print(f"\nLarge cargo ships and tankers heard: {len(where)}")
    for s in ("all", *RELAYED, "volunteer"):
        ships = len(where) if s == "all" else sum(s in v for v in sources.values())
        half = int((counts[s] >= 0.5 * counts["noaa_ships"]).sum())
        print(f"{s:>10}: {ships} ships; at least half of NOAA's level at {half} of {len(counts)} ports; "
              f"no ship at {int((counts[s] == 0).sum())}")
    if args.out:
        counts.to_csv(args.out, index=False)


if __name__ == "__main__":
    main()
