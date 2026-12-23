"""Keyword model for tracking search rankings."""

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Table,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..core.clock import utc_now
from .database import Base

if TYPE_CHECKING:
    from .app import App
    from .ranking import Ranking
    from .tag import Tag

keyword_tags = Table(
    "keyword_tags",
    Base.metadata,
    Column(
        "keyword_id", ForeignKey("keywords.id", ondelete="CASCADE"), primary_key=True
    ),
    Column("tag_id", ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class Keyword(Base):
    """Keyword to track for an app."""

    __tablename__ = "keywords"
    __table_args__ = (
        UniqueConstraint(
            "app_id", "term", "country", name="uq_keyword_app_term_country"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    app_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("apps.id", ondelete="CASCADE"), nullable=False
    )
    term: Mapped[str] = mapped_column(String(255), nullable=False)
    country: Mapped[str] = mapped_column(String(2), nullable=False, default="us")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    note: Mapped[str] = mapped_column(String(2000), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)

    # Relationships
    app: Mapped["App"] = relationship("App", back_populates="keywords")
    rankings: Mapped[list["Ranking"]] = relationship(
        "Ranking", back_populates="keyword", cascade="all, delete-orphan"
    )
    tags: Mapped[list["Tag"]] = relationship(
        "Tag", secondary=keyword_tags, back_populates="keywords"
    )

    def __repr__(self) -> str:
        return f"<Keyword(id={self.id}, term='{self.term}', app_id={self.app_id})>"
