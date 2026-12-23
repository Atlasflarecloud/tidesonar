"""API routes for verify functionality."""

from pathlib import Path

import httpx
from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..core.client import StoreClient
from ..core.reviews import fetch_reviews
from ..core.search import search_apps
from ..core.storefronts import Country, Term

router = APIRouter(prefix="/api/verify", tags=["verify"])


class VerifyRequest(BaseModel):
    term: Term
    country: Country = "us"
    reviews: bool = False
    limit: int = Field(15, ge=1, le=200)
    pages: int = Field(1, ge=1, le=2)


class AppResponse(BaseModel):
    app_id: int
    name: str
    icon: str
    developer: str
    rating: float | None
    rating_count: int
    updated: str
    url: str
    price: str
    genre: str
    flags: list[str]


class ReviewResponse(BaseModel):
    app_id: int
    rating: int
    title: str
    body: str
    date: str


class VerifyResponse(BaseModel):
    apps: list[AppResponse]
    reviews: list[ReviewResponse]
    errors: list[str]


@router.post("", response_model=VerifyResponse)
async def verify(request: VerifyRequest):
    """Execute competitor verification."""
    cache_dir = Path(".cache/tidesonar")

    async with StoreClient(cache_dir) as client:
        # Search for apps
        apps = await search_apps(
            client, request.term.strip(), request.country, request.limit
        )

        # Optionally fetch reviews
        reviews = []
        errors = []

        if request.reviews:
            for app in apps:
                try:
                    app_reviews = await fetch_reviews(
                        client,
                        app.app_id,
                        request.country,
                        request.pages,
                        all_stars=True,
                    )
                    reviews.extend(app_reviews)
                except (httpx.HTTPError, ValueError, KeyError, TypeError, OSError) as e:
                    errors.append(f"{app.app_id} ({app.name}): {e!s}")

    return VerifyResponse(
        apps=[
            AppResponse(
                app_id=app.app_id,
                name=app.name,
                icon=app.icon,
                developer=app.developer,
                rating=app.rating,
                rating_count=app.rating_count,
                updated=app.updated,
                url=app.url,
                price=app.price,
                genre=app.genre,
                flags=app.flags,
            )
            for app in apps
        ],
        reviews=[
            ReviewResponse(
                app_id=r.app_id,
                rating=r.rating,
                title=r.title,
                body=r.body,
                date=r.date,
            )
            for r in reviews
        ],
        errors=errors,
    )
