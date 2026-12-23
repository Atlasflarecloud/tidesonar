"""User-defined keyword tags."""

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..core.clock import utc_now
from .database import Base

if TYPE_CHECKING:
    from .keyword import Keyword
from .keyword import keyword_tags


class Tag(Base):
    __tablename__ = "tags"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    color: Mapped[str] = mapped_column(String(7), nullable=False, default="#7558e8")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    keywords: Mapped[list["Keyword"]] = relationship(
        "Keyword", secondary=keyword_tags, back_populates="tags"
    )
