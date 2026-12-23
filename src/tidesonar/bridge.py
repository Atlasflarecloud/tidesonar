"""Opt-in loopback MCP using the official Streamable HTTP SDK."""

import os
import time
from collections import deque
from typing import Literal

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations
from sqlalchemy import select

from .api import apps
from .api import research as api
from .core.client import StoreClient
from .core.search import search_apps
from .core.storefronts import Country, Term
from .models import App, Keyword, Ranking, Tag
from .models.database import async_session_maker
from .services import market

mcp = FastMCP("TideSonar", stateless_http=True, json_response=True)
calls = deque()
enabled = os.getenv("TIDESONAR_MCP") == "1"


def allow():
    now = time.monotonic()
    while calls and now - calls[0] > 60:
        calls.popleft()
    if len(calls) >= 60:
        return False
    calls.append(now)
    return True


async def resolve(db, appId=None, appName=None):
    if not appName and not appId:
        raise ValueError("Specify numeric Apple appId or appName")
    found = list(
        await db.scalars(
            select(App).where(
                App.app_id == int(appId) if appId else App.name == appName
            )
        )
    )
    if len(found) != 1:
        raise ValueError("No unique app match. Use list_apps then supply appId.")
    return found[0]


async def find(db, keyword, store, appId=None):
    query = select(Keyword).join(App).where(Keyword.country == store)
    if appId:
        query = query.where(App.app_id == int(appId))
    found = [
        k for k in await db.scalars(query) if k.term.casefold() == keyword.casefold()
    ]
    if len(found) != 1:
        raise ValueError(
            "No unique tracked keyword. Specify appId, exact term and store."
        )
    return found[0]


@mcp.tool()
async def list_apps():
    """List all apps. appId is the Apple ID, negative for temporary apps."""
    async with async_session_maker() as db:
        return [
            {
                "appId": a.app_id,
                "name": a.name,
                "store": a.country,
                "platform": a.platform,
            }
            for a in await db.scalars(select(App))
        ]


@mcp.tool()
async def get_app_keywords(
    appId: int | None = None, appName: str | None = None, store: Country | None = None
):
    """Get tracked keywords, metrics, tags and notes."""
    async with async_session_maker() as db:
        app = await resolve(db, appId, appName)
        return [
            r
            for r in await market.inventory(db, app.id)
            if not store or r["country"] == store
        ]


@mcp.tool()
async def get_keyword_performance(
    keyword: Term,
    store: Country,
    appId: int | None = None,
    includeHistory: bool = False,
    includeStatistics: bool = False,
    daysBack: int = 30,
    period: Literal["week", "month", "year", "all"] | None = None,
):
    """Return rank, previous position, optional history and distribution."""
    async with async_session_maker() as db:
        k = await find(db, keyword, store, appId)
        days = {"week": 7, "month": 30, "year": 365, "all": 0}.get(period, daysBack)
        rows = list(
            await db.scalars(
                select(Ranking)
                .where(Ranking.keyword_id == k.id)
                .order_by(Ranking.checked_at, Ranking.id)
            )
        )
        result = market.trend(rows, days)
        a, b = result["previous"], result["current_rank"]
        result["change_since_last"] = a - b if a and b else None
        if not includeStatistics:
            result.pop("stats")
        if includeHistory:
            result["history"] = [
                {"day": r.checked_at, "rank": r.rank}
                for r in rows
                if not days
                or (market.utc_now().date() - r.checked_at.date()).days < days
            ]
        return result


@mcp.tool()
async def get_app_ratings(
    appId: int, store: Country | None = None, includeHistory: bool = False
):
    """Get daily ratings by store."""
    async with async_session_maker() as db:
        app = await resolve(db, appId)
        rows = [
            r
            for r in await market.ratings_history(db, app.id)
            if not store or r["country"] == store
        ]
        return (
            rows if includeHistory else list({r["country"]: r for r in rows}.values())
        )


@mcp.tool()
async def extract_competitors_keywords(
    keyword: Term, store: Country, appId: int | None = None
):
    """Extract one to three word phrases from ranked competitors for a tracked term."""
    async with async_session_maker() as db:
        k = await find(db, keyword, store, appId)
        app = await db.get(App, k.app_id)
        return await market.suggest(
            db, app.app_id, store, app.platform, term=k.term, extract=True
        )


@mcp.tool()
async def add_app(appId: int, store: Country = "us", platform: apps.Platform = "ios"):
    """Lookup and add a published app by Apple ID."""
    item = await api.lookup(appId, store)
    async with async_session_maker() as db:
        return (
            await apps.create_app(
                apps.AppCreate(**item, country=store, platform=platform), db
            )
        ).model_dump()


@mcp.tool()
async def add_keywords(
    keywords: list[Term],
    store: Country,
    appId: int | None = None,
    appName: str | None = None,
):
    """Track a batch and skip duplicates."""
    async with async_session_maker() as db:
        app = await resolve(db, appId, appName)
        return await api.batch(app.id, api.Batch(terms=keywords, countries=[store]), db)


@mcp.tool(annotations=ToolAnnotations(destructiveHint=True, readOnlyHint=False))
async def remove_keywords(
    appId: int | None = None,
    appName: str | None = None,
    keywords: list[Term] | None = None,
    keyword: Term | None = None,
    store: Country | None = None,
    confirm: bool = False,
):
    """Permanently delete keywords and their histories. Require user confirmation."""
    async with async_session_maker() as db:
        app = await resolve(db, appId, appName)
        wanted = {t.casefold() for t in (keywords or ([keyword] if keyword else []))}
        rows = [
            k
            for k in await db.scalars(select(Keyword).where(Keyword.app_id == app.id))
            if k.term.casefold() in wanted and (not store or k.country == store)
        ]
        if (
            not wanted
            or len(rows) != len(wanted)
            or {r.term.casefold() for r in rows} != wanted
        ):
            raise ValueError("Check terms and specify a unique store")
        if not confirm:
            return {"requires_confirmation": True, "terms": [k.term for k in rows]}
        return await api.batch(
            app.id,
            api.Batch(action="delete", ids=[k.id for k in rows], confirm=True),
            db,
        )


@mcp.tool()
async def set_keyword_note(
    keyword: Term, store: Country, note: str = "", appId: int | None = None
):
    """Update or clear a note."""
    async with async_session_maker() as db:
        k = await find(db, keyword, store, appId)
        return await api.update_keyword_metadata(k.id, api.KeywordPatch(note=note), db)


@mcp.tool()
async def set_keyword_tag(
    keyword: Term,
    store: Country,
    tag: str,
    action: Literal["add", "remove"],
    appId: int | None = None,
):
    """Assign or remove a named tag."""
    async with async_session_maker() as db:
        k = await find(db, keyword, store, appId)
        tid = await db.scalar(select(Tag.id).where(Tag.name == tag))
        return await api.batch(
            k.app_id,
            api.Batch(
                ids=[k.id], tag=tid, action="tag" if action == "add" else "untag"
            ),
            db,
        )


@mcp.tool()
async def manage_tag(
    action: Literal["list", "create", "update"] = "list",
    name: str = "",
    color: str = "purple",
    tagId: int | None = None,
):
    """List, create or edit tags by ID. Use color names or hex."""
    async with async_session_maker() as db:
        if action == "list":
            return await api.list_tags(db)
        colors = {
            "red": "#e44848",
            "orange": "#ec822a",
            "yellow": "#e6bd36",
            "green": "#20a374",
            "blue": "#4285de",
            "purple": "#7558e8",
            "gray": "#747885",
        }
        tag = api.TagInput(name=name, color=colors.get(color, color))
        if action == "create":
            return await api.create_tag(tag, db)
        return await api.update_tag(tagId, tag, db)


@mcp.tool()
async def search_app_store(
    term: Term, store: Country = "us", limit: int = 50, platform: apps.Platform = "ios"
):
    """Search Apple public software listings."""
    async with StoreClient(market.CACHE, ttl=0) as client:
        return [
            market.asdict(a)
            for a in await search_apps(
                client, term, store, min(100, max(1, limit)), platform
            )
        ]


@mcp.tool()
async def get_most_searched_keywords(
    store: Country, category: str = "", page: int = 1, limit: int = 50
):
    """Most popular terms from imported scores for the given category."""
    async with async_session_maker() as db:
        data = await market.suggest(db, 0, store, "ios", category=category, hot=True)
        limit = max(1, min(limit, 100))
        start = max(0, page - 1) * limit
        return {
            "source": "Imported CSV",
            "total": len(data),
            "rows": data[start : start + limit],
        }


@mcp.tool()
async def get_keyword_suggestions(
    appId: int, store: Country = "us", platform: apps.Platform = "ios", ai: bool = False
):
    """Return observed rankings and separate metadata or autocomplete candidates."""
    async with async_session_maker() as db:
        return await market.suggest(db, appId, store, platform, ai=ai)


http = mcp.streamable_http_app()
