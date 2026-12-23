"""API routes."""

from .apps import router as apps_router
from .keywords import router as keywords_router
from .probe import router as probe_router
from .rankings import router as rankings_router
from .research import router as research_router
from .verify import router as verify_router

__all__ = [
    "apps_router",
    "keywords_router",
    "probe_router",
    "rankings_router",
    "research_router",
    "verify_router",
]
