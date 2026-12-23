"""Match the existing SQLite UTC timestamps, which have no offset column."""

from datetime import UTC, datetime


def utc_now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)
