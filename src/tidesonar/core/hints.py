"""App Store search suggestion exploration."""

import string
import xml.etree.ElementTree as ET
from dataclasses import dataclass

from .client import StoreClient


HINTS_URL = "https://search.itunes.apple.com/WebObjects/MZSearchHints.woa/wa/hints"
STOREFRONTS = {"us": "143441", "cn": "143465", "gb": "143444", "jp": "143462"}


@dataclass
class Hint:
    term: str
    appearances: int
    best_rank: int
    sources: list[str]


def parse_hints(data: bytes) -> list[str]:
    root = ET.fromstring(data)
    payload = root.find("dict")
    if payload is None:
        raise ValueError("Invalid App Store hints response")
    nodes = list(payload)
    hints = next((nodes[index + 1] for index, node in enumerate(nodes[:-1])
                  if node.tag == "key" and node.text == "hints"), None)
    if hints is None or hints.tag != "array":
        raise ValueError("Invalid App Store hints response")
    terms: list[str] = []
    for entry in hints.findall("dict"):
        fields = list(entry)
        term = next((fields[index + 1] for index, node in enumerate(fields[:-1])
                     if node.tag == "key" and node.text == "term"), None)
        if term is not None and term.tag == "string" and term.text and term.text.strip():
            terms.append(term.text.strip())
    return terms


async def fetch_hints(client: StoreClient, term: str, country: str) -> list[str]:
    data = await client.get(
        HINTS_URL,
        params={"term": term, "clientApplication": "Software"},
        headers={"User-Agent": "AppStore/3.0 (iOS; 17.5)",
                 "X-Apple-Store-Front": f"{STOREFRONTS[country]}-1,29"},
    )
    return parse_hints(data)


async def probe(client: StoreClient, seed: str, country: str, depth: int) -> tuple[list[Hint], list[str]]:
    results: dict[str, Hint] = {}
    errors: list[str] = []
    frontier = [seed]
    seen: set[str] = set()
    for level in range(depth + 1):
        next_frontier: list[str] = []
        for query in frontier:
            if query.casefold() in seen:
                continue
            seen.add(query.casefold())
            try:
                suggestions = await fetch_hints(client, query, country)
            except Exception as exc:
                errors.append(f"{query}: {exc}")
                continue
            for rank, suggestion in enumerate(suggestions, 1):
                key = suggestion.casefold()
                if key not in results:
                    results[key] = Hint(suggestion, 0, rank, [])
                item = results[key]
                item.appearances += 1
                item.best_rank = min(item.best_rank, rank)
                item.sources.append(query)
            if level < depth:
                next_frontier.extend(f"{query} {letter}" for letter in string.ascii_lowercase)
        frontier = next_frontier
    return sorted(results.values(), key=lambda item: (-item.appearances, item.best_rank, item.term.casefold())), errors
