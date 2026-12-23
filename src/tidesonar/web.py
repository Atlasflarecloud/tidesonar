"""TideSonar Web Application - FastAPI + React."""

import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import bridge
from .api import (
    apps_router,
    keywords_router,
    probe_router,
    rankings_router,
    research_router,
    verify_router,
)
from .models import App, Keyword, Ranking, get_db, init_db
from .models.database import async_session_maker
from .models.market import Schedule
from .services import market, scheduler


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize database and scheduler on startup."""
    # Initialize database
    await init_db()
    print("Database initialized")

    # Start scheduler
    await configure()
    scheduler.start()
    print("Scheduler started")

    try:
        async with bridge.mcp.session_manager.run():
            yield
    finally:
        scheduler.shutdown()
        for task in list(market.tasks):
            task.cancel()
        await asyncio.gather(*market.tasks, return_exceptions=True)
    print("Scheduler stopped")


# Create FastAPI app
app = FastAPI(
    title="TideSonar Web",
    description="App Store 需求信号与竞品分析 / App Store Demand Signals & Competitor Analysis",
    version="0.4.0",
    lifespan=lifespan,
)

# Mount static files
static_path = Path(__file__).parent / "static"
static_path.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=str(static_path)), name="static")

# Include API routers
app.include_router(apps_router)
app.include_router(keywords_router)
app.include_router(probe_router)
app.include_router(verify_router)
app.include_router(rankings_router)
app.include_router(research_router)
app.router.routes.extend(bridge.http.routes)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=["127.0.0.1", "localhost", "[::1]", "testserver"],
)


@app.middleware("http")
async def local(request: Request, call_next):
    origin = request.headers.get("origin")
    if request.url.path.rstrip("/") == "/mcp":
        if not bridge.enabled:
            return Response(status_code=404)
        if (
            not request.client
            or request.client.host not in ("127.0.0.1", "::1")
            or origin
        ):
            return Response(status_code=403)
        if not bridge.allow():
            return Response(status_code=429)
    if (
        origin
        and origin != str(request.base_url).rstrip("/")
        and request.method != "GET"
    ):
        return Response(status_code=403)
    return await call_next(request)


@app.exception_handler(httpx.HTTPError)
async def upstream(request, exc):
    return JSONResponse(
        {"detail": "外部数据请求失败，请稍后重试 · " + str(exc)[:200]}, status_code=502
    )


class Times(BaseModel):
    keywords: str = Field("03:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    ratings: str = Field("04:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")


times = Times()


async def configure(body=None):
    global times
    async with async_session_maker() as db:
        if body:
            await db.merge(Schedule(id=1, **body.model_dump()))
            await db.commit()
        row = await db.get(Schedule, 1)
    times = Times.model_validate(row, from_attributes=True) if row else Times()
    for key, value in [
        ("daily_ranking_update", times.keywords),
        ("ratings", times.ratings),
    ]:
        h, m = map(int, value.split(":"))
        scheduler.reschedule_job(key, trigger="cron", hour=h, minute=m)


@app.put("/api/settings/schedule")
async def set_times(body: Times):
    await configure(body)
    return await settings()


@app.get("/api/settings")
async def settings():
    return {
        "times": times,
        "ai": bool(os.getenv("TIDESONAR_OLLAMA_MODEL")),
        "deepl": bool(os.getenv("DEEPL_API_KEY")),
        "mcp": bridge.enabled,
        "tools": [t.name for t in await bridge.mcp.list_tools()],
    }


@app.post("/api/settings/mcp")
async def toggle_mcp(request: Request, enabled: bool):
    if request.headers.get("X-TideSonar") != "local":
        return Response(status_code=403)
    bridge.enabled = enabled
    return await settings()


@app.get("/api/dashboard")
async def dashboard_data(db: Annotated[AsyncSession, Depends(get_db)]):
    """Return exact dashboard counts without extrapolating missing data."""
    app_count = await db.scalar(select(func.count(App.id))) or 0
    active_keywords = (
        await db.scalar(
            select(func.count(Keyword.id)).where(Keyword.is_active.is_(True))
        )
        or 0
    )
    rank_checks = await db.scalar(select(func.count(Ranking.id))) or 0
    average_rank = await db.scalar(
        select(func.avg(Ranking.rank)).where(Ranking.rank.is_not(None))
    )
    return {
        "apps": int(app_count),
        "active_keywords": int(active_keywords),
        "rank_checks": int(rank_checks),
        "average_rank": round(float(average_rank), 1)
        if average_rank is not None
        else None,
    }


@app.get("/", include_in_schema=False)
@app.get("/apps", include_in_schema=False)
@app.get("/apps/{app_id:int}", include_in_schema=False)
@app.get("/probe", include_in_schema=False)
@app.get("/verify", include_in_schema=False)
@app.get("/tools", include_in_schema=False)
async def workspace():
    return FileResponse(
        static_path / "ui" / "index.html", headers={"Cache-Control": "no-cache"}
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("tidesonar.web:app", host="127.0.0.1", port=8000, reload=True)
