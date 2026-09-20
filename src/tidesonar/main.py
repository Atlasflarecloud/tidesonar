"""TideSonar command line interface."""

import asyncio
from pathlib import Path

import httpx
import typer
from rich.console import Console

from tidesonar.core.client import StoreClient
from tidesonar.core.hints import Hint, STOREFRONTS, probe as run_probe
from tidesonar.core.reviews import Review, fetch_reviews
from tidesonar.core.search import App, search_apps
from tidesonar.output.reporter import report_probe, report_verify


app = typer.Typer(help="App Store demand signals and competitor feedback.", no_args_is_help=True)
console = Console(stderr=True)
REPORTS_DIR = Path("reports")
CACHE_DIR = Path(".cache/tidesonar")


@app.command()
def probe(seed: str, country: str = typer.Option("us", help="Storefront: us, cn, gb, jp."),
          az: bool = typer.Option(False, "--az", help="Expand seed with A-Z suffixes."),
          limit: int = typer.Option(20, min=1, help="Maximum suggestions to show."),
          depth: int = typer.Option(0, min=0, max=2, help="A-Z expansion levels (0-2).")) -> None:
    """Explore search hints for a seed and its A-Z prefixes."""
    if not seed.strip():
        raise typer.BadParameter("Seed cannot be empty", param_hint="seed")
    country = country.lower()
    if country not in STOREFRONTS:
        raise typer.BadParameter(f"Hint storefront must be one of: {', '.join(STOREFRONTS)}", param_hint="--country")

    effective_depth = max(depth, 1 if az else 0)

    async def run() -> tuple[list[Hint], list[str]]:
        async with StoreClient(CACHE_DIR) as client:
            return await run_probe(client, seed.strip(), country, effective_depth)

    try:
        hints, errors = asyncio.run(run())
    except (httpx.HTTPError, ValueError) as exc:
        console.print(f"[red]Probe failed: {exc}[/red]")
        raise typer.Exit(1) from exc
    path = report_probe(seed, country, effective_depth, hints[:limit], errors, REPORTS_DIR)
    console.print(f"Report: {path}")
    if errors and not hints:
        raise typer.Exit(1)


@app.command()
def verify(term: str, country: str = typer.Option("us", help="Two-letter App Store country code."),
           reviews: bool = typer.Option(False, "--reviews/--no-reviews", help="Scan recent 2-3 star reviews."),
           limit: int = typer.Option(15, min=1, max=200, help="Maximum competitors."),
           pages: int = typer.Option(1, min=1, max=2, help="Recent review pages per app.")) -> None:
    """Find competing apps and optionally scan constructive feedback."""
    if not term.strip():
        raise typer.BadParameter("Search term cannot be empty", param_hint="term")
    country = country.lower()
    if len(country) != 2 or not country.isascii() or not country.isalpha():
        raise typer.BadParameter("Use a two-letter country code", param_hint="--country")

    async def run() -> tuple[list[App], list[Review], list[str]]:
        async with StoreClient(CACHE_DIR) as client:
            apps = await search_apps(client, term.strip(), country, limit)
            found: list[Review] = []
            errors: list[str] = []
            if reviews:
                for candidate in apps:
                    try:
                        found.extend(await fetch_reviews(client, candidate.app_id, country, pages))
                    except (httpx.HTTPError, ValueError) as exc:
                        errors.append(f"{candidate.app_id} ({candidate.name}): {exc}")
            return apps, found, errors

    try:
        apps, found, errors = asyncio.run(run())
    except (httpx.HTTPError, ValueError) as exc:
        console.print(f"[red]Search failed: {exc}[/red]")
        raise typer.Exit(1) from exc
    path = report_verify(term, country, apps, found, errors, REPORTS_DIR)
    console.print(f"Report: {path}")
    if errors:
        raise typer.Exit(1)


if __name__ == "__main__":
    app()
