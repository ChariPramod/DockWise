"""Geographic lookups shared by the label builders.

Four questions about a vessel position:

* how far is the nearest real dock (USACE)?
* is it inside a designated anchorage (NOAA)?
* is it in foreign waters?
* which port is it at, or waiting for?

A ship at a berth is at the nearest port. A waiting ship is not necessarily
waiting for the nearest port: container ships drifting off Los Angeles are
nearer to the El Segundo oil terminal than to the container terminals they are
queueing for. A waiting ship is therefore charged to the candidate port with
the most calls by vessels of its class, divided by distance squared. It is a
stand-in until attribution is learned from observed wait-then-berth sequences
(see `episodes.py`).

US shore receivers also see ships bound for Canada, Mexico and the Bahamas, and
foreign waters must never be counted as a US queue. Two rules keep them out,
and a position caught by either is charged to no port (None):

* The ports of the neighbouring countries (PortWatch) are candidates too. A
  ship at a foreign berth, or waiting for a foreign port, is not in a US queue.
  The exception is a ship waiting inside a US anchorage ground (NOAA, 33 CFR
  110): it has entered US waters to wait, so it waits for a US port.
* A position in foreign waters is never charged to a US port (`foreign_waters`).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from functools import lru_cache

import numpy as np
import pandas as pd
import shapely
from sklearn.neighbors import BallTree

from dockwise.ingest import geofences, portwatch
from dockwise.ports import registry

logger = logging.getLogger(__name__)

EARTH_RADIUS_M = 6_371_000.0
METERS_PER_NM = 1852.0
NM_PER_DEGREE = 60.0  # one degree of latitude; longitude is scaled by cos(latitude) to match

PORT_RADIUS_NM = 60.0  # a waiting vessel must be this close to some port (see validate.py)
ATTRIBUTION_RADIUS_NM = 60.0  # candidate ports for attribution
MIN_GRAVITY_NM = 3.0  # distances below this are treated as equal
# A ship this close to a USACE dock point is at a US dock, as in the berth rule
# (states.BERTH_DOCK_M). The country outlines are too coarse to say so in the
# Detroit and St. Clair rivers, where they put US docks in Canada.
US_DOCK_M = 500.0

# Waters that US shore receivers can see but that serve a foreign port. Only the
# Canadian side of the Salish Sea matters in practice: Vancouver's anchorages
# and berths are within range of Cherry Point and Bellingham. The outline
# follows the boundary through Juan de Fuca, Haro Strait and Boundary Pass
# closely enough for anchorages, and along 49 degrees north through Boundary Bay,
# where the nearest-land rule of `foreign_waters` would not.
FOREIGN_WATERS = shapely.Polygon(
    [
        (-124.75, 48.49), (-124.01, 48.30), (-123.54, 48.225), (-123.25, 48.283),
        (-123.115, 48.423), (-123.16, 48.453), (-123.22, 48.548), (-123.27, 48.69),
        (-123.01, 48.767), (-123.01, 48.83), (-123.32, 49.0), (-122.0, 49.0),
        (-122.0, 50.5), (-126.5, 50.5), (-126.5, 48.49),
    ]
)  # fmt: skip
# Inside this box the treaty outline above decides, and nothing else does.
TREATY_BOX = FOREIGN_WATERS.bounds


def _radians(lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
    return np.radians(np.column_stack([lat, lon]).astype(float))


@dataclass(frozen=True)
class Border:
    """The land around a point, in that point's local projection.

    x is longitude times `scale`, the cosine of the point's latitude, and y is
    latitude, so distances come out in degrees of latitude (60 nm each).
    """

    scale: float
    land: shapely.STRtree  # country polygons (US and foreign), projected
    foreign: np.ndarray  # per polygon in `land`: True if it is not US land

    def land_at(self, lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
        """Whose land each position is in or, at sea, nearest to within ATTRIBUTION_RADIUS_NM:
        1 foreign, 0 US, -1 no land within the radius."""
        points = shapely.points(np.asarray(lon, float) * self.scale, np.asarray(lat, float))
        out = np.full(len(points), -1, dtype=np.int8)
        if len(points) == 0:
            return out
        # distance 0 inside a polygon, so the polygon a point is in is always its nearest
        point_idx, land_idx = self.land.query_nearest(
            points, max_distance=ATTRIBUTION_RADIUS_NM / NM_PER_DEGREE, all_matches=False
        )
        out[point_idx] = self.foreign[land_idx]
        return out

    def foreign_at(self, lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
        """Inside a foreign polygon, or at sea with foreign land the nearest within the radius."""
        return self.land_at(lat, lon) == 1


def border_of(lat: float, lon: float, countries: pd.DataFrame, reach_nm: float,
              *, foreign_only: bool = True) -> Border | None:
    """The land around a point that positions up to `reach_nm` from it can be tested against.

    That is the land within `reach_nm` plus ATTRIBUTION_RADIUS_NM, the radius of
    the nearest-land test. None when there is none or, with `foreign_only`, when
    none of it is foreign: no position within the reach can then be in foreign
    waters. `countries` holds `us` and `geometry` (lon, lat).
    """
    if countries.empty:
        return None
    scale = float(np.cos(np.radians(lat)))
    extent = (reach_nm + ATTRIBUTION_RADIUS_NM) / NM_PER_DEGREE
    box = (lon - extent / scale, lat - extent, lon + extent / scale, lat + extent)
    clipped = shapely.clip_by_rect(countries["geometry"].to_numpy(), *box)
    parts, owner = shapely.get_parts(clipped, return_index=True)
    keep = ~shapely.is_empty(parts) & (shapely.area(parts) > 0)
    parts, owner = parts[keep], owner[keep]
    foreign = ~countries["us"].to_numpy(bool)[owner]
    if len(parts) == 0 or (foreign_only and not foreign.any()):
        return None
    projected = shapely.transform(parts, lambda xy: xy * np.array([scale, 1.0]))
    if foreign_only and shapely.distance(shapely.Point(lon * scale, lat), projected[foreign]).min() > extent:
        return None
    return Border(scale=scale, land=shapely.STRtree(projected), foreign=foreign)


def in_treaty_box(lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
    min_lon, min_lat, max_lon, max_lat = TREATY_BOX
    return (lon >= min_lon) & (lon <= max_lon) & (lat >= min_lat) & (lat <= max_lat)


def in_us_waters(lat: float, lon: float, countries: pd.DataFrame) -> bool:
    """Whether one position is in US waters by the rules of `Reference.foreign_waters`, in its
    own projection. A position with no land within the radius is in nobody's waters."""
    if in_treaty_box(np.array([lat]), np.array([lon]))[0]:
        return not shapely.contains_xy(FOREIGN_WATERS, lon, lat)
    border = border_of(lat, lon, countries, 0.0, foreign_only=False)
    return border is not None and border.land_at(np.array([lat]), np.array([lon]))[0] == 0


@dataclass(frozen=True)
class Reference:
    port_names: np.ndarray
    port_calls: dict[str, np.ndarray]  # vessel class -> calls per port
    port_tree: BallTree
    dock_tree: BallTree
    anchorage_tree: shapely.STRtree
    anchorage_ids: np.ndarray
    # Ports of the neighbouring countries: they compete for ships but count nowhere.
    foreign_calls: dict[str, np.ndarray] | None = None
    foreign_tree: BallTree | None = None
    # US port index -> the land within reach of it, for ports that have foreign land in reach
    borders: dict[int, Border] | None = None

    def dock_distance_m(self, lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
        dist, _ = self.dock_tree.query(_radians(lat, lon), k=1)
        return dist[:, 0] * EARTH_RADIUS_M

    def nearest_port_nm(self, lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
        """Distance to the nearest US port."""
        dist, _ = self.port_tree.query(_radians(lat, lon), k=1)
        return dist[:, 0] * EARTH_RADIUS_M / METERS_PER_NM

    def anchorage_id(self, lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
        """Id of the anchorage polygon containing each point, or -1."""
        points = shapely.points(np.asarray(lon, float), np.asarray(lat, float))
        point_idx, poly_idx = self.anchorage_tree.query(points, predicate="within")
        out = np.full(len(points), -1, dtype=np.int64)
        out[point_idx] = self.anchorage_ids[poly_idx]
        return out

    def foreign_waters(self, lat: np.ndarray, lon: np.ndarray, port: np.ndarray) -> np.ndarray:
        """Whether each position, charged to US port number `port`, is in foreign waters.

        * Inside TREATY_BOX (the Salish Sea): inside FOREIGN_WATERS, which
          follows the treaty boundary.
        * Elsewhere, when foreign land is within reach of the port: inside a
          non-US country polygon (Natural Earth, 1:10m), or, at sea, with
          foreign land the nearest land within ATTRIBUTION_RADIUS_NM. That
          equidistance rule approximates the maritime boundaries near the
          coast (off Tijuana, the Rio Grande and the Florida Straits). Natural
          Earth's polygons cover the Great Lakes and the rivers between them,
          split at the boundary, so the Canadian half of Lake Erie is inside
          Canada; were a lake left out, the nearest-shore test would decide.
        * Never inside a NOAA anchorage or within US_DOCK_M of a USACE dock:
          both lists cover US waters only, and they are exact where the
          outlines are not (the Belle Isle anchorage in the Detroit River
          lies wholly inside Canada's 1:10m outline).

        Distances use the port's local projection (`Border`). A position
        charged to a port with no foreign land in reach is not tested: no
        foreign land can be within the radius of it.
        """
        lat, lon, port = np.asarray(lat, float), np.asarray(lon, float), np.asarray(port)
        foreign = shapely.contains_xy(FOREIGN_WATERS, lon, lat)
        treaty = in_treaty_box(lat, lon)
        for p, border in (self.borders or {}).items():
            sel = np.flatnonzero((port == p) & ~treaty)
            if len(sel):
                foreign[sel] = border.foreign_at(lat[sel], lon[sel])
        sel = np.flatnonzero(foreign)
        if len(sel):
            in_anchorage = self.anchorage_id(lat[sel], lon[sel]) >= 0
            at_dock = self.dock_distance_m(lat[sel], lon[sel]) <= US_DOCK_M
            foreign[sel[in_anchorage | at_dock]] = False
        return foreign

    def attribute(
        self, lat: np.ndarray, lon: np.ndarray, vessel_class: np.ndarray, at_berth: np.ndarray | None = None
    ) -> tuple[np.ndarray, np.ndarray]:
        """The US port each position is charged to: (port name or None, distance in nm).

        Candidates are the US and foreign ports within ATTRIBUTION_RADIUS_NM,
        and only the US ports for a waiting ship inside a NOAA anchorage. A
        ship at a berth (`at_berth`) is at the nearest candidate. A waiting
        ship is waiting for the candidate with the highest score: calls by
        its vessel class plus one, over the distance squared (distances under
        MIN_GRAVITY_NM count as equal). A ship charged to a foreign port, in
        foreign waters (`foreign_waters`) or with no candidate gets None.
        """
        lat, lon = np.asarray(lat, float), np.asarray(lon, float)
        n = len(lat)
        names = np.full(n, None, dtype=object)
        dist_nm = np.full(n, np.nan)
        if n == 0:
            return names, dist_nm
        at_berth = np.zeros(n, dtype=bool) if at_berth is None else np.asarray(at_berth, dtype=bool)
        vessel_class = np.asarray(vessel_class, dtype=object)
        radius = ATTRIBUTION_RADIUS_NM * METERS_PER_NM / EARTH_RADIUS_M
        points = _radians(lat, lon)
        idx, dist = self.port_tree.query_radius(points, r=radius, return_distance=True)
        if self.foreign_tree is None:
            f_idx = f_dist = [np.empty(0)] * n
        else:
            f_idx, f_dist = self.foreign_tree.query_radius(points, r=radius, return_distance=True)
        us_only = ~at_berth & (self.anchorage_id(lat, lon) >= 0)  # waiting in a US anchorage ground
        to_nm = EARTH_RADIUS_M / METERS_PER_NM
        port = np.full(n, -1, dtype=np.int64)
        for i in range(n):
            d = dist[i] * to_nm
            calls = self.port_calls[vessel_class[i]][idx[i]]
            if len(f_idx[i]) and not us_only[i]:
                # US ports first, so a tie goes to the US port
                d = np.concatenate([d, f_dist[i] * to_nm])
                calls = np.concatenate([calls, self.foreign_calls[vessel_class[i]][f_idx[i]]])
            if len(d) == 0:
                continue
            if at_berth[i]:
                best = int(np.argmin(d))
            else:
                best = int(np.argmax((calls + 1.0) / np.maximum(d, MIN_GRAVITY_NM) ** 2))
            if best < len(idx[i]):  # a US port
                port[i] = idx[i][best]
                dist_nm[i] = d[best]
        charged = port >= 0
        foreign = np.zeros(n, dtype=bool)
        foreign[charged] = self.foreign_waters(lat[charged], lon[charged], port[charged])
        keep = charged & ~foreign
        names[keep] = self.port_names[port[keep]]
        dist_nm[~keep] = np.nan
        return names, dist_nm


def class_calls(ports: pd.DataFrame) -> dict[str, np.ndarray]:
    """Calls per port by the two vessel classes, from PortWatch's vessel counts."""
    counts = ports.reindex(columns=[*registry.CARGO_COUNTS, "vessel_count_tanker"]).fillna(0).astype(float)
    return {
        "cargo": counts[list(registry.CARGO_COUNTS)].sum(axis=1).to_numpy(float),
        "tanker": counts["vessel_count_tanker"].to_numpy(float),
    }


def build() -> Reference:
    """The reference geography from the files on disk, under the current constants."""
    ports = registry.load()
    docks = geofences.load_docks()
    anchorages = geofences.load_anchorages()
    countries = geofences.load_countries()
    if countries.empty:
        logger.warning("no country outlines (`dockwise ingest countries`): only the Salish Sea "
                       "outline marks foreign waters")
    borders = {}
    for i, (lat, lon) in enumerate(zip(ports["lat"], ports["lon"], strict=True)):
        border = border_of(lat, lon, countries, ATTRIBUTION_RADIUS_NM)
        if border is not None:
            borders[i] = border
    foreign = portwatch.load_neighbour_ports()
    if foreign.empty:
        logger.warning("no neighbour ports (`dockwise ingest neighbour-ports`): ships bound for "
                       "foreign ports can be charged to US ones")
    if len(foreign) and len(countries):
        # PortWatch files some ports under the wrong country (Port Angeles, Washington, as
        # Canadian): a "foreign" port in US waters is no foreign port
        home = np.array([in_us_waters(la, lo, countries)
                         for la, lo in zip(foreign["lat"], foreign["lon"], strict=True)], dtype=bool)
        foreign = foreign[~home].reset_index(drop=True)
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
        foreign_calls=class_calls(foreign) if len(foreign) else None,
        foreign_tree=(BallTree(_radians(foreign["lat"], foreign["lon"]), metric="haversine")
                      if len(foreign) else None),
        borders=borders,
    )


@lru_cache(maxsize=1)
def load() -> Reference:
    return build()
