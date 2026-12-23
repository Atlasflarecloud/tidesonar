"""Database configuration and session management."""

import os
from collections.abc import AsyncGenerator
from pathlib import Path

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Base class for all models."""


# Database file location
DB_PATH = Path(os.getenv("TIDESONAR_DB", ".cache/tidesonar/tidesonar.db")).resolve()

# Create async engine
engine = create_async_engine(
    f"sqlite+aiosqlite:///{DB_PATH}",
    echo=False,
    connect_args={"check_same_thread": False},
)


@event.listens_for(engine.sync_engine, "connect")
def enable_constraints(connection, record):
    connection.create_function("casefold", 1, str.casefold, deterministic=True)
    connection.execute("PRAGMA foreign_keys=ON")
    connection.execute("PRAGMA busy_timeout=10000")


# Create session factory
async_session_maker = async_sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Dependency for FastAPI routes to get database sessions."""
    async with async_session_maker() as session:
        yield session


async def init_db() -> None:
    """Initialize database tables."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        columns = await conn.exec_driver_sql("PRAGMA table_info(apps)")
        names = {row[1] for row in columns.fetchall()}
        if "folder" not in names:
            await conn.exec_driver_sql(
                "ALTER TABLE apps ADD COLUMN folder VARCHAR(100) NOT NULL DEFAULT ''"
            )
        if "paused" not in names:
            await conn.exec_driver_sql(
                "ALTER TABLE apps ADD COLUMN paused BOOLEAN NOT NULL DEFAULT 0"
            )
        if "platform" not in names:
            await conn.exec_driver_sql(
                "ALTER TABLE apps ADD COLUMN platform VARCHAR(12) NOT NULL DEFAULT 'ios'"
            )
        # Upgrade databases created by earlier TideSonar versions in place.
        columns = await conn.exec_driver_sql("PRAGMA table_info(keywords)")
        if "note" not in {row[1] for row in columns.fetchall()}:
            await conn.exec_driver_sql(
                "ALTER TABLE keywords ADD COLUMN note VARCHAR(2000) NOT NULL DEFAULT ''"
            )
