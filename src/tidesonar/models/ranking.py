"""Ranking model for historical tracking data."""

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Index, Integer
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..core.clock import utc_now
from .database import Base

if TYPE_CHECKING:
    from .keyword import Keyword


class Ranking(Base):
    """Historical ranking data for a keyword."""

    __tablename__ = "rankings"
    __table_args__ = (Index("idx_rankings_keyword_time", "keyword_id", "checked_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    keyword_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("keywords.id", ondelete="CASCADE"), nullable=False
    )
    rank: Mapped[int | None] = mapped_column(
        Integer, nullable=True
    )  # None means not found in top 200
    checked_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now, index=True)

    # Relationships
    keyword: Mapped["Keyword"] = relationship("Keyword", back_populates="rankings")

    def __repr__(self) -> str:
        return f"<Ranking(id={self.id}, keyword_id={self.keyword_id}, rank={self.rank}, checked_at={self.checked_at})>"
