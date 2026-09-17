import duckdb
import os
import sys
import tempfile
import time

import requests

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "nfl_pbp.duckdb")
PARQUET_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "parquet")
PBP_URL = "https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_{season}.parquet"

DEFAULT_SEASONS = range(2020, 2026)
VALID_SEASON_RANGE = range(1999, 2030)


def _setup_ssl():
    try:
        requests.head("https://github.com", timeout=5)
    except requests.exceptions.SSLError:
        import truststore
        truststore.inject_into_ssl()


def download_parquet(season):
    path = os.path.join(PARQUET_DIR, f"play_by_play_{season}.parquet")
    url = PBP_URL.format(season=season)

    resp = requests.get(url, stream=True, timeout=120)
    resp.raise_for_status()

    tmp_fd, tmp_path = tempfile.mkstemp(dir=PARQUET_DIR, suffix=".parquet.tmp")
    try:
        size = 0
        with os.fdopen(tmp_fd, "wb") as f:
            for chunk in resp.iter_content(chunk_size=8192):
                f.write(chunk)
                size += len(chunk)
        os.replace(tmp_path, path)
    except Exception:
        os.unlink(tmp_path)
        raise

    return path, size


def rebuild(seasons=None):
    seasons = list(seasons or DEFAULT_SEASONS)
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    os.makedirs(PARQUET_DIR, exist_ok=True)

    _setup_ssl()

    print(f"\nDownloading {len(seasons)} seasons...")
    start = time.time()

    parquet_paths = []
    for i, season in enumerate(seasons):
        print(f"  [{i+1}/{len(seasons)}] {season}...", end=" ", flush=True)
        path, size = download_parquet(season)
        print(f"{size / (1024*1024):.1f} MB")
        parquet_paths.append(path)

    dl_time = time.time() - start
    print(f"Downloads complete in {dl_time:.1f}s\n")

    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)

    print("Loading into DuckDB...")
    con = duckdb.connect(DB_PATH)
    try:
        con.execute(
            "CREATE TABLE pbp AS SELECT * FROM read_parquet(?)",
            [parquet_paths],
        )

        total = con.execute("SELECT COUNT(*) FROM pbp").fetchone()[0]
        print(f"  Loaded {total:,} plays")

        print("Creating indexes...")
        con.execute("CREATE INDEX idx_season ON pbp(season)")
        con.execute("CREATE INDEX idx_game_id ON pbp(game_id)")
        con.execute("CREATE INDEX idx_posteam ON pbp(posteam)")

        db_size = os.path.getsize(DB_PATH) / (1024 * 1024)
        elapsed = time.time() - start
        seasons_loaded = con.execute(
            "SELECT DISTINCT season FROM pbp ORDER BY season"
        ).fetchall()

        print(f"\n{'='*50}")
        print(f"Database ready: {DB_PATH}")
        print(f"Seasons: {[s[0] for s in seasons_loaded]}")
        print(f"Total plays: {total:,}")
        print(f"File size: {db_size:.1f} MB")
        print(f"Time: {elapsed:.1f}s")
        print(f"{'='*50}")

        sanity_check(con, seasons_loaded[-1][0])
    finally:
        con.close()


def sanity_check(con, latest_season):
    print("\nSanity checks:")

    result = con.execute("""
        SELECT season, COUNT(*) as plays,
               COUNT(DISTINCT game_id) as games,
               ROUND(AVG(CASE WHEN pass = 1 THEN 1.0 ELSE 0.0 END), 3) as pass_rate
        FROM pbp
        WHERE rush = 1 OR pass = 1
        GROUP BY season
        ORDER BY season
    """).fetchdf()
    print(result.to_string(index=False))

    print(f"\nEPA spot check ({latest_season} top 5 passers by mean EPA):")
    top_passers = con.execute("""
        SELECT passer, COUNT(*) as attempts,
               ROUND(AVG(epa), 3) as mean_epa
        FROM pbp
        WHERE pass = 1 AND epa IS NOT NULL AND season = ?
          AND passer IS NOT NULL
        GROUP BY passer
        HAVING COUNT(*) > 200
        ORDER BY mean_epa DESC
        LIMIT 5
    """, [latest_season]).fetchdf()
    print(top_passers.to_string(index=False))


if __name__ == "__main__":
    if len(sys.argv) > 1:
        try:
            seasons = [int(s) for s in sys.argv[1:]]
        except ValueError:
            print("ERROR: Season arguments must be integers (e.g., 2020 2021 2022)", file=sys.stderr)
            sys.exit(1)
        invalid = [s for s in seasons if s not in VALID_SEASON_RANGE]
        if invalid:
            print(f"ERROR: Seasons out of range (1999-2029): {invalid}", file=sys.stderr)
            sys.exit(1)
    else:
        seasons = list(DEFAULT_SEASONS)
    rebuild(seasons)
