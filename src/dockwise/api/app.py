"""HTTP API over the serving snapshot: `uvicorn dockwise.api.app:app` or `dockwise serve api`.

Read-only except for the advisor. Every handler is a thin wrapper around
`dockwise.serving.service`, the same functions the advisor's tools call, so the
numbers on the page and the numbers in an advisor answer cannot disagree.

Interactive documentation is at /docs once the server is running.
"""

from __future__ import annotations

import logging
import os
from datetime import date

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from dockwise import __version__
from dockwise.serving import service
from dockwise.serving.service import InvalidInput, PortNotFound

logger = logging.getLogger(__name__)

PREFIX = "/api/v3"
DEFAULT_ORIGINS = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173"
# What a client is told when no snapshot can be read. The cause, with its file path, goes to the
# log only: paths describe the server, not the data.
NO_SNAPSHOT_DETAIL = "no serving snapshot is available: install the demo with `dockwise demo`, or publish one with `dockwise serve publish`"


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: str | None = Field(default=None, max_length=64)


def create_app() -> FastAPI:
    app = FastAPI(
        title="DockWise API",
        version=__version__,
        description="Ships waiting and at berth at US ports, forecasts, waiting-time estimates, "
                    "unusual events and a grounded advisor. All figures come from a published snapshot "
                    "and state the data date they describe.",
    )
    origins = [o.strip() for o in os.environ.get("DOCKWISE_CORS_ORIGINS", DEFAULT_ORIGINS).split(",") if o.strip()]
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"], allow_headers=["*"])

    @app.exception_handler(PortNotFound)
    async def _port_not_found(_: Request, exc: PortNotFound) -> JSONResponse:
        return JSONResponse(status_code=404, content={"detail": str(exc), "candidates": list(exc.candidates)})

    @app.exception_handler(InvalidInput)
    async def _invalid(_: Request, exc: InvalidInput) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": str(exc)})

    @app.exception_handler(FileNotFoundError)
    async def _no_snapshot(_: Request, exc: FileNotFoundError) -> JSONResponse:
        logger.warning("serving snapshot unavailable: %s", exc)
        return JSONResponse(status_code=503, content={"detail": NO_SNAPSHOT_DETAIL})

    @app.get(f"{PREFIX}/health")
    def health() -> dict:
        try:
            m = service.meta()
        except FileNotFoundError:
            return {"status": "no_snapshot"}
        return {"status": "ok", "as_of": m["as_of"], "built_at": m["built_at"]}

    @app.get(f"{PREFIX}/meta")
    def meta() -> dict:
        return service.meta()

    @app.get(f"{PREFIX}/ports")
    def ports(monitored: bool = True, region: str | None = None) -> dict:
        return service.list_ports(monitored_only=monitored, region=region)

    @app.get(f"{PREFIX}/ports/{{port}}")
    def port(port: str) -> dict:
        return service.port_status(port)

    @app.get(f"{PREFIX}/ports/{{port}}/queue")
    def queue(port: str, start: date | None = None, end: date | None = None,
              days: int | None = Query(default=None, ge=1, le=service.MAX_HISTORY_DAYS)) -> dict:
        return service.queue_history(port, start=start, end=end, days=days)

    @app.get(f"{PREFIX}/ports/{{port}}/forecast")
    def forecast(port: str) -> dict:
        return service.forecast(port)

    @app.get(f"{PREFIX}/ports/{{port}}/wait-time")
    def wait_time(port: str, vessel_class: str = "cargo",
                  length_m: float | None = Query(default=None, ge=service.SHIP_LENGTH_M[0],
                                                 le=service.SHIP_LENGTH_M[1])) -> dict:
        return service.wait_estimate(port, vessel_class=vessel_class, length_m=length_m)

    @app.get(f"{PREFIX}/ports/{{port}}/vessels")
    def port_vessels(port: str, state: str | None = None) -> dict:
        return service.vessels(port=port, state=state)

    @app.get(f"{PREFIX}/vessels")
    def all_vessels(state: str | None = None) -> dict:
        return service.vessels(state=state)

    @app.get(f"{PREFIX}/anomalies")
    def anomalies(port: str | None = None, since: date | None = None, region: str | None = None,
                  limit: int = Query(default=50, ge=1, le=service.MAX_ANOMALIES),
                  offset: int = Query(default=0, ge=0)) -> dict:
        return service.anomalies(port=port, since=since, limit=limit, region=region, offset=offset)

    @app.get(f"{PREFIX}/compare")
    def compare(ports: str = Query(description="Comma-separated port names or slugs")) -> dict:
        names = [p.strip() for p in ports.split(",") if p.strip()]
        if not 2 <= len(names) <= 8:
            raise HTTPException(status_code=422, detail="give between 2 and 8 ports")
        return service.compare(names)

    @app.get(f"{PREFIX}/rank")
    def rank(metric: str = "waiting", region: str | None = None,
             n: int = Query(default=10, ge=1, le=50), ascending: bool = False) -> dict:
        return service.rank(region=region, metric=metric, n=n, ascending=ascending)

    @app.get(f"{PREFIX}/models")
    def models() -> dict:
        return service.models()

    @app.get(f"{PREFIX}/validation")
    def validation() -> dict:
        return service.validation()

    @app.get(f"{PREFIX}/explain")
    def explain(topic: str = Query(min_length=2, max_length=200)) -> dict:
        return service.explain(topic)

    @app.post(f"{PREFIX}/advisor/chat")
    def advisor_chat(body: ChatRequest) -> dict:
        from dockwise.advisor import agent

        return agent.default_advisor().answer(body.message, session_id=body.session_id).to_dict()

    return app


app = create_app()
