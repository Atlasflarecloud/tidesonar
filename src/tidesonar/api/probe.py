"""API routes for probe functionality."""

from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel

from ..core.client import StoreClient
from ..core.hints import probe as run_probe, Hint

router = APIRouter(prefix="/api/probe", tags=["probe"])


class ProbeRequest(BaseModel):
    seed: str
    country: str = "us"
    depth: int = 0
    limit: int = 20


class HintResponse(BaseModel):
    term: str
    appearances: int
    best_rank: int
    sources: list[str]


class ProbeResponse(BaseModel):
    hints: list[HintResponse]
    errors: list[str]


@router.post("", response_model=ProbeResponse)
async def probe(request: ProbeRequest):
    """Execute search suggestion probe."""
    cache_dir = Path(".cache/tidesonar")

    async with StoreClient(cache_dir) as client:
        hints, errors = await run_probe(
            client, request.seed.strip(), request.country, request.depth
        )

    # Limit results
    limited_hints = hints[: request.limit]

    return ProbeResponse(
        hints=[
            HintResponse(
                term=h.term,
                appearances=h.appearances,
                best_rank=h.best_rank,
                sources=h.sources,
            )
            for h in limited_hints
        ],
        errors=errors,
    )
