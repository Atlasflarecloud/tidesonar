"""Recent constructive App Store reviews."""

import json
from dataclasses import dataclass

from .client import StoreClient


@dataclass
class Review:
    app_id: int
    rating: int
    title: str
    body: str
    date: str


def _label(value: object) -> str:
    return str(value.get("label", "")) if isinstance(value, dict) else ""


def parse_reviews(data: bytes, app_id: int, *, all_stars: bool = False) -> list[Review]:
    payload = json.loads(data)
    if not isinstance(payload, dict) or not isinstance(payload.get("feed"), dict):
        raise ValueError("Invalid customer reviews response")  # noqa: TRY004 - malformed upstream JSON, not a caller type error
    entries = payload["feed"].get("entry", [])
    if isinstance(entries, dict):
        entries = [entries]
    if not isinstance(entries, list):
        return []
    reviews = []
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        try:
            rating = int(_label(entry.get("im:rating")))
        except ValueError:
            continue
        if rating in (2, 3) or (all_stars and 1 <= rating <= 5):
            reviews.append(
                Review(
                    app_id,
                    rating,
                    _label(entry.get("title")),
                    _label(entry.get("content")),
                    _label(entry.get("updated"))[:10],
                )
            )
    return reviews


async def fetch_reviews(
    client: StoreClient,
    app_id: int,
    country: str,
    pages: int = 1,
    *,
    all_stars: bool = False,
) -> list[Review]:
    reviews = []
    for page in range(1, pages + 1):
        url = (
            f"https://itunes.apple.com/{country}/rss/customerreviews/"
            f"page={page}/id={app_id}/sortBy=mostRecent/json"
        )
        reviews.extend(
            parse_reviews(await client.get(url), app_id, all_stars=all_stars)
        )
    return reviews
