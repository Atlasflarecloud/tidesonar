"""App model for tracking iOS applications."""

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..core.clock import utc_now
from .database import Base

if TYPE_CHECKING:
    from .keyword import Keyword


class App(Base):
    """iOS application to track."""

    __tablename__ = "apps"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    app_id: Mapped[int] = mapped_column(
        Integer, unique=True, nullable=False, index=True
    )
    folder: Mapped[str] = mapped_column(String(100), default="", server_default="")
    paused: Mapped[bool] = mapped_column(default=False, server_default="0")
    platform: Mapped[str] = mapped_column(
        String(12), default="ios", server_default="ios"
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    bundle_id: Mapped[str | None] = mapped_column(String(255))
    developer: Mapped[str | None] = mapped_column(String(255))
    country: Mapped[str] = mapped_column(String(2), nullable=False, default="us")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utc_now, onupdate=utc_now
    )

    # Relationships
    keywords: Mapped[list["Keyword"]] = relationship(
        "Keyword", back_populates="app", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<App(id={self.id}, app_id={self.app_id}, name='{self.name}')>"
