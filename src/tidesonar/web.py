"""TideSonar Web Application - FastAPI + Jinja2."""

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from .api import (
    apps_router,
    keywords_router,
    probe_router,
    rankings_router,
    verify_router,
)
from .models import App, Keyword, Ranking, get_db, init_db
from .services import scheduler


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize database and scheduler on startup."""
    # Initialize database
    await init_db()
    print("Database initialized")

    # Start scheduler
    scheduler.start()
    print("Scheduler started")

    yield

    # Shutdown scheduler
    scheduler.shutdown()
    print("Scheduler stopped")


# Create FastAPI app
app = FastAPI(
    title="TideSonar Web",
    description="App Store 需求信号与竞品分析 / App Store Demand Signals & Competitor Analysis",
    version="0.2.0",
    lifespan=lifespan,
)

# Mount static files
static_path = Path(__file__).parent / "static"
static_path.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=str(static_path)), name="static")

# Setup templates
templates_path = Path(__file__).parent / "templates"
templates = Jinja2Templates(directory=str(templates_path))

# Include API routers
app.include_router(apps_router)
app.include_router(keywords_router)
app.include_router(probe_router)
app.include_router(verify_router)
app.include_router(rankings_router)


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


# Web Pages Routes
@app.get("/", response_class=HTMLResponse)
async def index(request: Request):
    """Home page."""
    return templates.TemplateResponse(request=request, name="index.html")


@app.get("/apps", response_class=HTMLResponse)
async def apps_page(request: Request):
    """Apps list page."""
    return templates.TemplateResponse(request=request, name="apps/list.html")


@app.get("/apps/{app_id}", response_class=HTMLResponse)
async def app_detail_page(request: Request, app_id: int):
    """App detail page."""
    return templates.TemplateResponse(
        request=request, name="apps/detail.html", context={"app_id": app_id}
    )


@app.get("/probe", response_class=HTMLResponse)
async def probe_page(request: Request):
    """Probe page."""
    return templates.TemplateResponse(request=request, name="probe.html")


@app.get("/verify", response_class=HTMLResponse)
async def verify_page(request: Request):
    """Verify page."""
    return templates.TemplateResponse(request=request, name="verify.html")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("tidesonar.web:app", host="0.0.0.0", port=8000, reload=True)
