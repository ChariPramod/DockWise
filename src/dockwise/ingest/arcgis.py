"""Paged reader for ArcGIS FeatureServer layers.

Uses keyset pagination on the object id (`oid > last ORDER BY oid`) instead of
`resultOffset`. Offsets get slow and unstable on large layers, and the v2
fixed-width OID windows silently skipped rows when a window timed out.
"""

from __future__ import annotations

import logging
from collections.abc import Iterator
from typing import Any

import httpx

from dockwise.ingest.http import get_json, new_client

logger = logging.getLogger(__name__)


def layer_info(layer_url: str, client: httpx.Client | None = None) -> dict[str, Any]:
    own = client is None
    client = client or new_client()
    try:
        return get_json(client, layer_url, {"f": "json"})
    finally:
        if own:
            client.close()


def count(layer_url: str, where: str = "1=1", client: httpx.Client | None = None) -> int:
    own = client is None
    client = client or new_client()
    try:
        payload = get_json(
            client, f"{layer_url}/query", {"where": where, "returnCountOnly": "true", "f": "json"}
        )
        return int(payload["count"])
    finally:
        if own:
            client.close()


def iter_features(
    layer_url: str,
    where: str = "1=1",
    *,
    out_fields: str = "*",
    oid_field: str = "ObjectId",
    page_size: int = 1000,
    geometry: bool = False,
    client: httpx.Client | None = None,
) -> Iterator[dict[str, Any]]:
    """Yield every feature matching `where`, in object-id order.

    With `geometry=False` each item is the attribute dict. With `geometry=True`
    each item is a GeoJSON Feature in WGS84.
    """
    own = client is None
    client = client or new_client()
    last_oid = -1
    fetched = 0
    try:
        while True:
            params: dict[str, Any] = {
                "where": f"({where}) AND {oid_field} > {last_oid}",
                "outFields": out_fields,
                "orderByFields": f"{oid_field} ASC",
                "resultRecordCount": page_size,
                "returnGeometry": "true" if geometry else "false",
                "f": "geojson" if geometry else "json",
            }
            if geometry:
                params["outSR"] = 4326
            payload = get_json(client, f"{layer_url}/query", params)
            features = payload.get("features", [])
            if not features:
                break
            for feature in features:
                if geometry:
                    yield feature
                    last_oid = int(feature["properties"][oid_field])
                else:
                    yield feature["attributes"]
                    last_oid = int(feature["attributes"][oid_field])
            fetched += len(features)
            logger.debug("%s: %d features so far", layer_url.rsplit("/", 3)[-3], fetched)
            exceeded = bool(
                payload.get("exceededTransferLimit")
                or payload.get("properties", {}).get("exceededTransferLimit")
            )
            if len(features) < page_size and not exceeded:
                break
    finally:
        if own:
            client.close()
