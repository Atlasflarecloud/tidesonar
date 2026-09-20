"""Shared paced HTTP client with a small, expiring response cache."""

import asyncio
import hashlib
import json
import time
from pathlib import Path
from typing import Any

import httpx


class StoreClient:
    def __init__(self, cache_dir: Path, delay: float = 1.0, ttl: int = 86400):
        self.cache_dir = cache_dir
        self.delay = delay
        self.ttl = ttl
        self._last_request = 0.0
        self._http = httpx.AsyncClient(timeout=15.0, follow_redirects=True)

    async def __aenter__(self) -> "StoreClient":
        return self

    async def __aexit__(self, *args: object) -> None:
        await self._http.aclose()

    async def get(self, url: str, *, params: dict[str, Any] | None = None,
                  headers: dict[str, str] | None = None) -> bytes:
        request = self._http.build_request("GET", url, params=params, headers=headers)
        key = hashlib.sha256(str(request.url).encode("utf-8") +
                             json.dumps(headers or {}, sort_keys=True).encode("utf-8")).hexdigest()
        path = self.cache_dir / f"{key}.json"
        try:
            cached = json.loads(path.read_text(encoding="utf-8"))
            if time.time() - cached["saved_at"] < self.ttl:
                return bytes.fromhex(cached["body"])
        except (OSError, ValueError, KeyError, TypeError):
            pass

        remaining = self.delay - (time.monotonic() - self._last_request)
        if remaining > 0:
            await asyncio.sleep(remaining)
        self._last_request = time.monotonic()
        response = await self._http.send(request)
        response.raise_for_status()
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"saved_at": time.time(), "body": response.content.hex()}),
                        encoding="utf-8")
        return response.content
