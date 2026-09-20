"""TideSonar Web Application - FastAPI + Jinja2."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from .models import init_db
from .services import scheduler
from .api import (
    apps_router,
    keywords_router,
    probe_router,
    verify_router,
    rankings_router,
)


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


# Web Pages Routes
@app.get("/", response_class=HTMLResponse)
async def index(request: Request):
    """Home page."""
    return templates.TemplateResponse(
        request=request, name="index.html"
    )


@app.get("/apps", response_class=HTMLResponse)
async def apps_page(request: Request):
    """Apps list page."""
    return templates.TemplateResponse(
        request=request, name="apps/list.html"
    )


@app.get("/apps/{app_id}", response_class=HTMLResponse)
async def app_detail_page(request: Request, app_id: int):
    """App detail page."""
    return templates.TemplateResponse(
        request=request, name="apps/detail.html", context={"app_id": app_id}
    )


@app.get("/probe", response_class=HTMLResponse)
async def probe_page(request: Request):
    """Probe page."""
    return templates.TemplateResponse(
        request=request, name="probe.html"
    )


@app.get("/verify", response_class=HTMLResponse)
async def verify_page(request: Request):
    """Verify page."""
    return templates.TemplateResponse(
        request=request, name="verify.html"
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("tidesonar.web:app", host="0.0.0.0", port=8000, reload=True)
