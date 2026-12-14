"""Geographic lookups shared by the label builders.

Three questions about a vessel position:

* how far is the nearest real dock (USACE)?
* is it inside a designated anchorage (NOAA)?
* which port is it most plausibly waiting for?

The last one is not "the nearest port". Container ships drifting off Los
Angeles are nearer to the El Segundo oil terminal than to the container
terminals they are queueing for. Attribution therefore weighs each candidate
port by how many vessels of the same class call there, divided by distance
squared. It is a stand-in until attribution is learned from observed
wait-then-berth sequences (see `episodes.py`).
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache

import numpy as np
import shapely
from sklearn.neighbors import BallTree

from dockwise.ingest import geofences
from dockwise.ports import registry

EARTH_RADIUS_M = 6_371_000.0
METERS_PER_NM = 1852.0

PORT_RADIUS_NM = 60.0  # a waiting vessel must be this close to some port (see validate.py)
ATTRIBUTION_RADIUS_NM = 60.0  # candidate ports for attribution
MIN_GRAVITY_NM = 3.0  # distances below this are treated as equal

# Waters that US shore receivers can see but that serve a foreign port. Only the
# Canadian side of the Salish Sea matters in practice: Vancouver's anchorages
# and berths are within range of Cherry Point and Bellingham. The outline
# follows the boundary through Juan de Fuca, Haro Strait and Boundary Pass
# closely enough for anchorages; it is a stopgap for a proper maritime-boundary
# layer, and stops mattering once attribution is learned from observed berths.
FOREIGN_WATERS = shapely.Polygon(
    [
        (-124.75, 48.49), (-124.01, 48.30), (-123.54, 48.225), (-123.25, 48.283),
        (-123.115, 48.423), (-123.16, 48.453), (-123.22, 48.548), (-123.27, 48.69),
        (-123.01, 48.767), (-123.01, 48.83), (-123.32, 49.0), (-122.0, 49.0),
        (-122.0, 50.5), (-126.5, 50.5), (-126.5, 48.49),
    ]
)  # fmt: skip


def _radians(lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
    return np.radians(np.column_stack([lat, lon]).astype(float))


@dataclass(frozen=True)
class Reference:
    port_names: np.ndarray
    port_calls: dict[str, np.ndarray]  # vessel class -> calls per port
    port_tree: BallTree
    dock_tree: BallTree
    anchorage_tree: shapely.STRtree
    anchorage_ids: np.ndarray

    def dock_distance_m(self, lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
        dist, _ = self.dock_tree.query(_radians(lat, lon), k=1)
        return dist[:, 0] * EARTH_RADIUS_M

    def nearest_port_nm(self, lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
        dist, _ = self.port_tree.query(_radians(lat, lon), k=1)
        return dist[:, 0] * EARTH_RADIUS_M / METERS_PER_NM

    def anchorage_id(self, lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
        """Id of the anchorage polygon containing each point, or -1."""
        points = shapely.points(np.asarray(lon, float), np.asarray(lat, float))
        point_idx, poly_idx = self.anchorage_tree.query(points, predicate="within")
        out = np.full(len(points), -1, dtype=np.int64)
        out[point_idx] = self.anchorage_ids[poly_idx]
        return out

    def attribute(
        self, lat: np.ndarray, lon: np.ndarray, vessel_class: np.ndarray
    ) -> tuple[np.ndarray, np.ndarray]:
        """Most plausible port for each position: (port name or None, distance in nm)."""
        lat, lon = np.asarray(lat, float), np.asarray(lon, float)
        n = len(lat)
        names = np.full(n, None, dtype=object)
        dist_nm = np.full(n, np.nan)
        if n == 0:
            return names, dist_nm
        foreign = shapely.contains_xy(FOREIGN_WATERS, lon, lat)
        radius = ATTRIBUTION_RADIUS_NM * METERS_PER_NM / EARTH_RADIUS_M
        idx, dist = self.port_tree.query_radius(
            _radians(lat, lon), r=radius, return_distance=True
        )
        vessel_class = np.asarray(vessel_class, dtype=object)
        for i in range(n):
            if foreign[i] or len(idx[i]) == 0:
                continue
            d = dist[i] * EARTH_RADIUS_M / METERS_PER_NM
            calls = self.port_calls[vessel_class[i]][idx[i]]
            score = (calls + 1.0) / np.maximum(d, MIN_GRAVITY_NM) ** 2
            best = int(np.argmax(score))
            names[i] = self.port_names[idx[i][best]]
            dist_nm[i] = d[best]
        return names, dist_nm


@lru_cache(maxsize=1)
def load() -> Reference:
    ports = registry.load()
    docks = geofences.load_docks()
    anchorages = geofences.load_anchorages()
    return Reference(
        port_names=ports["name"].to_numpy(dtype=object),
        port_calls={
            "cargo": ports["calls_cargo"].to_numpy(float),
            "tanker": ports["calls_tanker"].to_numpy(float),
        },
        port_tree=BallTree(_radians(ports["lat"], ports["lon"]), metric="haversine"),
        dock_tree=BallTree(_radians(docks["latitude"], docks["longitude"]), metric="haversine"),
        anchorage_tree=shapely.STRtree(anchorages["geometry"].to_numpy()),
        anchorage_ids=anchorages["anchorage_id"].to_numpy(np.int64),
    )
