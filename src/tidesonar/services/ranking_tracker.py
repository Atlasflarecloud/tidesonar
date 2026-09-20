"""Ranking tracking service for monitoring keyword positions."""

from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..core.client import StoreClient
from ..core.search import search_apps
from ..models.keyword import Keyword
from ..models.ranking import Ranking


async def track_keyword_ranking(
    session: AsyncSession,
    client: StoreClient,
    keyword: Keyword,
) -> int | None:
    """
    Track the ranking of an app for a specific keyword.

    Returns the rank (1-based) if found in top 200, None otherwise.
    """
    apps = await search_apps(client, keyword.term, keyword.country, limit=200)

    for rank, app in enumerate(apps, 1):
        if app.app_id == keyword.app.app_id:
            return rank

    return None


async def save_ranking(
    session: AsyncSession,
    keyword_id: int,
    rank: int | None,
) -> Ranking:
    """Save a ranking record to the database."""
    ranking = Ranking(keyword_id=keyword_id, rank=rank)
    session.add(ranking)
    await session.commit()
    await session.refresh(ranking)
    return ranking


async def update_all_active_rankings(cache_dir: Path) -> dict[str, int]:
    """
    Update rankings for all active keywords.

    Returns statistics about the update process.
    """
    from ..models.database import async_session_maker

    stats = {"total": 0, "success": 0, "failed": 0, "not_found": 0}

    async with async_session_maker() as session:
        # Get all active keywords with their apps
        stmt = select(Keyword).where(Keyword.is_active == True).options(
            # Eagerly load the app relationship
            # selectinload would be used here in production
        )
        result = await session.execute(stmt)
        keywords = result.scalars().all()

        stats["total"] = len(keywords)

        async with StoreClient(cache_dir) as client:
            for keyword in keywords:
                try:
                    # Refresh to get app data
                    await session.refresh(keyword, ["app"])

                    rank = await track_keyword_ranking(session, client, keyword)
                    await save_ranking(session, keyword.id, rank)

                    if rank is None:
                        stats["not_found"] += 1
                    else:
                        stats["success"] += 1

                except Exception as e:
                    stats["failed"] += 1
                    print(f"Failed to track keyword {keyword.term}: {e}")

    return stats


async def get_ranking_history(
    session: AsyncSession,
    keyword_id: int,
    limit: int = 30,
) -> list[Ranking]:
    """Get recent ranking history for a keyword."""
    stmt = (
        select(Ranking)
        .where(Ranking.keyword_id == keyword_id)
        .order_by(Ranking.checked_at.desc())
        .limit(limit)
    )
    result = await session.execute(stmt)
    return list(result.scalars().all())
