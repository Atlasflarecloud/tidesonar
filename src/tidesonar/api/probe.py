"""API routes for probe functionality."""

from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..core.client import StoreClient
from ..core.hints import probe as run_probe
from ..core.storefronts import Country, Term

router = APIRouter(prefix="/api/probe", tags=["probe"])


class ProbeRequest(BaseModel):
    seed: Term
    country: Country = "us"
    depth: int = Field(0, ge=0, le=2)
    limit: int = Field(20, ge=1, le=5000)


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
    from fastapi import HTTPException

    from ..core.storefronts import STOREFRONTS

    if request.country not in STOREFRONTS:
        raise HTTPException(422, "该区暂不支持搜索联想")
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
