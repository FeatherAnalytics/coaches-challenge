import duckdb
import json
import os
import sys

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "nfl_pbp.duckdb")
OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "..", "web", "public", "data")

RANKING_SEASONS = range(1999, 2026)


def export_all():
    if not os.path.exists(DB_PATH):
        print(f"ERROR: Database not found at {DB_PATH}. Run rebuild_db.py first.", file=sys.stderr)
        sys.exit(1)

    os.makedirs(os.path.join(OUTPUT_DIR, "team_games"), exist_ok=True)

    con = duckdb.connect(DB_PATH, read_only=True)
    try:
        export_evolution(con)
        export_rankings(con)
        export_team_games(con)
        export_meta(con)
    finally:
        con.close()

    print("\nAll exports complete.")


def export_evolution(con):
    print("Exporting evolution.json...")
    rows = con.execute("""
        SELECT
            season,
            COUNT(*) AS total_plays,
            COUNT(DISTINCT game_id) AS games,
            ROUND(AVG("pass"), 4) AS pass_rate,
            ROUND(AVG(CASE WHEN "pass" = 1 THEN epa END), 4) AS pass_epa,
            ROUND(AVG(CASE WHEN rush = 1 THEN epa END), 4) AS rush_epa,
            ROUND(AVG(epa), 4) AS overall_epa,
            ROUND(AVG(success), 4) AS success_rate,
            ROUND(AVG(CASE WHEN "pass" = 1 THEN success END), 4) AS pass_success_rate,
            ROUND(AVG(CASE WHEN rush = 1 THEN success END), 4) AS rush_success_rate
        FROM analytical_plays
        WHERE season_type = 'REG'
        GROUP BY season
        ORDER BY season
    """).fetchall()

    columns = ["season", "total_plays", "games", "pass_rate", "pass_epa", "rush_epa",
               "overall_epa", "success_rate", "pass_success_rate", "rush_success_rate"]
    data = [dict(zip(columns, row)) for row in rows]

    _write_json("evolution.json", data)
    print(f"  {len(data)} seasons")


def export_rankings(con):
    print("Exporting rankings...")

    for season in RANKING_SEASONS:
        rows = con.execute("""
            SELECT
                posteam AS team,
                COUNT(DISTINCT game_id) AS games,
                ROUND(AVG("pass"), 4) AS pass_rate,
                ROUND(AVG(epa), 4) AS epa_per_play,
                ROUND(AVG(CASE WHEN "pass" = 1 THEN epa END), 4) AS pass_epa,
                ROUND(AVG(CASE WHEN rush = 1 THEN epa END), 4) AS rush_epa
            FROM analytical_plays
            WHERE season = ? AND season_type = 'REG'
            GROUP BY posteam
            ORDER BY posteam
        """, [season]).fetchall()

        team_stats = {r[0]: {"team": r[0], "games": r[1], "pass_rate": r[2],
                             "epa_per_play": r[3], "pass_epa": r[4], "rush_epa": r[5]}
                      for r in rows}

        scored = con.execute("""
            SELECT
                a.posteam AS team,
                COUNT(*) AS plays_scored,
                ROUND(AVG(CASE
                    WHEN ABS(b.epa_gap) < 0.02 THEN 1.0
                    WHEN (CASE WHEN a."pass" = 1 THEN 'pass' ELSE 'rush' END) = b.optimal_call THEN 1.0
                    ELSE 0.0
                END), 4) AS dqs_unweighted,
                ROUND(SUM(CASE
                    WHEN (CASE WHEN a."pass" = 1 THEN 'pass' ELSE 'rush' END) = b.optimal_call THEN 0
                    WHEN ABS(b.epa_gap) < 0.02 THEN 0
                    ELSE ABS(b.epa_gap)
                END), 2) AS epa_left_total
            FROM analytical_plays a
            JOIN baseline b
                ON a.down = b.down
                AND a.distance_bucket = b.distance_bucket
                AND a.field_zone = b.field_zone
                AND a.score_bucket = b.score_bucket
                AND a.half = b.half
            WHERE a.season = ? AND a.season_type = 'REG'
            GROUP BY a.posteam
        """, [season]).fetchall()

        dqs_data = {}
        for r in scored:
            team = r[0]
            games = team_stats.get(team, {}).get("games", 1)
            dqs_data[team] = {
                "plays_scored": r[1],
                "dqs": r[2],
                "epa_left_total": r[3],
                "epa_per_game": round(r[3] / games, 2) if games > 0 else 0,
            }

        stub = con.execute("""
            SELECT
                a.posteam AS team,
                ROUND(AVG(CASE
                    WHEN (CASE WHEN a."pass" = 1 THEN 'pass' ELSE 'rush' END) != b.optimal_call THEN 1.0
                    ELSE 0.0
                END), 4) AS stubbornness
            FROM analytical_plays a
            JOIN baseline b
                ON a.down = b.down
                AND a.distance_bucket = b.distance_bucket
                AND a.field_zone = b.field_zone
                AND a.score_bucket = b.score_bucket
                AND a.half = b.half
            WHERE a.season = ? AND a.season_type = 'REG'
              AND ABS(b.epa_gap) > 0.1
            GROUP BY a.posteam
        """, [season]).fetchall()

        stub_map = {r[0]: r[1] for r in stub}

        records = con.execute("""
            SELECT team,
                   SUM(CASE WHEN margin > 0 THEN 1.0 WHEN margin = 0 THEN 0.5 ELSE 0.0 END) AS wins,
                   COUNT(*) AS games
            FROM (
                SELECT DISTINCT game_id, home_team AS team, result AS margin
                FROM pbp WHERE season = ? AND season_type = 'REG' AND result IS NOT NULL
                UNION ALL
                SELECT DISTINCT game_id, away_team AS team, -result AS margin
                FROM pbp WHERE season = ? AND season_type = 'REG' AND result IS NOT NULL
            )
            GROUP BY team
        """, [season, season]).fetchall()
        record_map = {r[0]: round(float(r[1]) / float(r[2]), 3) if r[2] > 0 else 0 for r in records}

        winnable = con.execute("""
            WITH game_margins AS (
                SELECT DISTINCT game_id, home_team, away_team, result AS home_margin
                FROM pbp WHERE season = ? AND season_type = 'REG' AND result IS NOT NULL
            ),
            scored AS (
                SELECT a.game_id, a.posteam,
                    SUM(CASE
                        WHEN (CASE WHEN a."pass" = 1 THEN 'pass' ELSE 'rush' END) = b.optimal_call THEN 0
                        WHEN ABS(b.epa_gap) < 0.02 THEN 0
                        ELSE ABS(b.epa_gap)
                    END) AS epa_left
                FROM analytical_plays a
                JOIN baseline b ON a.down = b.down
                    AND a.distance_bucket = b.distance_bucket
                    AND a.field_zone = b.field_zone
                    AND a.score_bucket = b.score_bucket
                    AND a.half = b.half
                WHERE a.season = ? AND a.season_type = 'REG'
                GROUP BY a.game_id, a.posteam
            ),
            losses AS (
                SELECT s.posteam,
                    CASE WHEN s.posteam = g.home_team THEN g.home_margin ELSE -g.home_margin END AS margin,
                    s.epa_left
                FROM scored s
                JOIN game_margins g ON s.game_id = g.game_id
                WHERE (CASE WHEN s.posteam = g.home_team THEN g.home_margin ELSE -g.home_margin END) < 0
            )
            SELECT posteam,
                COUNT(*) AS total_losses,
                SUM(CASE WHEN ABS(margin) <= epa_left THEN 1 ELSE 0 END) AS winnable
            FROM losses
            GROUP BY posteam
        """, [season, season]).fetchall()
        winnable_map = {r[0]: round(float(r[2]) / float(r[1]), 3) if r[1] > 0 else 0 for r in winnable}

        coaches = con.execute("""
            SELECT posteam, coach, COUNT(*) AS n
            FROM analytical_plays
            WHERE season = ? AND season_type = 'REG' AND coach IS NOT NULL
            GROUP BY posteam, coach
            QUALIFY ROW_NUMBER() OVER (PARTITION BY posteam ORDER BY n DESC) = 1
        """, [season]).fetchall()
        coach_map = {r[0]: r[1] for r in coaches}

        rankings = []
        for team, stats in team_stats.items():
            d = dqs_data.get(team, {})
            rankings.append({
                **stats,
                "coach": coach_map.get(team, ""),
                "win_pct": record_map.get(team, 0),
                "winnable_rate": winnable_map.get(team, 0),
                "dqs": d.get("dqs", 0),
                "epa_per_game": d.get("epa_per_game", 0),
                "epa_left_total": d.get("epa_left_total", 0),
                "plays_scored": d.get("plays_scored", 0),
                "stubbornness": stub_map.get(team, 0),
            })

        rankings.sort(key=lambda x: x["dqs"], reverse=True)
        for i, r in enumerate(rankings):
            r["rank"] = i + 1

        _write_json(f"rankings_{season}.json", rankings)
        print(f"  {season}: {len(rankings)} teams")


def export_team_games(con):
    print("Exporting team games...")
    count = 0

    for season in RANKING_SEASONS:
        teams = con.execute(
            "SELECT DISTINCT posteam FROM analytical_plays WHERE season = ? AND season_type = 'REG' ORDER BY posteam",
            [season],
        ).fetchall()

        for (team,) in teams:
            games = con.execute("""
                SELECT
                    a.game_id,
                    a.week,
                    a.defteam AS opponent,
                    COUNT(*) AS plays_scored,
                    ROUND(AVG(CASE
                        WHEN ABS(b.epa_gap) < 0.02 THEN 1.0
                        WHEN (CASE WHEN a."pass" = 1 THEN 'pass' ELSE 'rush' END) = b.optimal_call THEN 1.0
                        ELSE 0.0
                    END), 4) AS dqs,
                    ROUND(SUM(CASE
                        WHEN (CASE WHEN a."pass" = 1 THEN 'pass' ELSE 'rush' END) = b.optimal_call THEN 0
                        WHEN ABS(b.epa_gap) < 0.02 THEN 0
                        ELSE ABS(b.epa_gap)
                    END), 2) AS epa_left,
                    ROUND(AVG(a."pass"), 3) AS pass_rate,
                    ROUND(AVG(a.epa), 4) AS epa_per_play,
                    MAX(a.coach) AS coach
                FROM analytical_plays a
                JOIN baseline b
                    ON a.down = b.down
                    AND a.distance_bucket = b.distance_bucket
                    AND a.field_zone = b.field_zone
                    AND a.score_bucket = b.score_bucket
                    AND a.half = b.half
                WHERE a.season = ? AND a.posteam = ? AND a.season_type = 'REG'
                GROUP BY a.game_id, a.week, a.defteam
                ORDER BY a.week
            """, [season, team]).fetchall()

            columns = ["game_id", "week", "opponent", "plays_scored", "dqs", "epa_left", "pass_rate", "epa_per_play", "coach"]
            data = [dict(zip(columns, row)) for row in games]

            _write_json(f"team_games/{team}_{season}.json", data)
            count += 1

    print(f"  {count} team-season files")


def export_meta(con):
    print("Exporting meta.json...")
    seasons = [r[0] for r in con.execute(
        "SELECT DISTINCT season FROM analytical_plays WHERE season_type = 'REG' ORDER BY season"
    ).fetchall()]

    teams = [r[0] for r in con.execute(
        "SELECT DISTINCT posteam FROM analytical_plays ORDER BY posteam"
    ).fetchall()]

    ranking_seasons = [s for s in seasons if s in list(RANKING_SEASONS)]

    meta = {
        "evolution_seasons": seasons,
        "ranking_seasons": ranking_seasons,
        "teams": teams,
    }
    _write_json("meta.json", meta)
    print(f"  {len(seasons)} evolution seasons, {len(ranking_seasons)} ranking seasons, {len(teams)} teams")


def _write_json(filename, data):
    path = os.path.join(OUTPUT_DIR, filename)
    with open(path, "w") as f:
        json.dump(data, f, separators=(",", ":"))


if __name__ == "__main__":
    export_all()
