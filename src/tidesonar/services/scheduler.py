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

    return scheduler


# Global scheduler instance
scheduler = create_scheduler()
