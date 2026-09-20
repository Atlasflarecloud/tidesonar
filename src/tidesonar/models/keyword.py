"""Keyword model for tracking search rankings."""

from datetime import datetime

from sqlalchemy import Integer, String, Boolean, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Keyword(Base):
    """Keyword to track for an app."""

    __tablename__ = "keywords"
    __table_args__ = (
        UniqueConstraint("app_id", "term", "country", name="uq_keyword_app_term_country"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    app_id: Mapped[int] = mapped_column(Integer, ForeignKey("apps.id", ondelete="CASCADE"), nullable=False)
    term: Mapped[str] = mapped_column(String(255), nullable=False)
    country: Mapped[str] = mapped_column(String(2), nullable=False, default="us")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    # Relationships
    app: Mapped["App"] = relationship("App", back_populates="keywords")
    rankings: Mapped[list["Ranking"]] = relationship("Ranking", back_populates="keyword", cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return f"<Keyword(id={self.id}, term='{self.term}', app_id={self.app_id})>"
