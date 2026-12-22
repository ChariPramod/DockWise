"""The map files the frontend serves, and the rules of the script that makes them."""

from __future__ import annotations

import gzip
import importlib.util
import json
from itertools import pairwise
from pathlib import Path

import numpy as np
import pytest
import shapely
from shapely.geometry import MultiPolygon, Polygon, box

ROOT = Path(__file__).resolve().parents[1]
MAPS = ROOT / "frontend" / "public" / "maps"
PORT_FILES = sorted((MAPS / "ports").glob("*.json"))


@pytest.fixture(scope="module")
def make_maps():
    spec = importlib.util.spec_from_file_location("make_maps", ROOT / "docs" / "make_maps.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def decode(ring: list[int], scale: int) -> np.ndarray:
    return np.cumsum(np.array(ring).reshape(-1, 2), axis=0) / scale


def land_of(doc: dict) -> shapely.Geometry:
    polys = [Polygon(rings[0], rings[1:]) for rings in
             ([decode(r, doc["scale"]) for r in poly] for poly in doc["land"])]
    return shapely.union_all(shapely.make_valid(np.array(polys, dtype=object)))


def test_national_map_is_small_and_has_the_great_lakes() -> None:
    raw = (MAPS / "us.json").read_bytes()
    assert len(gzip.compress(raw, 9)) <= 60_000
    land = land_of(json.loads(raw))
    dry = {"Kansas": (-98, 38), "Ontario": (-78, 45.5), "Sonora": (-110, 29), "Oahu": (-158, 21.5), "Alaska": (-150, 65),
           "Puerto Rico": (-66.5, 18.2), "Attu": (-187.1, 52.9), "Cuba": (-79, 22)}
    wet = {"Superior": (-87, 47.8), "Michigan": (-87, 43), "Huron": (-82.5, 44.8), "Erie": (-81, 42.2),
           "Ontario": (-77.8, 43.6), "Gulf": (-90, 26), "Chesapeake": (-76.2, 37.6)}
    assert [name for name, (x, y) in dry.items() if not shapely.contains_xy(land, x, y)] == []
    assert [name for name, (x, y) in wet.items() if shapely.contains_xy(land, x, y)] == []


def test_port_files_are_small_and_complete() -> None:
    assert len(PORT_FILES) >= 76
    for path in PORT_FILES:
        raw = path.read_bytes()
        doc = json.loads(raw)
        assert len(gzip.compress(raw, 9)) <= 40_000, path.name
        assert doc["land"], path.name
        assert doc["sources"], path.name
        assert isinstance(doc["anchorages"], list), path.name


@pytest.mark.parametrize(("slug", "wet", "dry"), [
    # a berth in the Houston Ship Channel, the anchorage off Galveston; downtown
    ("houston", [(-95.206, 29.7404), (-94.62, 29.20)], [(-95.37, 29.76)]),
    # the Mississippi at the French Quarter and upriver; the city
    ("new-orleans", [(-90.057, 29.955), (-90.44, 29.997)], [(-90.09, 29.96)]),
    ("new-york-new-jersey", [(-74.05, 40.65), (-73.998, 40.78)], [(-73.97, 40.78), (-74.15, 40.58)]),
    # the river, Lake Erie, both sides of Lake St. Clair
    ("detroit", [(-83.06, 42.32), (-83.1, 41.9), (-82.8, 42.45), (-82.5, 42.4)], [(-83.1, 42.36), (-83.0, 42.28)]),
])
def test_ships_float_and_cities_do_not(slug: str, wet: list, dry: list) -> None:
    land = land_of(json.loads((MAPS / "ports" / f"{slug}.json").read_text()))
    assert [p for p in wet if shapely.contains_xy(land, *p)] == []
    assert [p for p in dry if not shapely.contains_xy(land, *p)] == []


def test_encoded_rings_decode_to_the_same_points(make_maps) -> None:
    ring = Polygon([(-95.1234, 29.5), (-95.0, 29.5), (-95.0, 29.7001)])
    [encoded] = make_maps.encode_polygon(ring, 10_000)
    assert len(encoded) == 6
    assert np.allclose(decode(encoded, 10_000), shapely.get_coordinates(ring)[:-1])


def test_simplify_ring_keeps_corners_and_cuts(make_maps) -> None:
    # a square with bumps far smaller than the tolerance, and one point on the edge of a cut
    side = np.linspace(0, 1, 21)
    bumps = 0.0005 * (np.arange(21) % 2)
    xy = np.vstack([np.column_stack([side, bumps]), np.column_stack([1 - bumps, side])[1:],
                    np.column_stack([1 - side, 1 - bumps])[1:], [[0, 0.4]]])
    out = make_maps.simplify_ring(xy, lambda p: np.full(len(p), 0.05), [(0.0, -9.0, 9.0, 9.0)])
    assert len(out) < 10
    assert [0, 0.4] in out.tolist()
    assert Polygon(out).area == pytest.approx(1, abs=0.01)


def test_narrow_channels_close_and_wide_ones_stay(make_maps) -> None:
    km = 1 / make_maps.KM_PER_DEGREE
    west, east = box(0, 0, 1, 1), box(1 + 0.04 * km, 0, 2, 1)
    assert len(make_maps.polygons(make_maps.without_narrow(MultiPolygon([west, east]), 0, 0.06))) == 1
    east = box(1 + 0.2 * km, 0, 2, 1)
    assert len(make_maps.polygons(make_maps.without_narrow(MultiPolygon([west, east]), 0, 0.06))) == 2


def test_a_box_around_a_port_has_round_edges(make_maps) -> None:
    west, south, east, north = make_maps.rounded_box(-95.14, 29.72, 1.32, 1.15, 0.05)
    assert all(abs(v / 0.05 - round(v / 0.05)) < 1e-6 for v in (west, south, east, north))
    assert all(a < b for a, b in pairwise((west, -95.14, east)))
