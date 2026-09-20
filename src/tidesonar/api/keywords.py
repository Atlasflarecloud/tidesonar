"""API routes for keyword management."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError

from ..models import Keyword, App, get_db

router = APIRouter(prefix="/api", tags=["keywords"])


class KeywordCreate(BaseModel):
    term: str
    country: str = "us"


class KeywordResponse(BaseModel):
    id: int
    term: str
    country: str
    is_active: bool
    current_rank: int | None = None

    class Config:
        from_attributes = True


@router.get("/apps/{app_id}/keywords", response_model=list[KeywordResponse])
async def list_keywords(app_id: int, db: Annotated[AsyncSession, Depends(get_db)]):
    """Get all keywords for an app."""
    stmt = select(Keyword).where(Keyword.app_id == app_id)
    result = await db.execute(stmt)
    keywords = result.scalars().all()

    response = []
    for keyword in keywords:
        # Get latest ranking
        await db.refresh(keyword, ["rankings"])
        current_rank = None
        if keyword.rankings:
            latest = max(keyword.rankings, key=lambda r: r.checked_at)
            current_rank = latest.rank

        response.append(
            KeywordResponse(
                id=keyword.id,
                term=keyword.term,
                country=keyword.country,
                is_active=keyword.is_active,
                current_rank=current_rank,
            )
        )

    return response


@router.post("/apps/{app_id}/keywords", response_model=KeywordResponse)
async def create_keyword(
    app_id: int, keyword_data: KeywordCreate, db: Annotated[AsyncSession, Depends(get_db)]
):
    """Add a keyword to track for an app."""
    # Check if app exists
    stmt = select(App).where(App.id == app_id)
    result = await db.execute(stmt)
    app = result.scalar_one_or_none()

    if not app:
        raise HTTPException(status_code=404, detail="App not found")

    keyword = Keyword(
        app_id=app_id,
        term=keyword_data.term.strip(),
        country=keyword_data.country,
    )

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
