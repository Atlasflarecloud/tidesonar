"""iTunes software search."""

import json
from dataclasses import dataclass
from datetime import date

from .client import StoreClient

SEARCH_URL = "https://itunes.apple.com/search"


@dataclass
class App:
    app_id: int
    name: str
    developer: str
    rating: float | None
    rating_count: int
    updated: str
    url: str
    price: str = ""
    genre: str = ""
    icon: str = ""

    @property
    def flags(self) -> list[str]:
        flags: list[str] = []
        try:
            if (date.today() - date.fromisoformat(self.updated)).days > 365:
                flags.append("断更/可捡漏")
        except ValueError:
            pass
        if self.rating_count > 100 and self.rating is not None and self.rating < 4.0:
            flags.append("口碑崩塌/有痛点")
        return flags


def parse_apps(data: bytes) -> list[App]:
    payload = json.loads(data)
    if not isinstance(payload, dict) or not isinstance(payload.get("results"), list):
        raise ValueError("Invalid iTunes search response")  # noqa: TRY004 - CLI contract
    apps = []
    for row in payload["results"]:
        if not isinstance(row, dict) or not isinstance(row.get("trackId"), int):
            continue
        rating = row.get("averageUserRating")
        count = row.get("userRatingCount")
        apps.append(
            App(
                row["trackId"],
                str(row.get("trackName") or "Unknown"),
                str(row.get("artistName") or "Unknown"),
                float(rating) if isinstance(rating, (int, float)) else None,
                int(count) if isinstance(count, (int, float)) else 0,
                str(row.get("currentVersionReleaseDate") or "")[:10],
                str(row.get("trackViewUrl") or ""),
                str(row.get("formattedPrice") or ""),
                str(row.get("primaryGenreName") or ""),
                str(row.get("artworkUrl100") or ""),
            )
        )
    return apps


async def search_apps(
    client: StoreClient,
    term: str,
    country: str,
    limit: int = 15,
    platform: str = "ios",
    lang: str = "",
) -> list[App]:
    data = await client.get(
        SEARCH_URL,
        params={
            "term": term,
            "country": country,
            "entity": {"macos": "macSoftware", "ipados": "iPadSoftware"}.get(
                platform, "software"
            ),
            "limit": limit,
            **({"lang": lang} if lang else {}),
        },
    )
    return parse_apps(data)
