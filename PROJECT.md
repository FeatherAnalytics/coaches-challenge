# Coach's Challenge

**An NFL analytics project that tracks how the game has evolved and grades coaching decisions against what the data says is optimal.**

## Concept

Two interconnected layers of analysis built on nflfastR/nfl_data_py play-by-play data (1999–present):

1. **Game Evolution Explorer** — How has the NFL changed? Track key metrics across seasons, detect inflection points, and quantify the shift from run-heavy to pass-heavy (and back again).

2. **Coaching Fingerprint** — For every play, compare the actual coaching decision against the EPA-optimal call for that game state. Produce per-game and per-season grades for every team's coaching staff.

The evolution layer provides era-adjusted context. The fingerprint layer turns that context into actionable, per-game output.

## Core Question

> "Which coaches are ahead of the curve, and which are stuck in a previous era?"

---

## Data Source

- **nfl_data_py** (Python wrapper for nflverse data)
- Play-by-play data: 1999–present, ~47K plays/season, 372 columns
- Updated nightly during the NFL season
- Supplemented by: roster data, schedules, team metadata

## Tech Stack

| Component | Choice | Rationale |
|-----------|--------|-----------|
| Language | Python | Portability across machines, broader ecosystem |
| Data storage | DuckDB | Single-file database, fast analytical queries, works from Python and R |
| Data ingestion | nfl_data_py | Python access to nflverse play-by-play |
| Analysis | pandas, scikit-learn | Standard data science stack |
| Visualization | TBD | Streamlit, Plotly, or static site |
| Version control | Git | Code only; data and planning docs gitignored |

## Project Structure

```
coaches-challenge/
├── PROJECT.md              # This file
├── requirements.txt
├── .gitignore
│
├── scripts/
│   ├── rebuild_db.py       # Download PBP data → DuckDB
│   ├── update_db.py        # Add new week/season to existing DB
│   ├── build_baseline.py   # Compute EPA-optimal decisions from historical data
│   ├── score_game.py       # Grade a single game's coaching decisions
│   ├── weekly_update.py    # Pull new week, score all games, update rankings
│   └── generate_report.py  # Produce output (markdown, HTML, or dashboard)
│
├── models/
│   └── optimal_decisions.parquet  # Precomputed baseline lookup
│
├── analysis/
│   ├── evolution.ipynb     # Game evolution exploration & visualization
│   └── fingerprint.ipynb   # Coaching fingerprint development & validation
│
├── data/                   # Gitignored
│   └── nfl_pbp.duckdb
│
├── outputs/
│   ├── weekly/             # Per-week game reports
│   └── season_rankings.csv
│
└── docs/                   # Gitignored — internal planning only
    └── (specs, notes, scratch work)
```

---

## Layer 1: Game Evolution Explorer

### Metrics to Track (by season, 1999–present)

| Category | Metrics |
|----------|---------|
| Play selection | Pass rate, 1st-down run rate, early-down pass rate |
| Efficiency | EPA/play (pass), EPA/play (rush), EPA/play (overall) |
| Aggressiveness | 4th-down go rate, 2-point conversion rate |
| Personnel | 11/12/13 personnel usage rates (limited to recent seasons) |
| Situational | Play-action rate, play-action EPA, screen rate |
| Game flow | Average plays per game, pace (seconds between plays) |
| Scoring | Points per game, TD/FG ratio, red zone efficiency |

### Analysis Goals

- Detect **change points** — when did specific shifts happen?
- Correlate shifts with **rule changes** (2004 illegal contact emphasis, 2018 roughing the passer, etc.)
- Visualize the **pendulum** — run-heavy → pass-heavy → back toward balance
- Identify which metrics are **leading indicators** vs. lagging

---

## Layer 2: Coaching Fingerprint

### Decision Being Evaluated

**Primary:** Run vs. pass on 1st, 2nd, and 3rd down (excluding 4th down — nfl4th already covers this well).

### Game State Variables

| Variable | Source Column | Bucketing |
|----------|--------------|-----------|
| Down | `down` | 1, 2, 3 |
| Distance | `ydstogo` | Short (1–3), Medium (4–7), Long (8+) |
| Field position | `yardline_100` | Own territory, midfield, opponent territory, red zone |
| Score differential | `score_differential` | Trailing 14+, trailing 7–13, trailing 1–6, tied, leading 1–6, leading 7–13, leading 14+ |
| Quarter | `qtr` | 1, 2, 3, 4/OT |
| Time remaining | `half_seconds_remaining` | Binned |

### Baseline Construction

For each game state bucket (using 2020–2025 data):
1. Calculate mean EPA for run plays
2. Calculate mean EPA for pass plays
3. **Optimal call** = play type with higher mean EPA
4. **Confidence** = magnitude of EPA gap (small gap = either call is fine)

### Per-Game Output

| Metric | Description |
|--------|-------------|
| **Decision Quality Score (DQS)** | % of plays where coach chose EPA-optimal call, weighted by confidence |
| **EPA Left on Table** | Sum of EPA gap on non-optimal calls |
| **Stubbornness Index** | Frequency of choosing the inferior call when the EPA gap is large (>0.1) |
| **Situation Breakdown** | DQS by quarter, score margin, down |
| **Top 5 Worst Decisions** | Plays with largest EPA gap vs. optimal |

### Season Aggregation

- Rolling DQS trend line per team
- League-wide rankings (1–32)
- Coach-level career trends (across seasons)
- "Most improved" / "most stubborn" leaderboards

---

## Development Phases

### Phase 1: Foundation
- [ ] Set up project (venv, requirements, DuckDB)
- [ ] Build data pipeline (download → DuckDB)
- [ ] Exploratory analysis in notebook — validate data, understand columns

### Phase 2: Game Evolution
- [ ] Compute season-level metrics (1999–2025)
- [ ] Visualize trends — line charts, change-point annotations
- [ ] Identify and annotate key inflection points

### Phase 3: Coaching Baseline
- [ ] Define game state buckets
- [ ] Compute optimal call + confidence for each bucket
- [ ] Validate baseline — does it pass the sniff test?
- [ ] Export to `optimal_decisions.parquet`

### Phase 4: Per-Game Scoring
- [ ] Build `score_game.py` — input a game, output DQS + metrics
- [ ] Back-test on 2024 season — score every game
- [ ] Validate rankings — do known aggressive/conservative coaches rank as expected?

### Phase 5: Output & Presentation
- [ ] Choose output format (Streamlit dashboard vs. static reports vs. both)
- [ ] Build weekly report generator
- [ ] Design visualizations for coaching fingerprints
- [ ] Build season dashboard

### Phase 6: Live Season (2026)
- [ ] Automate weekly data pulls
- [ ] Generate reports after each week's games
- [ ] Publish / share results

---

## Open Questions

- **Bucket granularity** — How fine-grained should game state buckets be? Need enough historical plays per bucket for stable EPA estimates. Start coarse, refine if data supports it.
- **Weighting** — Should DQS weight high-leverage situations more heavily? (e.g., 4th quarter close game decisions matter more than 1st quarter blowout)
- **Personnel data** — Available from ~2018 forward only. Include as optional enhancement or skip for v1?
- **Comparison to existing models** — How does this relate to / differ from DVOA, EPA efficiency rankings, etc.? Need clear differentiation.
- **Output audience** — Analytics community? General football fans? Fantasy players? Determines complexity and presentation style.

---

## References

- [nflfastR documentation](https://nflfastr.com/)
- [nfl_data_py on PyPI](https://pypi.org/project/nfl-data-py/)
- [nflfastR EP/WP/CP model documentation](https://opensourcefootball.com/posts/2020-09-28-nflfastr-ep-wp-and-cp-models/)
- [Open Source Football](https://opensourcefootball.com/)
- [Awesome NFL Analytics](https://github.com/benuehlinger/awesome-nfl-analytics)
- [NFL Analytics Textbook](https://nflanalytic.com/)
