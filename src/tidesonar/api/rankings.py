"""API routes for ranking data."""

from datetime import datetime
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..core.client import StoreClient
from ..core.clock import utc_now
from ..models import Keyword, Ranking, get_db
from ..services.ranking_tracker import (
    get_ranking_history,
    save_ranking,
    track_keyword_ranking,
)

router = APIRouter(prefix="/api/rankings", tags=["rankings"])


class RankingResponse(BaseModel):
    id: int
    rank: int | None
    checked_at: datetime

    model_config = {"from_attributes": True}


class TrendDataPoint(BaseModel):
    date: str
    rank: int | None


class KeywordTrendResponse(BaseModel):
    keyword_id: int
    term: str
    data: list[TrendDataPoint]


@router.get("/keywords/{keyword_id}", response_model=list[RankingResponse])
async def get_keyword_rankings(
    keyword_id: int, db: Annotated[AsyncSession, Depends(get_db)], limit: int = 30
):
    """Get ranking history for a keyword."""
    rankings = await get_ranking_history(db, keyword_id, limit)
    return [
        RankingResponse(
            id=r.id,
            rank=r.rank,
            checked_at=r.checked_at,
        )
        for r in rankings
    ]


@router.get("/keywords/{keyword_id}/trend", response_model=KeywordTrendResponse)
async def get_keyword_trend(
    keyword_id: int, db: Annotated[AsyncSession, Depends(get_db)], days: int = 30
):
    """Get trend data for Chart.js visualization."""
    stmt = select(Keyword).where(Keyword.id == keyword_id)
    result = await db.execute(stmt)
    keyword = result.scalar_one_or_none()

    if not keyword:
        raise HTTPException(status_code=404, detail="Keyword not found")

    from datetime import timedelta

    since = utc_now().replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(
        days=max(0, min(days, 3650) - 1)
    )
    rankings = list(
        await db.scalars(
            select(Ranking)
            .where(Ranking.keyword_id == keyword_id, Ranking.checked_at >= since)
            .order_by(Ranking.checked_at, Ranking.id)
        )
    )
    rankings = list({r.checked_at.date(): r for r in rankings}.values())

    # Sort by date ascending for chart
    rankings.sort(key=lambda r: r.checked_at)

    return KeywordTrendResponse(
        keyword_id=keyword.id,
        term=keyword.term,
        data=[
            TrendDataPoint(
                date=r.checked_at.strftime("%Y-%m-%d"),
                rank=r.rank,
            )
            for r in rankings
        ],
    )


@router.post("/keywords/{keyword_id}/track")
async def track_keyword(
    keyword_id: int,
    background_tasks: BackgroundTasks,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Manually trigger ranking update for a keyword."""
    stmt = select(Keyword).where(Keyword.id == keyword_id)
    result = await db.execute(stmt)
    keyword = result.scalar_one_or_none()

    if not keyword:
        raise HTTPException(status_code=404, detail="Keyword not found")

    # Refresh to get app data
    await db.refresh(keyword, ["app"])

    cache_dir = Path(".cache/tidesonar")
    async with StoreClient(cache_dir, ttl=0) as client:
        rank = await track_keyword_ranking(db, client, keyword)
        if keyword.app.app_id > 0:
            await save_ranking(db, keyword.id, rank)
        else:
            await db.commit()

    return {
        "keyword_id": keyword.id,
        "term": keyword.term,
        "rank": rank,
        "message": "Ranking updated successfully",
    }


@router.post("/track-all")
async def track_all_keywords(background_tasks: BackgroundTasks):
    """Trigger ranking update for all active keywords."""
    from ..services.ranking_tracker import update_all_active_rankings

    cache_dir = Path(".cache/tidesonar")

    # Run in background
    background_tasks.add_task(update_all_active_rankings, cache_dir)

    return {"message": "Ranking update started in background"}
