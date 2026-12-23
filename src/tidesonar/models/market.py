"""Per-market search observations, reverse index and daily ratings."""

from datetime import date, datetime

from sqlalchemy import JSON, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class Schedule(Base):
    __tablename__ = "schedule"
    id: Mapped[int] = mapped_column(primary_key=True)
    keywords: Mapped[str]
    ratings: Mapped[str]


class Market(Base):
    __tablename__ = "markets"
    country: Mapped[str] = mapped_column(primary_key=True)
    platform: Mapped[str] = mapped_column(primary_key=True)
    term: Mapped[str] = mapped_column(primary_key=True)
    apps: Mapped[list] = mapped_column(JSON)
    difficulty: Mapped[int | None]
    checked: Mapped[datetime]


class Hit(Base):
    __tablename__ = "hits"
    app_id: Mapped[int] = mapped_column(primary_key=True)
    country: Mapped[str] = mapped_column(primary_key=True)
    platform: Mapped[str] = mapped_column(primary_key=True)
    term: Mapped[str] = mapped_column(primary_key=True)
    rank: Mapped[int]
    seen: Mapped[datetime]


class Popularity(Base):
    __tablename__ = "popularity"
    country: Mapped[str] = mapped_column(primary_key=True)
    term: Mapped[str] = mapped_column(primary_key=True)
    value: Mapped[int]
    category: Mapped[str]
    source: Mapped[str]
    imported: Mapped[datetime]


class Rating(Base):
    __tablename__ = "ratings"
    app_id: Mapped[int] = mapped_column(
        ForeignKey("apps.id", ondelete="CASCADE"), primary_key=True
    )
    country: Mapped[str] = mapped_column(primary_key=True)
    day: Mapped[date] = mapped_column(primary_key=True)
    count: Mapped[int]
    average: Mapped[float | None]
    checked: Mapped[datetime]
