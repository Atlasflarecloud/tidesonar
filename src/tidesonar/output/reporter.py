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
    table = Table(title=f"联想词探测 / Probe: {_terminal(seed)} ({country.upper()})")
    for heading in ("联想词", "出现次数", "最佳排名", "来源查询"):
        table.add_column(heading)
    rows = [[hint.term, hint.appearances, hint.best_rank, ", ".join(hint.sources)] for hint in hints]
    for row in rows:
        table.add_row(*(escape(_terminal(value)) for value in row))
    console.print(table)
    if errors:
        console.print(f"[yellow]{len(errors)} 个查询失败，详见报告。[/yellow]")
    body = (f"# 长尾联想词探测 / Suggestion probe: {_cell(seed)}\n\n"
            f"国家/地区：{country.upper()}  \n扩展深度：{depth}  \n"
            f"生成时间（UTC）：{datetime.now(timezone.utc).isoformat()}\n\n"
            "出现次数指多少个查询前缀返回了该词；最佳排名是它在单次联想列表中最靠前的位置。"
            "这两个数字都不是 Apple 搜索量或需求量。联想词保留 Apple 返回的原文。\n\n"
            + _table(["联想词 / Term", "出现次数 / Seen", "最佳排名 / Best rank", "来源查询 / Queries"], rows) + "\n")
    if errors:
        body += "\n## 请求错误 / Request errors\n\n" + "\n".join(f"- {_cell(error)}" for error in errors) + "\n"
    return _save("probe", seed, country, body, reports_dir)


def report_verify(term: str, country: str, apps: list[App], reviews: list[Review],
                  errors: list[str], reports_dir: Path) -> Path:
    table = Table(title=f"竞品扫描 / Verify: {_terminal(term)} ({country.upper()})")
    headings = ["应用 / App", "开发者 / Developer", "评分 / Rating", "评价数 / Ratings",
                "更新日期 / Updated", "价格 / Price", "分类 / Genre", "信号 / Signals", "应用 ID"]
    table.add_column("应用", max_width=22)
    table.add_column("评分", no_wrap=True)
    table.add_column("评价数", no_wrap=True)
    table.add_column("更新日期", no_wrap=True)
    table.add_column("信号", max_width=24)
    app_rows = [[app.name, app.developer, f"{app.rating:.1f}" if app.rating is not None else "-",
                 app.rating_count, app.updated or "-", app.price or "-", app.genre or "-",
                 ", ".join(f"[{flag}]" for flag in app.flags), app.app_id] for app in apps]
    for row in app_rows:
        table.add_row(*(escape(_terminal(row[index])) for index in (0, 2, 3, 4, 7)))
    console.print(table)
    review_table = Table(title="近期 2/3 星评价 / Reviews（原文）")
    for heading in ("应用 ID", "星级", "日期", "标题", "评价原文"):
        review_table.add_column(heading)
    review_rows = [[review.app_id, review.rating, review.date, review.title, review.body]
                   for review in reviews]
    for row in review_rows[:30]:
        review_table.add_row(*(escape(_terminal(value, 100 if index == 4 else 50))
                               for index, value in enumerate(row)))
    console.print(review_table)
    if len(review_rows) > 30:
        console.print(f"仅预览 30/{len(review_rows)} 条，报告保留全部评价原文。")
    if errors:
        console.print(f"[yellow]{len(errors)} 个评价请求失败，详见报告。[/yellow]")
    body = (f"# 竞品与评价验证 / Idea verification: {_cell(term)}\n\n"
            f"国家/地区：{country.upper()}  \n生成时间（UTC）：{datetime.now(timezone.utc).isoformat()}\n\n"
            "更新日期是当前版本的发布日期，不等于团队停止维护。信号仅供人工核查。"
            "应用名称、分类及用户评价均保留 Apple 原文，未自动翻译。\n\n"
            "## 竞品 / Competitors\n\n"
            + _table(headings, app_rows)
            + "\n\n## 近期 2/3 星评价原文 / Reviews\n\n"
            + _table(["应用 ID", "星级", "日期", "标题原文", "评价原文"], review_rows) + "\n")
    if errors:
        body += "\n## 请求错误 / Request errors\n\n" + "\n".join(f"- {_cell(error)}" for error in errors) + "\n"
    return _save("verify", term, country, body, reports_dir)
