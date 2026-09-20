"""API routes for verify functionality."""

from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel

from ..core.client import StoreClient
from ..core.search import search_apps
from ..core.reviews import fetch_reviews

router = APIRouter(prefix="/api/verify", tags=["verify"])


class VerifyRequest(BaseModel):
    term: str
    country: str = "us"
    reviews: bool = False
    limit: int = 15
    pages: int = 1


class AppResponse(BaseModel):
    app_id: int
    name: str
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
                        client, app.app_id, request.country, request.pages
                    )
                    reviews.extend(app_reviews)
                except Exception as e:
                    errors.append(f"{app.app_id} ({app.name}): {str(e)}")

    return VerifyResponse(
        apps=[
            AppResponse(
                app_id=app.app_id,
                name=app.name,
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
