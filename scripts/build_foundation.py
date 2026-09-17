import duckdb
import os
import sys

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "nfl_pbp.duckdb")


def build_foundation():
    if not os.path.exists(DB_PATH):
        print(f"ERROR: Database not found at {DB_PATH}. Run rebuild_db.py first.", file=sys.stderr)
        sys.exit(1)

    con = duckdb.connect(DB_PATH)
    try:
        con.execute("BEGIN TRANSACTION")
        _create_analytical_plays(con)
        _create_game_summary(con)
        _create_situation_epa(con)
        _create_baseline(con)
        con.execute("COMMIT")
        _verify(con)
    except Exception:
        con.execute("ROLLBACK")
        raise
    finally:
        con.close()

    db_size = os.path.getsize(DB_PATH) / (1024 * 1024)
    print(f"\nDatabase size: {db_size:.1f} MB")
    print("Foundation tables ready.")


def _create_analytical_plays(con):
    print("Creating analytical_plays table...")
    con.execute("DROP TABLE IF EXISTS analytical_plays")
    con.execute("""
        CREATE TABLE analytical_plays AS
        SELECT
            game_id,
            play_id,
            season,
            week,
            season_type,
            posteam,
            defteam,
            home_team,
            away_team,
            down,
            ydstogo,
            yardline_100,
            score_differential,
            qtr,
            quarter_seconds_remaining,
            half_seconds_remaining,
            game_seconds_remaining,
            rush,
            "pass",
            play_type,
            passer,
            rusher,
            receiver,
            epa,
            wp,
            wpa,
            vegas_wp,
            vegas_wpa,
            success,
            yards_gained,
            air_yards,
            yards_after_catch,
            cp,
            cpoe,
            fixed_drive,
            fixed_drive_result,
            CASE WHEN posteam = home_team THEN home_coach ELSE away_coach END AS coach,

            CASE
                WHEN ydstogo <= 3 THEN 'short'
                WHEN ydstogo <= 7 THEN 'medium'
                ELSE 'long'
            END AS distance_bucket,

            CASE
                WHEN yardline_100 > 75 THEN 'own_deep'
                WHEN yardline_100 > 50 THEN 'own_mid'
                WHEN yardline_100 > 20 THEN 'opp_territory'
                ELSE 'red_zone'
            END AS field_zone,

            CASE
                WHEN score_differential <= -14 THEN 'trailing_big'
                WHEN score_differential <= -7 THEN 'trailing_2scores'
                WHEN score_differential < 0 THEN 'trailing_1score'
                WHEN score_differential = 0 THEN 'tied'
                WHEN score_differential <= 6 THEN 'leading_1score'
                WHEN score_differential <= 13 THEN 'leading_2scores'
                ELSE 'leading_big'
            END AS score_bucket,

            CASE
                WHEN qtr <= 2 THEN 'first_half'
                WHEN qtr <= 4 THEN 'second_half'
                ELSE 'overtime'
            END AS half

        FROM pbp
        WHERE (rush = 1 OR "pass" = 1)
          AND epa IS NOT NULL
          AND posteam IS NOT NULL
          AND down IS NOT NULL
          AND down <= 3
    """)

    count = con.execute("SELECT COUNT(*) FROM analytical_plays").fetchone()[0]
    print(f"  {count:,} plays")


def _create_game_summary(con):
    print("Creating game_summary table...")
    con.execute("DROP TABLE IF EXISTS game_summary")
    con.execute("""
        CREATE TABLE game_summary AS
        SELECT
            game_id,
            season,
            week,
            season_type,
            posteam,
            defteam,
            COUNT(*) AS total_plays,
            SUM("pass") AS pass_plays,
            SUM(rush) AS rush_plays,
            ROUND(AVG("pass"), 3) AS pass_rate,
            ROUND(SUM(epa), 2) AS total_epa,
            ROUND(AVG(epa), 4) AS epa_per_play,
            ROUND(AVG(CASE WHEN "pass" = 1 THEN epa END), 4) AS pass_epa,
            ROUND(AVG(CASE WHEN rush = 1 THEN epa END), 4) AS rush_epa,
            ROUND(AVG(success), 3) AS success_rate,
            ROUND(AVG(CASE WHEN "pass" = 1 THEN success END), 3) AS pass_success_rate,
            ROUND(AVG(CASE WHEN rush = 1 THEN success END), 3) AS rush_success_rate,
            MAX(coach) AS coach
        FROM analytical_plays
        GROUP BY game_id, season, week, season_type, posteam, defteam
    """)

    count = con.execute("SELECT COUNT(*) FROM game_summary").fetchone()[0]
    print(f"  {count:,} team-games")


def _create_situation_epa(con):
    print("Creating situation_epa table (per-season)...")
    con.execute("DROP TABLE IF EXISTS situation_epa")
    con.execute("""
        CREATE TABLE situation_epa AS
        SELECT
            season,
            down,
            distance_bucket,
            field_zone,
            score_bucket,
            half,

            COUNT(*) AS total_plays,
            SUM("pass") AS pass_plays,
            SUM(rush) AS rush_plays,

            ROUND(AVG(CASE WHEN "pass" = 1 THEN epa END), 4) AS pass_epa,
            ROUND(AVG(CASE WHEN rush = 1 THEN epa END), 4) AS rush_epa,
            ROUND(pass_epa - rush_epa, 4) AS epa_gap,
            CASE WHEN pass_epa > rush_epa THEN 'pass' ELSE 'rush' END AS optimal_call

        FROM analytical_plays
        GROUP BY season, down, distance_bucket, field_zone, score_bucket, half
        HAVING pass_plays >= 10 AND rush_plays >= 10
    """)

    count = con.execute("SELECT COUNT(*) FROM situation_epa").fetchone()[0]
    print(f"  {count:,} situation buckets")


def _create_baseline(con):
    print("Creating baseline table (pooled multi-year)...")
    con.execute("DROP TABLE IF EXISTS baseline")
    con.execute("""
        CREATE TABLE baseline AS
        SELECT
            down,
            distance_bucket,
            field_zone,
            score_bucket,
            half,

            COUNT(*) AS total_plays,
            SUM("pass") AS pass_plays,
            SUM(rush) AS rush_plays,

            ROUND(AVG(CASE WHEN "pass" = 1 THEN epa END), 4) AS pass_epa,
            ROUND(AVG(CASE WHEN rush = 1 THEN epa END), 4) AS rush_epa,
            ROUND(pass_epa - rush_epa, 4) AS epa_gap,
            CASE WHEN pass_epa > rush_epa THEN 'pass' ELSE 'rush' END AS optimal_call

        FROM analytical_plays
        GROUP BY down, distance_bucket, field_zone, score_bucket, half
        HAVING pass_plays >= 30 AND rush_plays >= 30
    """)

    count = con.execute("SELECT COUNT(*) FROM baseline").fetchone()[0]
    print(f"  {count:,} baseline buckets")


def _verify(con):
    print("\nVerification:")

    tables = con.execute("""
        SELECT table_name, estimated_size
        FROM duckdb_tables()
        WHERE table_name IN ('analytical_plays', 'game_summary', 'situation_epa', 'baseline')
        ORDER BY table_name
    """).fetchdf()
    print(tables.to_string(index=False))

    latest = con.execute("SELECT MAX(season) FROM analytical_plays").fetchone()[0]

    print(f"\nSituation EPA sample ({latest}, 1st down, long distance, tied, first half):")
    sample = con.execute("""
        SELECT field_zone, pass_epa, rush_epa, epa_gap, optimal_call,
               pass_plays, rush_plays
        FROM situation_epa
        WHERE season = ?
          AND down = 1
          AND distance_bucket = 'long'
          AND score_bucket = 'tied'
          AND half = 'first_half'
        ORDER BY field_zone
    """, [latest]).fetchdf()
    print(sample.to_string(index=False))

    print("\nBaseline optimal call distribution (pooled all years):")
    dist = con.execute("""
        SELECT optimal_call, COUNT(*) as buckets,
               ROUND(AVG(ABS(epa_gap)), 4) as avg_epa_gap
        FROM baseline
        GROUP BY optimal_call
    """).fetchdf()
    print(dist.to_string(index=False))


if __name__ == "__main__":
    build_foundation()
