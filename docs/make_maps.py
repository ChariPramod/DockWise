"""Coast outlines for the frontend's maps, so that the app needs no other site's map tiles.

    uv run dockwise data-pack                            # once: the port list
    uv run --with pyshp==3.2.0 python -I docs/make_maps.py

Writes `frontend/public/maps/us.json` (the national map), `us-land.json` (its lower 48
states alone, for the first view) and one file per port in `frontend/public/maps/ports/`.
The first run downloads about 630 MB into `data/raw/maps/`; with the downloads there, a
full run takes about five minutes.
`--only houston,seattle` makes only those ports, `--only us` only the national map,
`--cache DIR` keeps the downloads elsewhere.

Sources, all free of copyright:

* Natural Earth 1:10m, version 5.1.2: land and lakes. Public domain. The national map,
  and the land more than 1.15 degrees (69 nautical miles) from a port.
* US Census Bureau, TIGER/Line 2025: counties and their water areas. Not copyrighted;
  the Bureau asks to be named as the source. US land around each port. It has the banks
  of the rivers and ship channels that ports lie on, which coast outlines leave out.
* NOAA Office of Coast Survey, ENC Direct to GIS: land areas of the electronic charts.
  CC0. Only the Canadian and Mexican side of the water around ports near a border.
* NOAA anchorage areas (`dockwise.ingest.geofences`). US government work.

How a port file is made: a ship waiting for a port is at most 60 nautical miles from it
(`labels.reference.PORT_RADIUS_NM`), so the detailed part reaches a little further than
that, and Natural Earth fills in the land out to where a wide screen can see. Points are
dropped by the Visvalingam-Whyatt rule with a tolerance that grows with the distance from
the port: fine at the quays, coarser out at sea. Channels too narrow to see, ponds and
rocks go first.

The files are plain JSON. Longitudes and latitudes are whole numbers of 1 / `scale`
degrees. A ring is a flat list: its first point, then the step to each next point. `cuts`
are the boxes [west, south, east, north] where the land was cut or two sources meet: a
ring's edge along one of them is not a coast. `sources` names where the land is from, for
the credit on the map.
"""

from __future__ import annotations

import argparse
import gzip
import heapq
import json
import logging
import math
import tempfile
import time
from collections.abc import Callable, Iterable
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from pathlib import Path

import httpx
import numpy as np
import shapely
from shapely.geometry import MultiPolygon, Polygon, box, shape

from dockwise import config
from dockwise.ingest import geofences
from dockwise.ingest.http import UpstreamError, get_json, new_client
from dockwise.ports import registry

logger = logging.getLogger("make_maps")

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend" / "public" / "maps"

NATURAL_EARTH = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson"
TIGER = "https://www2.census.gov/geo/tiger/TIGER{year}"
TIGER_YEAR = 2025
# The site answers "Request Rejected" to the 2025 water file of Bulloch County, Georgia (inland).
TIGER_YEAR_OF = {"13031": 2024}
ENC = "https://encdirect.noaa.gov/arcgis/rest/services/encdirect"
# ENC chart series, most detailed first: service, land layer, layer with the area each chart covers
ENC_SERIES = (("enc_harbour", "Land_Area", "Coverage_area"),
              ("enc_approach", "Land_Area", "Coverage_area"),
              ("enc_coastal", "Land_Area", "Coverage_area"),
              ("enc_general", "Land_Area", "Coverage_area"))

# TIGER feature classes that are not open water: glaciers and treatment ponds
NOT_WATER = {"H2081", "H2041"}
# 33 CFR 110 lists small-boat moorings (subpart A) before section 110.130 and the anchorage
# grounds for ships (subpart B) from there on. Only the grounds are drawn.
FIRST_ANCHORAGE_GROUND = 130

KM_PER_DEGREE = 111.2
SMALLEST_LAKE_KM2 = 1.0  # smaller ponds are left out everywhere
INNER = 1.15  # degrees of latitude around a port with the detailed coast
OUTER = (5.0, 8.0)  # degrees of latitude and longitude around it with any land at all
PORT_SCALE = 10_000  # 11 m
PORT_MAX_BYTES = 32_000  # compressed
US_SCALE = 1_000  # 110 m
US_FRAME = (-230.0, -12.0, -20.0, 80.0)  # what a wide screen can see beside Alaska and Hawaii

Geometry = shapely.Geometry
Tolerance = Callable[[np.ndarray], np.ndarray]  # lon, lat rows -> tolerance in degrees of latitude


# ── downloads ─────────────────────────────────────────────────────────────────


class Downloads:
    """Each source file in a folder of its own, fetched once."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder
        self.client = new_client(timeout=300)

    def get(self, url: str) -> Path:
        name = url.rsplit("/", 1)[1]
        path = self.folder / name.split(".")[0] / name
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            logger.info("download %s", url)
            part = path.with_suffix(path.suffix + ".part")
            for wait in (10, 30, None):
                try:
                    response = self.client.get(url)
                    response.raise_for_status()
                    # now and then the Census site answers 200 with a page that says no
                    if response.content[:1] == b"<":
                        raise UpstreamError(f"{url} answered with a web page, not a file")
                    break
                except (httpx.HTTPError, UpstreamError):
                    if wait is None:
                        raise
                    time.sleep(wait)
            part.write_bytes(response.content)
            part.rename(path)
        return path

    def layer(self, service: str, name: str, bounds: tuple[float, ...]) -> list[Geometry]:
        """The polygons of one ENC Direct layer that touch `bounds`."""
        key = "_".join(f"{v:.2f}" for v in bounds)
        path = self.folder / "enc" / f"{service}_{name}_{key}.json"
        if not path.exists():
            root = f"{ENC}/{service}/MapServer"
            layers = get_json(self.client, root, {"f": "json"})["layers"]
            layer = next(x["id"] for x in layers if x["name"].endswith("." + name))
            features: list[dict] = []
            while True:
                page = get_json(self.client, f"{root}/{layer}/query", {
                    "where": "1=1", "geometry": ",".join(map(str, bounds)), "inSR": 4326, "outSR": 4326,
                    "geometryType": "esriGeometryEnvelope", "spatialRel": "esriSpatialRelIntersects",
                    "outFields": "OBJL", "resultOffset": len(features), "resultRecordCount": 500, "f": "geojson"})
                features += page["features"]
                if len(page["features"]) < 500:
                    break
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps([f["geometry"] for f in features if f.get("geometry")]))
        return [shapely.make_valid(shape(g)) for g in json.loads(path.read_text())]


# ── geometry ──────────────────────────────────────────────────────────────────


def polygons(geom: Geometry) -> list[Polygon]:
    parts = shapely.get_parts(shapely.get_parts(np.atleast_1d(geom)))
    return [p for p in parts if p.geom_type == "Polygon" and not p.is_empty]


def union(geoms: Iterable[Geometry]) -> Geometry:
    parts = [p for g in geoms for p in polygons(g)]
    return shapely.union_all(np.array(parts, dtype=object)) if parts else MultiPolygon()


def km2(poly: Geometry) -> float:
    lat = (poly.bounds[1] + poly.bounds[3]) / 2
    return poly.area * KM_PER_DEGREE**2 * math.cos(math.radians(lat))


def stretched(geom: Geometry, factor: float) -> Geometry:
    """Longitudes times `factor`: with the cosine of the latitude, a degree is as long both ways."""
    return shapely.transform(geom, lambda xy: xy * [factor, 1.0])


def without_narrow(land: Geometry, lat: float, width_km: float) -> Geometry:
    """Fill channels, then drop spits, narrower than `width_km`."""
    r = width_km / 2 / KM_PER_DEGREE
    cos = math.cos(math.radians(lat))
    g = shapely.simplify(stretched(land, cos), r / 3)  # buffers are slow on a marsh coast as it is
    for step in (r, -2 * r, r):
        g = shapely.buffer(g, step, quad_segs=2)
    return stretched(g, 1 / cos)


def drop_small(land: Geometry, lake_km2: Callable[[Polygon], float],
               island_km2: Callable[[Polygon], float]) -> Geometry:
    kept = []
    for poly in polygons(land):
        if km2(poly) < island_km2(poly):
            continue
        holes = [h for h in poly.interiors if km2(Polygon(h)) >= lake_km2(Polygon(h))]
        kept.append(Polygon(poly.exterior, holes))
    return MultiPolygon(kept)


def on_cut(xy: np.ndarray, cuts: Iterable[tuple[float, ...]]) -> np.ndarray:
    """Points on the edge of one of the boxes, which must stay where they are."""
    hit = np.zeros(len(xy), dtype=bool)
    x, y = xy[:, 0], xy[:, 1]
    for w, s, e, n in cuts:
        inside = (x > w - 1e-9) & (x < e + 1e-9) & (y > s - 1e-9) & (y < n + 1e-9)
        edge = (abs(x - w) < 1e-9) | (abs(x - e) < 1e-9) | (abs(y - s) < 1e-9) | (abs(y - n) < 1e-9)
        hit |= inside & edge
    return hit


def simplify_ring(xy: np.ndarray, tolerance: Tolerance, cuts: list[tuple[float, ...]]) -> np.ndarray:
    """Visvalingam-Whyatt: drop the point whose triangle with its neighbours is smallest, until
    every triangle is as large as the square of the tolerance where it is. `xy` is not closed."""
    n = len(xy)
    if n <= 4:
        return xy
    cos = np.cos(np.radians(xy[:, 1]))
    x, y = (xy[:, 0] * cos.mean()).tolist(), xy[:, 1].tolist()
    limit = (tolerance(xy) ** 2).tolist()
    fixed = on_cut(xy, cuts).tolist()
    before, after = [n - 1, *range(n - 1)], [*range(1, n), 0]

    def weight(i: int) -> float:
        if fixed[i]:
            return math.inf
        a, b = before[i], after[i]
        return abs((x[a] - x[i]) * (y[b] - y[i]) - (x[b] - x[i]) * (y[a] - y[i])) / 2 / limit[i]

    now = [weight(i) for i in range(n)]
    heap = [(w, i) for i, w in enumerate(now) if w < 1]
    heapq.heapify(heap)
    gone = [False] * n
    left = n
    while heap and left > 4:
        w, i = heapq.heappop(heap)
        if gone[i] or w != now[i]:
            continue
        gone[i] = True
        left -= 1
        a, b = before[i], after[i]
        after[a], before[b] = b, a
        for j in (a, b):
            now[j] = max(w, weight(j))
            if now[j] < 1:
                heapq.heappush(heap, (now[j], j))
    return xy[~np.array(gone)]


def simplify(land: Geometry, tolerance: Tolerance, cuts: list[tuple[float, ...]], scale: int) -> list[Polygon]:
    out = []
    for poly in polygons(land):
        rings = [simplify_ring(shapely.get_coordinates(r)[:-1], tolerance, cuts)
                 for r in (poly.exterior, *poly.interiors)]
        rings = [r for r in rings if len(r) >= 3]
        if rings:
            out.append(Polygon(rings[0], rings[1:]))
    # Whole steps of the grid. This also repairs rings that dropping points made cross.
    snapped = shapely.set_precision(shapely.make_valid(np.array(out, dtype=object)), 1 / scale)
    return polygons(union(snapped))


# ── files ─────────────────────────────────────────────────────────────────────


def encode_ring(ring: Geometry, scale: int) -> list[int]:
    xy = np.round(shapely.get_coordinates(ring)[:-1] * scale).astype(int)
    return np.vstack([xy[:1], np.diff(xy, axis=0)]).ravel().tolist()


def encode_polygon(poly: Polygon, scale: int) -> list[list[int]]:
    return [encode_ring(r, scale) for r in (poly.exterior, *poly.interiors)]


def as_bytes(doc: dict) -> bytes:
    return (json.dumps(doc, separators=(",", ":"), ensure_ascii=False) + "\n").encode()


def compressed(data: bytes) -> int:
    return len(gzip.compress(data, 9))


# ── national map ──────────────────────────────────────────────────────────────


def natural_earth(files: Downloads, name: str) -> list[dict]:
    return json.loads(files.get(f"{NATURAL_EARTH}/{name}.geojson").read_text())["features"]


@lru_cache(maxsize=1)
def world_land(files: Downloads) -> Geometry:
    """Land without its large lakes. The eastern hemisphere is also there at its place west of
    180 degrees, so that the Aleutians and Siberia are drawn on the right side of Alaska."""
    land = union(shapely.make_valid(shape(f["geometry"])) for name in ("ne_10m_land", "ne_10m_minor_islands")
                 for f in natural_earth(files, name))
    lakes = [shapely.make_valid(shape(f["geometry"])) for f in natural_earth(files, "ne_10m_lakes")]
    # Lakes over 1,000 km2 and 16 km wide: the Great Lakes with Lake St. Clair, but not the
    # reservoirs of the Missouri.
    land = land.difference(union(g for g in lakes if km2(g) > 1_000 and not g.buffer(-0.072).is_empty))
    west = shapely.transform(shapely.intersection(land, box(100, -60, 180, 85)), lambda xy: xy - [360.0, 0.0])
    return union([shapely.intersection(land, box(-180, -60, 0, 85)), west])


def national(files: Downloads) -> dict:
    frame = box(*US_FRAME)
    land = shapely.intersection(world_land(files), frame)
    countries = geofences.load_countries()
    if countries.empty:
        geofences.pull_countries()
        countries = geofences.load_countries()
    pacific = countries["iso3"].isin(["GUM", "MNP", "ASM", "UMI"])
    us = shapely.simplify(union(countries[countries["us"] & ~pacific]["geometry"]), 0.05)
    shapely.prepare(us)
    hawaii = box(-161, 18, -154, 23)

    def tolerance(xy: np.ndarray) -> np.ndarray:
        points = shapely.points(xy)
        away = shapely.distance(points, us)
        # 0.015 degrees is under a pixel until a region fills the screen; Hawaii is seen from closer
        t = np.interp(away, [0.1, 2.0, 12.0, 40.0], [0.015, 0.04, 0.12, 0.3])
        t[shapely.contains_xy(hawaii, xy)] = 0.005
        return t

    def middle(p: Polygon) -> float:
        return float(tolerance(shapely.get_coordinates(p.representative_point()))[0])

    def smallest(p: Polygon) -> float:
        return 2.5 * (middle(p) * KM_PER_DEGREE) ** 2

    land = drop_small(land, lambda p: max(1_000.0, smallest(p)), smallest)
    cuts = [US_FRAME]
    polys = simplify(land, tolerance, cuts, US_SCALE)
    return {"scale": US_SCALE, "bounds": US_FRAME, "cuts": cuts, "sources": ["Natural Earth"],
            "land": [encode_polygon(p, US_SCALE) for p in sorted(polys, key=lambda p: -p.area)]}


def lower_48(us_map: dict) -> dict:
    """The lower 48 states out of the national map, with the same coast. In that map America
    is one shape, so its land borders come from the country outlines."""
    def ring(steps: list[int]) -> np.ndarray:
        return np.cumsum(np.array(steps).reshape(-1, 2), axis=0) / us_map["scale"]

    area = box(-130, 23, -60, 51)
    countries = geofences.load_countries()
    us = shapely.intersection(union(countries[countries["us"]]["geometry"]), area)
    others = shapely.intersection(union(countries[~countries["us"]]["geometry"]), area)
    # The outlines are finer than the coast of the map. 0.15 degrees takes the slivers of the
    # neighbours' coast with them.
    foreign = shapely.union(others, shapely.difference(shapely.buffer(others, 0.15), us))
    land = union(Polygon(ring(p[0]), [ring(hole) for hole in p[1:]]) for p in us_map["land"])
    land = shapely.difference(shapely.intersection(land, area), foreign)
    # No islands that belong to a neighbour, and no crumbs along the border.
    land = MultiPolygon([p for p in polygons(land)
                         if km2(p) > 30 and shapely.area(shapely.intersection(p, us)) > 0.3 * p.area])
    polys = simplify(land, lambda xy: np.full(len(xy), 0.004), [], us_map["scale"])
    return {"scale": us_map["scale"], "bounds": us_map["bounds"], "cuts": [], "sources": us_map["sources"],
            "land": [encode_polygon(p, us_map["scale"]) for p in sorted(polys, key=lambda p: -p.area)]}


# ── port maps ─────────────────────────────────────────────────────────────────


def shape_records(path: Path, field: str):
    import shapefile  # pyshp: only this script needs it, so it is not a dependency of the project

    return shapefile.Reader(str(path)).iterShapeRecords(fields=[field])


def counties(files: Downloads) -> tuple[list[str], np.ndarray]:
    ids, shapes = [], []
    for item in shape_records(files.get(f"{TIGER.format(year=TIGER_YEAR)}/COUNTY/tl_{TIGER_YEAR}_us_county.zip"), "GEOID"):
        ids.append(item.record["GEOID"])
        shapes.append(shapely.make_valid(shape(item.shape.__geo_interface__)))
    return ids, np.array(shapes, dtype=object)


def prepare_county(files: Downloads, geoid: str, county_wkb: bytes, folder: Path) -> None:
    """Write a county's land: its area less its water, without the ponds in it."""
    county = shapely.from_wkb(county_wkb)
    year = TIGER_YEAR_OF.get(geoid, TIGER_YEAR)
    zipped = files.get(f"{TIGER.format(year=year)}/AREAWATER/tl_{year}_{geoid}_areawater.zip")
    water = union(shapely.make_valid(shape(item.shape.__geo_interface__))
                  for item in shape_records(zipped, "MTFCC")
                  if item.record["MTFCC"] not in NOT_WATER)
    parts = np.array(polygons(water), dtype=object)
    # water at the county's edge may go on in the next county
    keep = [km2(p) > SMALLEST_LAKE_KM2 or edge
            for p, edge in zip(parts, shapely.intersects(parts, county.boundary), strict=True)]
    land = shapely.difference(county, union(parts[keep]))
    # 3 m, much less than the narrowest channel that `without_narrow` leaves
    (folder / f"{geoid}.wkb").write_bytes(shapely.to_wkb(shapely.simplify(land, 0.00003)))


def foreign_land(files: Downloads, area: Polygon, us: Geometry) -> tuple[Geometry, bool]:
    """Land outside the US: from the most detailed NOAA chart of each place, else Natural Earth.
    Also says whether any of it is from NOAA."""
    everywhere = shapely.intersection(world_land(files), area)
    abroad = shapely.difference(everywhere, shapely.buffer(us, 0.02))
    if km2(abroad) < 50:
        return (shapely.difference(everywhere, us) if not abroad.is_empty else abroad), False
    parts, left = [], area
    bounds = tuple(round(v, 2) for v in shapely.buffer(abroad, 0.1).intersection(area).bounds)
    for service, land_layer, coverage_layer in ENC_SERIES:
        coverage = shapely.intersection(union(files.layer(service, coverage_layer, bounds)), left)
        if coverage.is_empty:
            continue
        land = union(files.layer(service, land_layer, bounds))
        parts.append(shapely.intersection(land, coverage))
        left = shapely.difference(left, coverage)
    charted = bool(parts)
    parts.append(shapely.intersection(everywhere, left))
    return shapely.difference(union(parts), us), charted


def rounded_box(lon: float, lat: float, half_lon: float, half_lat: float, step: float) -> tuple[float, ...]:
    """A box around a point with its edges on multiples of `step`."""
    def snap(v: float) -> float:
        return round(round(v / step) * step, 4)

    return snap(lon - half_lon), snap(lat - half_lat), snap(lon + half_lon), snap(lat + half_lat)


def inner_box(lon: float, lat: float) -> tuple[float, ...]:
    return rounded_box(lon, lat, INNER / math.cos(math.radians(lat)), INNER, 0.05)


def port_map(files: Downloads, lon: float, lat: float, us_wkb: bytes, county_land: list[Path], anchorages) -> dict:
    """The file of a port at `lon`, `lat`. `us_wkb` is the US area around it, land and water."""
    cos = math.cos(math.radians(lat))
    inner = inner_box(lon, lat)
    outer = rounded_box(lon, lat, max(OUTER[1], 2.5 / cos), OUTER[0], 0.5)
    area = box(*inner)

    land = [shapely.clip_by_rect(shapely.from_wkb(path.read_bytes()), *inner) for path in county_land]
    abroad, charted = foreign_land(files, area, shapely.from_wkb(us_wkb))
    detailed = union([*land, abroad])
    sources = ["US Census Bureau"] * bool(land) + ["NOAA"] * charted + ["Natural Earth"]

    def away_km(xy: np.ndarray) -> np.ndarray:
        return KM_PER_DEGREE * np.hypot((xy[:, 0] - lon) * cos, xy[:, 1] - lat)

    # Channels under 30 m wide go near the port, and under 120 m further out. Ships berth on
    # rivers as narrow as the Cuyahoga in Cleveland and the Miami River.
    fine = shapely.intersection(shapely.Point(lon, lat).buffer(0.45), area)
    detailed = union([
        shapely.intersection(without_narrow(shapely.intersection(detailed, fine.buffer(0.02)), lat, 0.03), fine),
        shapely.difference(shapely.intersection(without_narrow(detailed, lat, 0.12), area), fine),
    ])
    far = shapely.difference(shapely.intersection(world_land(files), box(*outer)), area)
    land = union([shapely.simplify(shapely.intersection(detailed, area), 0.00003), far])
    cuts = [inner, outer]

    def smallest(p: Polygon, near_km2: float, far_km2: float) -> float:
        d = float(away_km(shapely.get_coordinates(p.representative_point()))[0])
        return float(np.interp(d, [20.0, 120.0], [near_km2, far_km2]))

    land = drop_small(land, lambda p: smallest(p, SMALLEST_LAKE_KM2, 12.0), lambda p: smallest(p, 0.02, 1.0))

    grounds = []
    for row in anchorages[shapely.intersects(anchorages["geometry"].to_numpy(), area)].itertuples():
        polys = polygons(shapely.set_precision(shapely.simplify(row.geometry, 0.0003), 1 / PORT_SCALE))
        if polys:
            grounds.append({"name": row.name if isinstance(row.name, str) else None,
                            "rings": [encode_polygon(p, PORT_SCALE) for p in polys]})

    finest = 0.0003
    while True:
        def tolerance(xy: np.ndarray, finest: float = finest) -> np.ndarray:
            return finest * np.interp(away_km(xy), [15, 40, 125, 160, 700], [1, 2, 6, 25, 50])

        polys = simplify(land, tolerance, cuts, PORT_SCALE)
        doc = {"scale": PORT_SCALE, "bounds": outer, "cuts": cuts, "sources": sources,
               "land": [encode_polygon(p, PORT_SCALE) for p in sorted(polys, key=lambda p: -p.area)],
               "anchorages": grounds}
        size = compressed(as_bytes(doc))
        if size <= PORT_MAX_BYTES:
            return doc
        land = MultiPolygon(polys)  # go on from here
        finest *= max(1.1, size / PORT_MAX_BYTES)


# ── command line ──────────────────────────────────────────────────────────────


def ship_anchorages():
    if not geofences.ANCHORAGES_FILE.exists():
        geofences.pull_anchorages()
    df = geofences.load_anchorages()
    section = df["cfr"].str.extract(r"^110\.(\d+)")[0].astype(float)
    return df[~(section < FIRST_ANCHORAGE_GROUND)].reset_index(drop=True)


def write(path: Path, doc: dict, note: str = "") -> None:
    data = as_bytes(doc)
    path.write_bytes(data)
    logger.info("%-34s %6.1f kB, %5.1f kB compressed%s", path.name, len(data) / 1e3, compressed(data) / 1e3, note)


def start_worker(cache: Path) -> None:
    global worker_files
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    worker_files = Downloads(cache)


def county_task(*args) -> None:
    prepare_county(worker_files, *args)


def port_task(slug: str, *args) -> None:
    doc = port_map(worker_files, *args)
    write(OUT / "ports" / f"{slug}.json", doc, f", {len(doc['anchorages'])} anchorages")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--only", help="slugs separated by commas; `us` is the national map")
    parser.add_argument("--cache", type=Path, default=config.RAW / "maps")
    parser.add_argument("--jobs", type=int, default=4, help="processes; each needs about 1 GB")
    args = parser.parse_args()
    start_worker(args.cache)
    files = worker_files
    only = set(args.only.split(",")) if args.only else None
    (OUT / "ports").mkdir(parents=True, exist_ok=True)

    if only is None or "us" in only:
        us_map = national(files)
        write(OUT / "us.json", us_map)
        write(OUT / "us-land.json", lower_48(us_map))
    ports = registry.load()
    if only is not None:
        ports = ports[ports["slug"].isin(only)]
    if ports.empty:
        return
    anchorages = ship_anchorages()
    # files that all processes read, before they start
    for name in ("ne_10m_land", "ne_10m_minor_islands", "ne_10m_lakes"):
        natural_earth(files, name)
    ids, shapes = counties(files)
    tree = shapely.STRtree(shapes)
    areas = [box(*inner_box(p.lon, p.lat)) for p in ports.itertuples()]
    near = [tree.query(area, predicate="intersects") for area in areas]
    with (tempfile.TemporaryDirectory() as tmp,
          ProcessPoolExecutor(args.jobs, initializer=start_worker, initargs=(args.cache,)) as pool):
        folder = Path(tmp)
        needed = sorted({i for hits in near for i in hits})
        jobs = [pool.submit(county_task, ids[i], shapely.to_wkb(shapes[i]), folder) for i in needed]
        for job in jobs:
            job.result()
        logger.info("%d counties ready", len(jobs))
        jobs = [pool.submit(port_task, p.slug, p.lon, p.lat,
                            shapely.to_wkb(union(shapely.intersection(shapes[hits], area))),
                            [folder / f"{ids[i]}.wkb" for i in hits], anchorages)
                for p, area, hits in zip(ports.itertuples(), areas, near, strict=True)]
        for job in jobs:
            job.result()


if __name__ == "__main__":
    main()
