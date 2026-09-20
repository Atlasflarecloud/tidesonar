# TideSonar (声呐)

Lightweight App Store demand signals for a small team. It collects suggestions,
competitor metadata, and recent 2-3 star reviews; interpretation stays with you.

Requires Python 3.11+ and [uv](https://docs.astral.sh/uv/).

```bash
uv sync
uv run tidesonar probe "habit" --country us --az --limit 20
uv run tidesonar verify "visual timer" --country us --reviews --pages 2
```

`probe` queries the seed by default. `--az` expands its A-Z suffixes; `--depth`
remains available for deeper exploration. A depth of 1 makes up to 27 requests;
depth 2 can make up to 703 requests and takes at
least several minutes on an empty cache. Supported hint storefronts are `us`,
`cn`, `gb`, and `jp`. `verify` searches up to 15 apps and, with `--reviews`,
reads one or two pages of recent public reviews for each app. Competitor rows
include price, genre, and heuristic flags for a version not updated in over 365
days or a sub-4.0 rating with over 100 ratings. These are signals, not verdicts.

Requests are sequential and spaced by at least one second. Successful responses
are cached for 24 hours under `.cache/tidesonar/`. Each run writes a timestamped
Markdown report in `reports/` and prints Rich tables (up to 30 review previews;
the report contains all matching reviews). Failed requests are noted
in the report; a failed search or incomplete review scan exits nonzero. Results
depend on Apple's public endpoints and regional availability. Suggestion order
and repeat appearances are **not** search volume or demand estimates.

```bash
uv run pytest
```
