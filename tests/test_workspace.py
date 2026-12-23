"""Offline integration tests. Never touch the user's database or Apple."""

import asyncio
from datetime import timedelta
from types import SimpleNamespace

import httpx
import pytest
import pytest_asyncio
from sqlalchemy import event
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from tidesonar import bridge, web
from tidesonar.core.search import App as Result
from tidesonar.models import database
from tidesonar.services import market, ranking_tracker


@pytest_asyncio.fixture
async def client(tmp_path, monkeypatch):
    path = tmp_path / "isolated.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{path}")
    event.listen(engine.sync_engine, "connect", database.enable_constraints)
    maker = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "DB_PATH", path)
    for module in (database, web, market, bridge):
        monkeypatch.setattr(module, "async_session_maker", maker)
    monkeypatch.setattr(market, "jobs", {})
    monkeypatch.setattr(bridge, "enabled", False)
    monkeypatch.setattr(web, "times", web.Times())
    await database.init_db()
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=web.app),
        base_url="http://127.0.0.1/api/",
        headers={"X-TideSonar": "local"},
    ) as c:
        yield c
    await engine.dispose()


async def create(c):
    app = (
        await c.post("apps", json={"name": "Example", "app_id": 501, "country": "US"})
    ).json()
    assert app["country"] == "us"
    return app["id"]


@pytest.mark.asyncio
async def test_migration_and_csv(client):
    c = client
    assert (await c.post("temporary", json={"platform": "macos"})).json()["id"] == 1
    body = {"terms": ["café", "CAFÉ", "cafe"], "countries": ["de", "fr"]}
    assert (await c.post("apps/1/batch", json=body)).json()["added"] == 4
    assert (await c.post("apps/1/batch", json=body)).json()["skipped"] == 6
    assert (await c.post("tags", json={"name": "test,tag"})).status_code == 200
    assert (
        await c.patch("keywords/1", json={"note": "=a,b\n测试", "tag_ids": [1]})
    ).status_code == 200
    assert (
        await c.put("tags/1", json={"name": "test,edit", "color": "#442200"})
    ).status_code == 200
    data = (await c.get("apps/1/keywords.csv?country=de")).content
    assert b"'=a,b" in data
    assert await create(c) == 2
    path = "apps/2/keywords/import"
    assert (await c.post(path + "?preview=true", content=data)).json()["added"] == 2
    assert not (await c.get("apps/2/keywords")).json()
    assert (await c.post(path, content=data)).json()["added"] == 2
    assert (await c.post("apps/2/batch", json={"source": 1})).json()["added"] == 2
    rows = (await c.get("apps/2/keywords")).json()
    assert (
        len(rows) == 4
        and rows[0]["tags"][0]["name"] == "test,edit"
        and rows[0]["note"] == "=a,b\n测试"
    )
    assert (await c.delete("tags/1")).is_success
    assert not (await c.get("apps/2/keywords")).json()[0]["tags"]
    assert (
        await c.post(
            "apps/2/batch", json={"ids": [1], "action": "delete", "confirm": True}
        )
    ).status_code == 422
    assert (await c.post("apps/1/ratings", json=["de"])).status_code == 422
    assert (await c.post("apps/2/keywords", json={"term": "  "})).status_code == 422


@pytest.mark.asyncio
async def test_index_ranking_and_popularity(client, monkeypatch):
    c = client
    await create(c)
    await c.post("apps/1/keywords", json={"term": "MÉTÉO"})

    async def search(*args):
        return [Result(501, "Météo Canada", "Dev", 4.5, 4500, "", "")]

    async def lookup(*args):
        return None

    monkeypatch.setattr(market, "search_apps", search)
    monkeypatch.setattr(market, "lookup", lookup)
    r = await c.post("rankings/keywords/1/track")
    assert r.json()["rank"] == 1
    assert (await c.get("discover?app_id=501")).json()[0]["rank"] == 1
    assert (await c.get("discover?extract=true&term=météo")).json()
    assert (
        await c.post(
            "popularity/import",
            content="keyword,store,popularity,category\nmétéo,us,56,weather",
        )
    ).is_success
    assert (await c.get("discover?hot=true&category=weather")).json()[0][
        "popularity"
    ] == 56
    row = (await c.get("apps/1/keywords")).json()[0]
    assert row["leaders"][0]["app_id"] == 501
    assert row["total"] == 1 and row["difficulty"] > 0 and row["popularity"] == 56

    async def failure(*args):
        raise httpx.ReadTimeout("retry")

    monkeypatch.setattr(market, "search_apps", failure)
    assert (await c.post("rankings/keywords/1/track")).status_code == 502
    assert len((await c.get("rankings/keywords/1")).json()) == 1

    async def empty(*args):
        return []

    monkeypatch.setattr(market, "search_apps", empty)
    assert (await c.post("rankings/keywords/1/track")).json()["rank"] is None
    item = (await c.get("discover?app_id=501")).json()[0]
    assert item["rank"] is None and item["last_rank"] == 1
    await c.put("apps/1", json={"paused": True, "folder": "Ideas"})
    assert (await ranking_tracker.update_all_active_rankings(market.CACHE))[
        "total"
    ] == 0
    assert (await c.get("apps/1")).json()["folder"] == "Ideas"


@pytest.mark.asyncio
async def test_ratings_and_deletion(client, monkeypatch):
    c = client
    await create(c)

    async def lookup(cl, ident, country):
        if country == "ca":
            return None
        if country == "de":
            raise httpx.ReadTimeout("failure")
        return {"userRatingCount": 9, "averageUserRating": 4.5}

    monkeypatch.setattr(market, "lookup", lookup)
    for i in range(2):
        assert (
            await c.post("apps/1/ratings", json=["us", "ca", "de", "us"])
        ).is_success
        await asyncio.gather(*market.tasks)
    data = (await c.get("apps/1/ratings")).json()
    assert len(data["history"]) == 1
    assert (
        data["job"]["saved"] == 1
        and "de" in data["job"]["errors"]
        and data["job"]["unavailable"] == ["ca"]
    )
    assert (await c.delete("apps/1/ratings")).status_code == 409
    assert (await c.delete("apps/1")).is_success
    assert not (await c.get("apps/1/ratings")).json()["history"]


@pytest.mark.asyncio
async def test_backup_restore(client, monkeypatch):
    c = client
    await create(c)
    await c.post("apps/1/batch", json={"countries": ["us"], "terms": ["Hi"]})

    async def search(*args):
        return [Result(501, "Hi", "Dev", 4.5, 40, "", "")]

    monkeypatch.setattr(market, "search_apps", search)
    await c.post("rankings/keywords/1/track")
    data = (await c.get("backup")).json()
    assert (await c.post("restore", json=data)).status_code == 409
    async with database.engine.begin() as conn:
        await conn.run_sync(database.Base.metadata.drop_all)
    await database.init_db()
    assert (await c.post("restore", json=data)).is_success
    assert (await c.get("apps/1/keywords")).json()[0]["current_rank"] == 1
    assert (await c.get("backup")).json() == data


@pytest.mark.asyncio
async def test_tools(client, monkeypatch):
    c = client
    monkeypatch.delenv("DEEPL_API_KEY", raising=False)
    assert (await c.post("translate", json={"text": "a"})).status_code == 503
    assert (await c.post("/../mcp")).status_code == 404
    assert len((await c.get("settings")).json()["tools"]) == 14
    assert (
        await c.put("settings/schedule", json={"keywords": "25:23"})
    ).status_code == 422
    assert (await c.put("settings/schedule", json={"keywords": "03:00"})).is_success
    assert (await c.get("/../tools")).is_success
    assert len((await c.get("storefronts")).json()) == 175
    await create(c)
    await bridge.add_keywords(["test", "test"], "us", appId=501)
    assert (await bridge.remove_keywords(appId=501, keyword="test", store="us"))[
        "requires_confirmation"
    ]
    assert len(await bridge.get_app_keywords(501)) == 1
    await bridge.remove_keywords(appId=501, keyword="test", store="us", confirm=True)
    assert await bridge.get_app_keywords(501) == []


def test_trend():
    def values(ranks):
        return [
            SimpleNamespace(
                rank=r, checked_at=market.utc_now() - timedelta(days=len(ranks) - i - 1)
            )
            for i, r in enumerate(ranks)
        ]

    assert market.trend(values([3, 2, None]))["trend"] == "lost"
    assert market.trend(values([None, 2, 5]))["trend"] == "new"
    assert market.trend(values([None, None]))["trend"] == "out"
    assert market.trend(values([12, 5, 2]), 2)["change"] == 3
    assert market.trend([])["trend"] == "unknown"


@pytest.mark.asyncio
async def test_provider_boundaries(client, monkeypatch):
    """Exercise optional adapters without sending content outside this process."""
    from unittest.mock import AsyncMock, patch

    from tidesonar.api import research

    monkeypatch.setenv("TIDESONAR_OLLAMA_MODEL", "test")
    monkeypatch.setenv("DEEPL_API_KEY", "test:fx")
    with patch.object(httpx.AsyncClient, "post", new_callable=AsyncMock) as post:
        post.return_value = httpx.Response(
            200, json={"translations": [{"text": "calendar"}]}
        )
        result = await research.translate(research.TranslateRequest(text="日历"))
        assert result["translations"][0]["text"] == "calendar"
        assert post.call_args.args[0] == "https://api-free.deepl.com/v2/translate"
        post.return_value = httpx.Response(
            200,
            json={"message": {"content": '{"terms":[" Calendar ","",42]}'}},
            request=httpx.Request("POST", "http://127.0.0.1"),
        )
        assert await market.ai_candidates({"trackName": "A"}, "us") == ["calendar"]
        assert post.call_args.args[0] == "http://127.0.0.1:11434/api/chat"


@pytest.mark.asyncio
async def test_upgrade_preserves_existing_rows(client):
    async with database.engine.begin() as conn:
        await conn.exec_driver_sql("ALTER TABLE keywords DROP COLUMN note")
        for name in ("folder", "paused", "platform"):
            await conn.exec_driver_sql("ALTER TABLE apps DROP COLUMN " + name)
        await conn.exec_driver_sql(
            "INSERT INTO apps (app_id,name,country,created_at,updated_at) VALUES(101,'Existing','us',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)"
        )
        await conn.exec_driver_sql(
            "INSERT INTO keywords (app_id,term,country,is_active,created_at) VALUES(1,'existing','us',1,CURRENT_TIMESTAMP)"
        )
    await database.init_db()
    await database.init_db()
    assert (await client.get("apps/1")).json()["platform"] == "ios"
    row = (await client.get("apps/1/keywords")).json()[0]
    assert row["term"] == "existing" and row["note"] == ""


@pytest.mark.asyncio
async def test_workspace_assets_and_reviews(client, monkeypatch):
    import re

    from tidesonar.core.client import StoreClient

    for url in ("/", "/apps", "/apps/1", "/tools", "/probe", "/verify"):
        page = await client.get("/.." + url)
        assert page.is_success and 'id="root"' in page.text
        assert "cdn." not in page.text
    assets = re.findall(r'"/static/ui/([^"]+)"', page.text)
    assert len(assets) >= 2
    for asset in assets:
        assert (await client.get("/../static/ui/" + asset)).is_success

    async def fake_get(self, url):
        assert "/us/rss/customerreviews/page=1/id=501/" in url
        return b'{"feed":{"entry":[{"im:rating":{"label":"5"}}]}}'

    monkeypatch.setattr(StoreClient, "get", fake_get)
    await create(client)
    result = await client.get("apps/1/reviews?country=us")
    assert result.json()[0]["rating"] == 5
