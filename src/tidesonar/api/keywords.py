"""API routes for keyword management."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from ..core.storefronts import STORE_CODES, Country, Term
from ..models import App, Keyword, get_db

router = APIRouter(prefix="/api", tags=["keywords"])


class KeywordCreate(BaseModel):
    term: Term
    country: Country = "us"


class KeywordResponse(BaseModel):
    id: int
    term: str
    country: str
    is_active: bool
    current_rank: int | None = None
    note: str = ""
    tags: list[dict] = []

    model_config = {"from_attributes": True}


@router.get("/apps/{app_id}/keywords")
async def list_keywords(
    app_id: int, db: Annotated[AsyncSession, Depends(get_db)], days: int = 0
):
    from ..services.market import inventory

    return await inventory(db, app_id, days)


@router.post("/apps/{app_id}/keywords", response_model=KeywordResponse)
async def create_keyword(
    app_id: int,
    keyword_data: KeywordCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Add a keyword to track for an app."""
    # Check if app exists
    stmt = select(App).where(App.id == app_id)
    result = await db.execute(stmt)
    app = result.scalar_one_or_none()

    if not app:
        raise HTTPException(status_code=404, detail="App not found")

    if await db.scalar(
        select(Keyword.id).where(
            Keyword.app_id == app_id,
            Keyword.country == keyword_data.country,
            func.casefold(Keyword.term) == keyword_data.term.casefold(),
        )
    ):
        raise HTTPException(409, "该关键词已在追踪")
    keyword = Keyword(
        app_id=app_id,
        term=keyword_data.term.strip(),
        country=keyword_data.country,
    )
    if keyword.country not in STORE_CODES:
        raise HTTPException(status_code=422, detail="Unsupported App Store storefront")

    try:
        db.add(keyword)
        await db.commit()
        await db.refresh(keyword)
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=400, detail="Keyword already exists for this app"
        )

    return KeywordResponse(
        id=keyword.id,
        term=keyword.term,
        country=keyword.country,
        is_active=keyword.is_active,
        current_rank=None,
        note=keyword.note,
        tags=[],
    )


@router.delete("/keywords/{keyword_id}")
async def delete_keyword(keyword_id: int, db: Annotated[AsyncSession, Depends(get_db)]):
    """Delete a keyword."""
    stmt = select(Keyword).where(Keyword.id == keyword_id)
    result = await db.execute(stmt)
    keyword = result.scalar_one_or_none()

    if not keyword:
        raise HTTPException(status_code=404, detail="Keyword not found")

    await db.delete(keyword)
    await db.commit()

    return {"message": "Keyword deleted successfully"}


@router.patch("/keywords/{keyword_id}/toggle")
async def toggle_keyword(keyword_id: int, db: Annotated[AsyncSession, Depends(get_db)]):
    """Toggle keyword active status."""
    stmt = select(Keyword).where(Keyword.id == keyword_id)
    result = await db.execute(stmt)
    keyword = result.scalar_one_or_none()

    if not keyword:
        raise HTTPException(status_code=404, detail="Keyword not found")

    keyword.is_active = not keyword.is_active
    await db.commit()

    return {"is_active": keyword.is_active}
