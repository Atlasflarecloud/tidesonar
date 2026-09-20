"""Rich tables and Markdown snapshots."""

from datetime import datetime, timezone
from pathlib import Path
import re
import sys

from rich.console import Console
from rich.markup import escape
from rich.table import Table

from tidesonar.core.hints import Hint
from tidesonar.core.reviews import Review
from tidesonar.core.search import App


console = Console()


def _terminal(value: object, limit: int = 100) -> str:
    content = " ".join(str(value).split())
    if len(content) > limit:
        content = content[:limit - 1] + "..."
    encoding = sys.stdout.encoding or "utf-8"
    return content.encode(encoding, errors="replace").decode(encoding)


def _cell(value: object) -> str:
    return str(value).replace("|", "\\|").replace("\r", " ").replace("\n", " ")


def _table(headers: list[str], rows: list[list[object]]) -> str:
    return "\n".join(["| " + " | ".join(headers) + " |",
                      "| " + " | ".join("---" for _ in headers) + " |",
                      *("| " + " | ".join(_cell(value) for value in row) + " |" for row in rows)])


def _save(kind: str, term: str, country: str, body: str, reports_dir: Path) -> Path:
    reports_dir.mkdir(parents=True, exist_ok=True)
    slug = re.sub(r"[^a-z0-9]+", "-", term.lower()).strip("-")[:40] or "query"
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    path = reports_dir / f"{kind}-{slug}-{stamp}.md"
    path.write_text(body, encoding="utf-8")
    return path


def report_probe(seed: str, country: str, depth: int, hints: list[Hint],
                 errors: list[str], reports_dir: Path) -> Path:
    table = Table(title=f"Suggestions: {_terminal(seed)} ({country.upper()})")
    for heading in ("Term", "Seen", "Best rank", "Queries"):
        table.add_column(heading)
    rows = [[hint.term, hint.appearances, hint.best_rank, ", ".join(hint.sources)] for hint in hints]
    for row in rows:
        table.add_row(*(escape(_terminal(value)) for value in row))
    console.print(table)
    if errors:
        console.print(f"[yellow]{len(errors)} queries failed; see report.[/yellow]")
    body = (f"# Suggestion probe: {_cell(seed)}\n\nCountry: {country.upper()}  \n"
            f"Depth: {depth}  \nGenerated: {datetime.now(timezone.utc).isoformat()}\n\n"
            "Seen is the number of queried prefixes returning the term; best rank is its "
            "highest placement. Neither is an Apple search-volume estimate.\n\n"
            + _table(["Term", "Seen", "Best rank", "Queries"], rows) + "\n")
    if errors:
        body += "\n## Request errors\n\n" + "\n".join(f"- {_cell(error)}" for error in errors) + "\n"
    return _save("probe", seed, country, body, reports_dir)


def report_verify(term: str, country: str, apps: list[App], reviews: list[Review],
                  errors: list[str], reports_dir: Path) -> Path:
    table = Table(title=f"Competitors: {_terminal(term)} ({country.upper()})")
    headings = ["App", "Developer", "Rating", "Ratings", "Updated", "Price", "Genre", "Signals", "ID"]
    table.add_column("App", max_width=22)
    table.add_column("Rating", no_wrap=True)
    table.add_column("Ratings", no_wrap=True)
    table.add_column("Updated", no_wrap=True)
    table.add_column("Signals", max_width=24)
    app_rows = [[app.name, app.developer, f"{app.rating:.1f}" if app.rating is not None else "-",
                 app.rating_count, app.updated or "-", app.price or "-", app.genre or "-",
                 ", ".join(f"[{flag}]" for flag in app.flags), app.app_id] for app in apps]
    for row in app_rows:
        table.add_row(*(escape(_terminal(row[index])) for index in (0, 2, 3, 4, 7)))
    console.print(table)
    review_table = Table(title="Recent 2-3 star reviews")
    for heading in ("App ID", "Stars", "Date", "Title", "Feedback"):
        review_table.add_column(heading)
    review_rows = [[review.app_id, review.rating, review.date, review.title, review.body]
                   for review in reviews]
    for row in review_rows[:30]:
        review_table.add_row(*(escape(_terminal(value, 100 if index == 4 else 50))
                               for index, value in enumerate(row)))
    console.print(review_table)
    if len(review_rows) > 30:
        console.print(f"Showing 30 of {len(review_rows)} reviews; full text is in the report.")
    if errors:
        console.print(f"[yellow]{len(errors)} review requests failed; see report.[/yellow]")
    body = (f"# Idea verification: {_cell(term)}\n\nCountry: {country.upper()}  \n"
            f"Generated: {datetime.now(timezone.utc).isoformat()}\n\n"
            "Updated is the current version's release date, not a measure of activity.\n\n"
            "## Competitors\n\n"
            + _table(headings, app_rows)
            + "\n\n## Recent 2-3 star reviews\n\n"
            + _table(["App ID", "Stars", "Date", "Title", "Feedback"], review_rows) + "\n")
    if errors:
        body += "\n## Request errors\n\n" + "\n".join(f"- {_cell(error)}" for error in errors) + "\n"
    return _save("verify", term, country, body, reports_dir)
