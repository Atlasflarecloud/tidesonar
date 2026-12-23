"""API routes for app management."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..core.client import StoreClient
from ..core.search import search_apps
from ..core.storefronts import Country, Term
from ..models import App, get_db

Platform = Literal["ios", "ipados", "macos", "visionos"]
router = APIRouter(prefix="/api/apps", tags=["apps"])


class AppCreate(BaseModel):
    app_id: int = Field(gt=0)
    platform: Platform = "ios"
    name: Term
    bundle_id: str | None = None
    developer: str | None = None
    country: Country = "us"


class AppUpdate(BaseModel):
    folder: str | None = Field(None, max_length=100)
    paused: bool | None = None
    name: str | None = None
    bundle_id: str | None = None
    developer: str | None = None
    country: Country | None = None


class AppResponse(BaseModel):
    id: int
    app_id: int
    name: str
    bundle_id: str | None
    developer: str | None
    country: str
    folder: str
    paused: bool
    keyword_count: int = 0
    platform: Platform

    model_config = {"from_attributes": True}


@router.get("", response_model=list[AppResponse])
async def list_apps(db: Annotated[AsyncSession, Depends(get_db)]):
    """Get all tracked apps."""
    stmt = select(App)
    result = await db.execute(stmt)
    apps = result.scalars().all()

    # Get keyword counts
    response = []
    for app in apps:
        await db.refresh(app, ["keywords"])
        response.append(
            AppResponse(
                id=app.id,
                app_id=app.app_id,
                platform=app.platform,
                folder=app.folder,
                paused=app.paused,
                name=app.name,
                bundle_id=app.bundle_id,
                developer=app.developer,
                country=app.country,
                keyword_count=len(app.keywords),
            )
        )

    return response


@router.post("", response_model=AppResponse)
async def create_app(app_data: AppCreate, db: Annotated[AsyncSession, Depends(get_db)]):
    """Add a new app to track."""
    # Check if app already exists
    stmt = select(App).where(App.app_id == app_data.app_id)
    result = await db.execute(stmt)
    existing_app = result.scalar_one_or_none()

    if existing_app:
        raise HTTPException(status_code=400, detail="App already exists")

    app = App(
        app_id=app_data.app_id,
        platform=app_data.platform,
        name=app_data.name,
        bundle_id=app_data.bundle_id,
        developer=app_data.developer,
        country=app_data.country,
    )
    db.add(app)
    await db.commit()
    await db.refresh(app)

    return AppResponse(
        id=app.id,
        app_id=app.app_id,
        platform=app.platform,
        folder=app.folder,
        paused=app.paused,
        name=app.name,
        bundle_id=app.bundle_id,
        developer=app.developer,
        country=app.country,
        keyword_count=0,
    )


@router.get("/{app_id}", response_model=AppResponse)
async def get_app(app_id: int, db: Annotated[AsyncSession, Depends(get_db)]):
    """Get app details."""
    stmt = select(App).where(App.id == app_id)
    result = await db.execute(stmt)
    app = result.scalar_one_or_none()

    if not app:
        raise HTTPException(status_code=404, detail="App not found")

    await db.refresh(app, ["keywords"])

    return AppResponse(
        id=app.id,
        app_id=app.app_id,
        platform=app.platform,
        folder=app.folder,
        paused=app.paused,
        name=app.name,
        bundle_id=app.bundle_id,
        developer=app.developer,
        country=app.country,
        keyword_count=len(app.keywords),
    )


@router.put("/{app_id}", response_model=AppResponse)
async def update_app(
    app_id: int, app_data: AppUpdate, db: Annotated[AsyncSession, Depends(get_db)]
):
    """Update app information."""
    stmt = select(App).where(App.id == app_id)
    result = await db.execute(stmt)
    app = result.scalar_one_or_none()

    if not app:
        raise HTTPException(status_code=404, detail="App not found")

    if app_data.folder is not None:
        app.folder = app_data.folder.strip()
    if app_data.paused is not None:
        app.paused = app_data.paused
    if app_data.name is not None:
        app.name = app_data.name
    if app_data.bundle_id is not None:
        app.bundle_id = app_data.bundle_id
    if app_data.developer is not None:
        app.developer = app_data.developer
    if app_data.country is not None:
        app.country = app_data.country

    await db.commit()
    await db.refresh(app, ["keywords"])

    return AppResponse(
        id=app.id,
        app_id=app.app_id,
        platform=app.platform,
        folder=app.folder,
        paused=app.paused,
        name=app.name,
        bundle_id=app.bundle_id,
        developer=app.developer,
        country=app.country,
        keyword_count=len(app.keywords),
    )


@router.delete("/{app_id}")
async def delete_app(app_id: int, db: Annotated[AsyncSession, Depends(get_db)]):
    """Delete an app and all its keywords."""
    stmt = select(App).where(App.id == app_id)
    result = await db.execute(stmt)
    app = result.scalar_one_or_none()

    if not app:
        raise HTTPException(status_code=404, detail="App not found")

    await db.delete(app)
    await db.commit()

    return {"message": "App deleted successfully"}


@router.get("/search/{term}")
async def search_app_store(
    term: str, country: Country = "us", platform: Platform = "ios"
):
    """Search App Store for apps by term."""
    from pathlib import Path

    cache_dir = Path(".cache/tidesonar")
    async with StoreClient(cache_dir) as client:
        apps = await search_apps(client, term, country, limit=20, platform=platform)

    return [
        {
            "app_id": app.app_id,
            "name": app.name,
            "developer": app.developer,
            "rating": app.rating,
            "rating_count": app.rating_count,
            "price": app.price,
            "genre": app.genre,
            "icon": app.icon,
        }
        for app in apps
    ]
