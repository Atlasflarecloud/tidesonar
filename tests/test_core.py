import asyncio
import json

import pytest

from tidesonar.core.hints import parse_hints, probe
from tidesonar.core.reviews import parse_reviews
from tidesonar.core.search import parse_apps
from tidesonar.output.reporter import _terminal, report_verify


def test_hints_parse_empty_and_strings():
    import plistlib
    data = plistlib.dumps({"title": "Suggestions", "hints": [
        {"term": "habit tracker", "url": "https://example.com"}, {"term": " "}]})
    assert parse_hints(data) == ["habit tracker"]
    assert parse_hints(plistlib.dumps({"hints": []})) == []
    with pytest.raises(Exception):
        parse_hints(b"broken")


def test_search_skips_incomplete_rows():
    apps = parse_apps(json.dumps({"results": [{"trackId": 12, "trackName": "Timer"},
                                                 {"trackName": "Missing ID"}]}).encode())
    assert len(apps) == 1
    assert apps[0].rating is None
    assert apps[0].updated == ""
    with pytest.raises(ValueError):
        parse_apps(b"{}")


def test_competitor_flags_and_metadata():
    from datetime import date, timedelta
    old = (date.today() - timedelta(days=366)).isoformat() + "T12:00:00Z"
    data = json.dumps({"results": [{"trackId": 12, "trackName": "Timer",
                                    "currentVersionReleaseDate": old,
                                    "averageUserRating": 3.9, "userRatingCount": 101,
                                    "formattedPrice": "$1.99", "primaryGenreName": "Utilities"}]})
    app = parse_apps(data.encode())[0]
    assert app.updated == old[:10]
    assert app.price == "$1.99" and app.genre == "Utilities"
    assert app.flags == ["断更/可捡漏", "口碑崩塌/有痛点"]
    recent = (date.today() - timedelta(days=365)).isoformat()
    assert parse_apps(json.dumps({"results": [{"trackId": 13,
        "currentVersionReleaseDate": recent, "averageUserRating": 4.0,
        "userRatingCount": 100}]}).encode())[0].flags == []


def test_reviews_filter_and_missing_fields():
    entries = [{"im:rating": {"label": str(rating)}, "title": {"label": "Wish"},
                "content": {"label": "Please improve"}} for rating in range(1, 6)]
    entries.append({"title": {"label": "No rating"}})
    reviews = parse_reviews(json.dumps({"feed": {"entry": entries}}).encode(), 12)
    assert [review.rating for review in reviews] == [2, 3]
    raw = json.dumps({"feed": {"entry": entries}}).encode()
    assert [r.rating for r in parse_reviews(raw, 12, all_stars=True)] == [1, 2, 3, 4, 5]
    assert parse_reviews(b'{"feed": {}}', 12) == []


def test_probe_rank_frequency_and_errors():
    async def fake_fetch(client, term, country):
        if term == "habit":
            return ["Habit Timer", "Habit List"]
        if term == "habit a":
            return ["habit list", "Habit Timer"]
        if term == "habit b":
            raise ValueError("unavailable")
        return []

    from unittest.mock import patch
    with patch("tidesonar.core.hints.fetch_hints", fake_fetch):
        hints, errors = asyncio.run(probe(None, "habit", "us", 1))
    assert [(hint.term, hint.appearances, hint.best_rank) for hint in hints] == [
        ("Habit List", 2, 1), ("Habit Timer", 2, 1)]
    assert len(errors) == 1


def test_report_escapes_table_cells(tmp_path):
    from tidesonar.core.search import App
    path = report_verify("timer", "us", [App(1, "A|B", "Dev", None, 0, "", "")], [], [], tmp_path)
    assert "A\\|B" in path.read_text(encoding="utf-8")


def test_probe_cli_options():
    from typer.testing import CliRunner
    from tidesonar.main import app
    result = CliRunner().invoke(app, ["probe", "--help"])
    assert result.exit_code == 0
    assert "--az" in result.output and "--limit" in result.output


def test_terminal_text_handles_limited_encoding(monkeypatch):
    import tidesonar.output.reporter as reporter
    monkeypatch.setattr(reporter.sys, "stdout", type("Output", (), {"encoding": "gbk"})())
    assert _terminal("emoji: 🙄") == "emoji: ?"
