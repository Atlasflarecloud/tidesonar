"""Task scheduler for periodic ranking updates."""

from pathlib import Path

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from .ranking_tracker import update_all_active_rankings

CACHE_DIR = Path(".cache/tidesonar")


def create_scheduler() -> AsyncIOScheduler:
    """Create and configure the APScheduler instance."""
    scheduler = AsyncIOScheduler()

    # Schedule daily ranking updates at 3 AM
    scheduler.add_job(
        update_all_active_rankings,
        trigger=CronTrigger(hour=3, minute=0),
        args=[CACHE_DIR],
        id="daily_ranking_update",
        name="Update all keyword rankings",
        replace_existing=True,
    )

    scheduler.add_job(
        update_ratings,
        trigger=CronTrigger(hour=4, minute=0),
        id="ratings",
        replace_existing=True,
    )
    return scheduler


async def update_ratings():
    import asyncio

    from sqlalchemy import select

    from ..core.storefronts import STORE_CODES
    from ..models import App
    from ..models.database import async_session_maker
    from .market import start_scan

    async with async_session_maker() as db:
        ids = list(
            await db.scalars(
                select(App.id).where(App.app_id > 0, App.paused.is_(False))
            )
        )
    for ident in ids:
        job = start_scan(ident, STORE_CODES)
        while job["running"]:
            await asyncio.sleep(2)


# Global scheduler instance
scheduler = create_scheduler()
