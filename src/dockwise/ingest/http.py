"""One small HTTP helper shared by every connector: retries, backoff, and loud failures."""

from __future__ import annotations

import logging
import time
from typing import Any

import httpx

from dockwise.config import USER_AGENT

logger = logging.getLogger(__name__)

RETRYABLE_STATUS = {408, 425, 429, 500, 502, 503, 504}


class UpstreamError(RuntimeError):
    """The upstream answered, but not with usable data."""


def new_client(timeout: float = 90.0) -> httpx.Client:
    return httpx.Client(
        timeout=timeout,
        headers={"User-Agent": USER_AGENT},
        follow_redirects=True,
    )


def get_json(
    client: httpx.Client,
    url: str,
    params: dict[str, Any] | None = None,
    *,
    attempts: int = 5,
    backoff: float = 2.0,
) -> Any:
    """GET a JSON document, retrying transient failures.

    Unlike the v2 fetcher, an exhausted retry budget raises. A silently truncated
    pull is worse than a failed one: the next incremental run starts after the
    last stored date and the gap is never refilled.
    """
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            response = client.get(url, params=params)
            if response.status_code in RETRYABLE_STATUS:
                raise UpstreamError(f"HTTP {response.status_code}")
            response.raise_for_status()
            if not response.content.strip():
                raise UpstreamError("empty body")
            payload = response.json()
            # ArcGIS reports errors with HTTP 200 and an "error" object.
            if isinstance(payload, dict) and "error" in payload:
                raise UpstreamError(f"upstream error: {payload['error']}")
            return payload
        except (httpx.TransportError, UpstreamError, ValueError) as exc:
            last_error = exc
            if attempt == attempts:
                break
            wait = backoff * attempt
            logger.warning("GET %s failed (%s); retry %d/%d in %.0fs", url, exc, attempt, attempts, wait)
            time.sleep(wait)
    raise UpstreamError(f"GET {url} failed after {attempts} attempts: {last_error}")
