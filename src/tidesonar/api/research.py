"""Cross-store research, competitor discovery, translation, and local MCP tools."""

import csv
import io
import json
import os
import secrets
from pathlib import Path
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..core.client import StoreClient
from ..core.clock import utc_now
from ..core.storefronts import (
    STORE_CODES,
    STORES,
    Country,
    Term,
    store_name,
)
from ..models import App, Keyword, Market, Popularity, Rating, Tag, get_db
from ..services import market
from .apps import Platform

router = APIRouter(prefix="/api", tags=["research"])
DB = Annotated[AsyncSession, Depends(get_db)]
CACHE = Path(".cache/tidesonar")


class TranslateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    target_lang: str = "EN"
    source_lang: str | None = None


class KeywordPatch(BaseModel):
    note: str | None = Field(default=None, max_length=2000)
    tag_ids: list[int] | None = None


class TagInput(BaseModel):
    model_config = {"str_strip_whitespace": True}
    name: str = Field(min_length=1, max_length=80)
    color: str = Field(default="#7558e8", pattern=r"^#[0-9a-fA-F]{6}$")


@router.get("/storefronts")
async def storefronts():
    """List Apple storefronts that accept country codes in public APIs."""
    return [
        {**STORES[code], "code": code, "name": store_name(code)} for code in STORE_CODES
    ]


@router.post("/translate")
async def translate(payload: TranslateRequest):
    """Translate metadata with the user's own DeepL API key."""
    key = os.getenv("DEEPL_API_KEY")
    if not key:
        raise HTTPException(
            503, "DeepL is not configured. Set DEEPL_API_KEY to enable translations."
        )
    endpoint = (
        "https://api-free.deepl.com/v2/translate"
        if key.endswith(":fx")
        else "https://api.deepl.com/v2/translate"
    )
    data: dict[str, str] = {
        "text": payload.text,
        "target_lang": payload.target_lang.upper(),
    }
    if payload.source_lang:
        data["source_lang"] = payload.source_lang.upper()
    async with httpx.AsyncClient(timeout=25) as client:
        result = await client.post(
            endpoint, data=data, headers={"Authorization": f"DeepL-Auth-Key {key}"}
        )
    if result.is_error:
        raise HTTPException(
            502,
            f"DeepL request failed ({result.status_code}). Check the key and language code.",
        )
    response = result.json()
    return {"translations": response.get("translations", []), "provider": "DeepL"}


@router.get("/tags")
async def list_tags(db: Annotated[AsyncSession, Depends(get_db)]):
    rows = await db.execute(select(Tag).order_by(Tag.name))
    return [
        {"id": tag.id, "name": tag.name, "color": tag.color} for tag in rows.scalars()
    ]


@router.post("/tags")
async def create_tag(payload: TagInput, db: Annotated[AsyncSession, Depends(get_db)]):
    tag = Tag(name=payload.name.strip(), color=payload.color)
    db.add(tag)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(409, "A tag with this name already exists.") from exc
    await db.refresh(tag)
    return {"id": tag.id, "name": tag.name, "color": tag.color}


@router.put("/tags/{tag_id}")
async def update_tag(
    tag_id: int, payload: TagInput, db: Annotated[AsyncSession, Depends(get_db)]
):
    tag = await db.get(Tag, tag_id)
    if not tag:
        raise HTTPException(404, "Tag not found")
    tag.name, tag.color = payload.name.strip(), payload.color
    try:
        await db.commit()
    except IntegrityError:
        raise HTTPException(409, "标签重名")
    return {"id": tag.id, "name": tag.name, "color": tag.color}


@router.delete("/tags/{tag_id}")
async def delete_tag(tag_id: int, db: Annotated[AsyncSession, Depends(get_db)]):
    tag = await db.get(Tag, tag_id)
    if not tag:
        raise HTTPException(404, "Tag not found")
    await db.delete(tag)
    await db.commit()
    return {"deleted": True}


@router.patch("/keywords/{keyword_id}")
async def update_keyword_metadata(
    keyword_id: int, payload: KeywordPatch, db: Annotated[AsyncSession, Depends(get_db)]
):
    keyword = await db.get(Keyword, keyword_id)
    if not keyword:
        raise HTTPException(404, "Keyword not found")
    if payload.note is not None:
        keyword.note = payload.note
    if payload.tag_ids is not None:
        result = (
            await db.execute(select(Tag).where(Tag.id.in_(payload.tag_ids)))
            if payload.tag_ids
            else None
        )
        tags = list(result.scalars()) if result else []
        if len(tags) != len(set(payload.tag_ids)):
            raise HTTPException(422, "One or more tags do not exist")
        await db.refresh(keyword, ["tags"])
        keyword.tags = tags
    await db.commit()
    await db.refresh(keyword, ["tags"])
    return {
        "id": keyword.id,
        "note": keyword.note,
        "tags": [{"id": t.id, "name": t.name, "color": t.color} for t in keyword.tags],
    }


class Temporary(BaseModel):
    platform: Platform = "ios"
    country: Country = "us"
    name: str = ""


@router.post("/temporary")
async def temporary(body: Temporary, db: DB):
    ids = list(await db.scalars(select(App.name).where(App.app_id < 0)))
    i = 1
    while f"临时应用 {i}" in ids:
        i += 1
    app = App(
        app_id=-secrets.randbelow(2**48) - 1,
        name=body.name.strip() or f"临时应用 {i}",
        country=body.country,
        platform=body.platform,
    )
    db.add(app)
    await db.commit()
    return {"id": app.id}


@router.get("/lookup/{apple_id}")
async def lookup(apple_id: int, country: Country = "us"):
    async with StoreClient(CACHE) as client:
        item = await market.lookup(client, apple_id, country)
    if not item:
        raise HTTPException(404, "该商店未找到应用")
    return {
        "name": item["trackName"],
        "app_id": apple_id,
        "developer": item.get("artistName"),
        "bundle_id": item.get("bundleId"),
        "icon": item.get("artworkUrl100"),
    }


class Batch(BaseModel):
    terms: list[Term] = Field(default_factory=list)
    countries: list[Country] = Field(default_factory=list)
    ids: list[int] = Field(default_factory=list)
    source: int | None = None
    action: str = "copy"
    tag: int | None = None
    confirm: bool = False


@router.post("/apps/{app_id}/batch")
async def batch(app_id: int, body: Batch, db: DB):
    if not await db.get(App, app_id):
        raise HTTPException(404, "应用不存在")
    source = body.source or app_id
    stmt = (
        select(Keyword)
        .where(Keyword.app_id == source)
        .options(selectinload(Keyword.tags))
    )
    if body.ids:
        stmt = stmt.where(Keyword.id.in_(body.ids))
    items = list(await db.scalars(stmt)) if body.ids or body.source else []
    if body.ids and len(items) != len(set(body.ids)):
        raise HTTPException(422, "关键词与应用不匹配")
    if body.action != "copy":
        if source != app_id or not body.ids:
            raise HTTPException(422, "请先选择关键词")
        if body.action == "delete" and not body.confirm:
            raise HTTPException(409, "删除需确认")
        tag = await db.get(Tag, body.tag) if body.tag else None
        for k in items:
            if body.action == "delete":
                await db.delete(k)
            elif body.action in ("pause", "resume"):
                k.is_active = body.action == "resume"
            elif body.action in ("tag", "untag") and tag:
                if body.action == "tag" and tag not in k.tags:
                    k.tags.append(tag)
                if body.action == "untag" and tag in k.tags:
                    k.tags.remove(tag)
            else:
                raise HTTPException(422, "请选择操作和标签")
        await db.commit()
        return {"updated": len(items)}
    rows = [
        {
            "term": k.term,
            "country": c,
            "note": k.note,
            "tags": k.tags,
            "is_active": k.is_active,
        }
        for k in items
        for c in body.countries or [k.country]
    ]
    rows.extend({"term": t, "country": c} for t in body.terms for c in body.countries)
    return await insert_rows(db, app_id, rows)


async def insert_rows(db, app_id, rows, preview=False):
    existing = {
        (c, t.casefold())
        for c, t in (
            await db.execute(
                select(Keyword.country, Keyword.term).where(Keyword.app_id == app_id)
            )
        ).all()
    }
    added = []
    for row in rows:
        key = row["country"], row["term"].casefold()
        if key in existing:
            continue
        existing.add(key)
        added.append({"term": row["term"], "country": row["country"]})
        if not preview:
            db.add(Keyword(app_id=app_id, **row))
    if not preview:
        await db.commit()
    return {
        "added": len(added),
        "skipped": len(rows) - len(added),
        "preview": added if preview else [],
    }


@router.get("/keyword-insights")
async def insights(
    term: Term,
    db: DB,
    country: Country = "us",
    platform: Platform = "ios",
    lang: str = "",
    refresh: bool = False,
):
    item = await db.get(Market, (country, platform, term.casefold()))
    if item and not refresh and not lang:
        return {
            "checked": item.checked,
            "difficulty": item.difficulty,
            "apps": item.apps,
        }
    async with StoreClient(CACHE, ttl=0) as client:
        data = await market.observe(db, client, term, country, platform, lang)
    await db.commit()
    return data


@router.get("/discover")
async def discover(
    db: DB,
    app_id: int = 0,
    country: Country = "us",
    platform: Platform = "ios",
    term: str = "",
    category: str = "",
    extract: bool = False,
    hot: bool = False,
    ai: bool = False,
):
    return await market.suggest(
        db, app_id, country, platform, term, category, extract, hot, ai
    )


@router.get("/apps/{app_id}/reviews")
async def reviews(app_id: int, country: Country, db: DB):
    """Read one page of recent reviews, including all star levels."""
    from ..core.reviews import fetch_reviews

    app = await db.get(App, app_id)
    if not app or app.app_id <= 0:
        raise HTTPException(422, "需要已发布的应用")
    async with StoreClient(CACHE, ttl=900) as client:
        return await fetch_reviews(client, app.app_id, country, all_stars=True)


@router.get("/apps/{app_id}/ratings")
async def ratings(app_id: int, db: DB):
    return {
        "history": await market.ratings_history(db, app_id),
        "job": market.jobs.get(app_id),
    }


@router.post("/apps/{app_id}/ratings")
async def refresh_ratings(
    app_id: int, countries: list[Country], db: DB, stop: bool = False
):
    app = await db.get(App, app_id)
    if not app or app.app_id < 0:
        raise HTTPException(422, "需要已发布的应用")
    if stop:
        job = market.jobs.get(app_id, {})
        job["stop"] = True
        return job
    return market.start_scan(app_id, list(dict.fromkeys(countries)) or STORE_CODES)


@router.delete("/apps/{app_id}/ratings")
async def reset_ratings(app_id: int, db: DB, confirm: bool = False):
    from sqlalchemy import delete

    if not confirm or market.jobs.get(app_id, {}).get("running"):
        raise HTTPException(409, "请先停止更新并确认清除")
    await db.execute(delete(Rating).where(Rating.app_id == app_id))
    await db.commit()
    market.jobs.pop(app_id, None)
    return {"deleted": True}


def cell(s):
    return (
        "'" + s
        if isinstance(s, str) and s.startswith(("=", "+", "-", "@", "\t", "\r", "'"))
        else s
    )


@router.get("/apps/{app_id}/keywords.csv")
async def export_keywords(app_id: int, db: DB, country: str = ""):
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(
        [
            "keyword",
            "store",
            "active",
            "note",
            "tags",
            "position",
            "popularity",
            "difficulty",
            "apps",
            "updated",
        ]
    )
    for k in await market.inventory(db, app_id):
        if country and k["country"] != country:
            continue
        writer.writerow(
            [
                cell(k["term"]),
                k["country"],
                k["is_active"],
                cell(k["note"]),
                json.dumps([t["name"] for t in k["tags"]], ensure_ascii=False),
                k["current_rank"],
                k["popularity"],
                k["difficulty"],
                k["total"],
                k["updated"],
            ]
        )
    return Response(
        "\ufeff" + stream.getvalue(),
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="keywords-{app_id}.csv"'
        },
    )


async def csv_rows(request):
    try:
        rows = list(
            csv.DictReader(
                io.StringIO((await request.body()).decode("utf-8-sig")), strict=True
            )
        )
        if not rows:
            raise ValueError()
        return [
            {k.lower().strip(): (v or "").removeprefix("'") for k, v in r.items() if k}
            for r in rows
        ]
    except (UnicodeDecodeError, csv.Error, ValueError):
        raise HTTPException(422, "需要带表头的 UTF-8 CSV 文件")


@router.post("/apps/{app_id}/keywords/import")
async def import_keywords(
    app_id: int, request: Request, db: DB, preview: bool = False, country: str = ""
):
    app = await db.get(App, app_id)
    if not app:
        raise HTTPException(404, "应用不存在")
    tags = {t.name: t for t in await db.scalars(select(Tag))}
    rows = []
    for i, r in enumerate(await csv_rows(request), 2):
        term = r.get("keyword", "").strip()
        store = (
            (country or r.get("store") or r.get("country") or app.country)
            .strip()
            .lower()
        )
        raw = r.get("tags", "")
        try:
            names = json.loads(raw) if raw.startswith("[") else raw.split(",")
        except ValueError:
            raise HTTPException(422, f"第 {i} 行标签格式错误")
        if (
            not 0 < len(term) <= 255
            or store not in STORES
            or len(r.get("note", "")) > 2000
            or not isinstance(names, list)
            or not all(isinstance(n, str) and len(n) <= 80 for n in names)
        ):
            raise HTTPException(422, f"第 {i} 行关键词、商店或备注无效")
        selected = [
            tags.setdefault(n, Tag(name=n))
            for n in dict.fromkeys(x.strip() for x in names)
            if n
        ]
        rows.append(
            {
                "term": term,
                "country": store,
                "tags": selected,
                "note": r.get("note", ""),
                "is_active": r.get("active", "").lower() not in ("0", "no", "false"),
            }
        )
    return await insert_rows(db, app_id, rows, preview)


@router.post("/popularity/import")
async def import_popularity(request: Request, db: DB):
    data = {}
    for i, r in enumerate(await csv_rows(request), 2):
        try:
            term = r["keyword"].strip().casefold()
            code = r["store"].strip().lower()
            score = int(r["popularity"])
            if not term or code not in STORES or not 0 <= score <= 100:
                raise ValueError()
        except (KeyError, ValueError):
            raise HTTPException(422, f"第 {i} 行缺少 keyword,store,popularity 或值无效")
        data[code, term] = Popularity(
            country=code,
            term=term,
            value=score,
            category=r.get("category", ""),
            source=r.get("source") or "CSV 导入",
            imported=utc_now(),
        )
    for r in data.values():
        await db.merge(r)
    await db.commit()
    return {"added": len(data)}


@router.get("/backup")
async def backup(db: DB):
    from fastapi.encoders import jsonable_encoder

    from ..models import Base

    tables = {}
    for t in Base.metadata.sorted_tables:
        tables[t.name] = [dict(row) for row in (await db.execute(select(t))).mappings()]
    return Response(
        json.dumps(
            jsonable_encoder({"format": "TideSonar-1", "tables": tables}),
            ensure_ascii=False,
        ),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="TideSonar.json"'},
    )


@router.post("/restore")
async def restore(request: Request, db: DB):
    from pydantic import TypeAdapter

    from ..models import Base

    if request.headers.get("X-TideSonar") != "local":
        raise HTTPException(403)
    tables = Base.metadata.sorted_tables
    for t in tables:
        if (await db.execute(select(t).limit(1))).first():
            raise HTTPException(409, "仅支持恢复到空数据库，原数据未被覆盖")
    try:
        data = await request.json()
        if not isinstance(data, dict):
            raise TypeError()
        if data["format"] != "TideSonar-1" or set(data["tables"]) != {
            t.name for t in tables
        }:
            raise ValueError()
        for t in tables:
            fields = {
                c.name: TypeAdapter(
                    list[dict] if c.name == "apps" else c.type.python_type
                )
                for c in t.columns
            }
            rows = data["tables"][t.name]
            for row in rows:
                if set(row) != set(fields):
                    raise ValueError()
                for k, v in row.items():
                    if v is not None:
                        row[k] = fields[k].validate_python(v)
                if "country" in row and row["country"] not in STORES:
                    raise ValueError()
                if t.name == "schedule":
                    from ..web import Times

                    Times.model_validate(row)
                if t.name == "markets" and not all(
                    isinstance(a.get("app_id"), int) and isinstance(a.get("name"), str)
                    for a in row["apps"]
                ):
                    raise ValueError()
                if "color" in row:
                    TagInput.model_validate(row)
            if rows:
                await db.execute(t.insert(), rows)
        await db.commit()
    except (TypeError, KeyError, ValueError, IntegrityError, OverflowError) as exc:
        await db.rollback()
        raise HTTPException(422, "备份无效或数据冲突，已撤销恢复") from exc
    from ..web import configure

    await configure()
    return {"restored": True}
