import argparse
import json
import os
import sys

import duckdb
import pandas  # required by duckdb.fetchdf()

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "nfl_pbp.duckdb")

TRIVIAL_GAP = 0.02
HIGH_CONFIDENCE = 0.1
ORDINALS = {1: "1st", 2: "2nd", 3: "3rd", 4: "4th"}

CORE_JOIN_SQL = """
    SELECT
        a.game_id,
        a.play_id,
        a.season,
        a.week,
        a.posteam,
        a.defteam,
        a.down,
        a.ydstogo,
        a.yardline_100,
        a.score_differential,
        a.distance_bucket,
        a.field_zone,
        a.score_bucket,
        a.half,
        a.epa,
        a.wpa,
        a.yards_gained,
        a.passer,
        a.rusher,
        a.receiver,
        CASE WHEN a."pass" = 1 THEN 'pass' ELSE 'rush' END AS actual_call,
        b.optimal_call,
        b.epa_gap,
        ABS(b.epa_gap) AS gap_magnitude,
        (CASE WHEN a."pass" = 1 THEN 'pass' ELSE 'rush' END) = b.optimal_call AS is_optimal
    FROM analytical_plays a
    JOIN baseline b
        ON a.down = b.down
        AND a.distance_bucket = b.distance_bucket
        AND a.field_zone = b.field_zone
        AND a.score_bucket = b.score_bucket
        AND a.half = b.half
"""


def _build_where(game_id=None, season=None, week=None, prefix=""):
    conditions = []
    params = []
    p = f"{prefix}." if prefix else ""

    if game_id is not None:
        conditions.append(f"{p}game_id = ?")
        params.append(game_id)
    if season is not None:
        conditions.append(f"{p}season = ?")
        params.append(season)
    if week is not None:
        conditions.append(f"{p}week = ?")
        params.append(week)

    where = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    return where, params


def get_scored_plays(con, game_id=None, season=None, week=None):
    where, params = _build_where(game_id, season, week, prefix="a")
    return con.execute(f"{CORE_JOIN_SQL} {where}", params).fetchdf()


def get_total_plays(con, game_id=None, season=None, week=None):
    where, params = _build_where(game_id, season, week)
    return con.execute(
        f"SELECT game_id, posteam, COUNT(*) as total FROM analytical_plays {where} GROUP BY game_id, posteam",
        params,
    ).fetchall()


def compute_dqs(df):
    if df.empty:
        return None
    scored = df.copy()
    scored["scored_optimal"] = scored["is_optimal"] | (scored["gap_magnitude"] < TRIVIAL_GAP)
    weights = scored["gap_magnitude"]
    total_weight = weights.sum()
    if total_weight == 0:
        return None
    return float((scored["scored_optimal"] * weights).sum() / total_weight)


def compute_epa_left(df):
    if df.empty:
        return 0.0
    wrong = df[(~df["is_optimal"]) & (df["gap_magnitude"] >= TRIVIAL_GAP)]
    return float(wrong["gap_magnitude"].sum())


def compute_stubbornness(df):
    if df.empty:
        return None
    high_conf = df[df["gap_magnitude"] > HIGH_CONFIDENCE]
    if high_conf.empty:
        return None
    wrong = high_conf[~high_conf["is_optimal"]]
    return float(len(wrong) / len(high_conf))


def compute_situation_breakdown(df):
    breakdowns = {}
    for col in ["down", "score_bucket", "half"]:
        breakdowns[col] = {}
        for val, group in df.groupby(col):
            dqs = compute_dqs(group)
            if dqs is not None:
                key = int(val) if col == "down" else str(val)
                breakdowns[col][key] = round(dqs, 3)
    return breakdowns


def compute_worst_decisions(df, n=5):
    wrong = df[~df["is_optimal"]].copy()
    if wrong.empty:
        return []
    top = wrong.nlargest(n, "gap_magnitude")
    results = []
    for _, row in top.iterrows():
        raw_player = row["passer"] if row["actual_call"] == "pass" else row["rusher"]
        player = "" if pandas.isna(raw_player) else str(raw_player)
        results.append({
            "play_id": int(row["play_id"]),
            "down": int(row["down"]),
            "ydstogo": int(row["ydstogo"]),
            "field_zone": row["field_zone"],
            "score_bucket": row["score_bucket"],
            "half": row["half"],
            "actual_call": row["actual_call"],
            "optimal_call": row["optimal_call"],
            "gap": round(float(row["gap_magnitude"]), 3),
            "epa": round(float(row["epa"]), 3),
            "yards": int(row["yards_gained"]),
            "player": player,
        })
    return results


def score_team(df):
    dqs = compute_dqs(df)
    stub = compute_stubbornness(df)
    epa_left = compute_epa_left(df)
    n = len(df)
    return {
        "dqs": round(dqs, 3) if dqs is not None else None,
        "epa_left_on_table": round(epa_left, 2),
        "epa_left_per_play": round(epa_left / n, 4) if n > 0 else 0,
        "stubbornness": round(stub, 3) if stub is not None else None,
        "plays_scored": n,
        "situation_breakdown": compute_situation_breakdown(df),
        "worst_decisions": compute_worst_decisions(df),
    }


def score_games(con, game_id=None, season=None, week=None):
    df = get_scored_plays(con, game_id, season, week)
    if df.empty:
        return []

    totals = get_total_plays(con, game_id, season, week)
    total_map = {(r[0], r[1]): r[2] for r in totals}

    results = []
    for (gid, team), group in df.groupby(["game_id", "posteam"]):
        metrics = {
            **score_team(group),
            "game_id": gid,
            "season": int(group["season"].iloc[0]),
            "week": int(group["week"].iloc[0]),
            "team": team,
            "opponent": group["defteam"].iloc[0],
            "plays_total": total_map.get((gid, team), len(group)),
        }
        results.append(metrics)

    results.sort(key=lambda r: r.get("dqs") or 0, reverse=True)
    return results


def format_game_report(game_id, team_results):
    lines = [
        "=" * 60,
        f"GAME: {game_id}",
        "=" * 60,
    ]
    for r in team_results:
        lines.append("")
        lines.append(format_team_report(r))
    return "\n".join(lines)


def format_team_report(r):
    lines = [
        f"--- {r['team']} vs {r['opponent']} ---",
        f"Decision Quality Score:  {r['dqs']*100:.1f}%" if r["dqs"] else "Decision Quality Score:  N/A",
        f"EPA Left on Table:      {r['epa_left_on_table']:.2f} total ({r['epa_left_per_play']:.4f}/play)",
        f"Stubbornness Index:     {r['stubbornness']*100:.1f}%" if r["stubbornness"] is not None else "Stubbornness Index:     N/A",
        f"Plays Scored:           {r['plays_scored']} / {r['plays_total']} ({r['plays_total'] - r['plays_scored']} unmatched)",
    ]

    bd = r["situation_breakdown"]
    if bd.get("down"):
        down_parts = [f"{ORDINALS.get(d, f'{d}th')}: {v*100:.0f}%" for d, v in sorted(bd["down"].items())]
        lines.append(f"\nBy Down:  {' | '.join(down_parts)}")

    if bd.get("half"):
        half_parts = [f"{h}: {v*100:.0f}%" for h, v in sorted(bd["half"].items())]
        lines.append(f"By Half:  {' | '.join(half_parts)}")

    worst = r.get("worst_decisions", [])
    if worst:
        lines.append(f"\nWorst Decisions:")
        for i, w in enumerate(worst):
            lines.append(
                f"  #{i+1}  {w['down']}&{w['ydstogo']} {w['field_zone']} {w['score_bucket']} {w['half']}"
                f" | Called {w['actual_call']}, optimal {w['optimal_call']}"
                f" | Gap: {w['gap']:.3f} | Result: {w['yards']}yds, {w['epa']:.3f} EPA"
                f" | {w['player']}"
            )

    return "\n".join(lines)


def format_season_summary(results):
    lines = [
        "=" * 85,
        "SEASON COACHING RANKINGS",
        "=" * 85,
        f"{'Rank':<5} {'Team':<5} {'DQS':>6} {'EPA/Game':>9} {'EPA/Play':>9} {'Stubborn':>9} {'Games':>6}",
        "-" * 85,
    ]

    team_agg = {}
    for r in results:
        t = r["team"]
        if t not in team_agg:
            team_agg[t] = {"dqs_vals": [], "epa_left_vals": [], "epa_per_play_vals": [], "stub_vals": [], "games": 0}
        if r["dqs"] is not None:
            team_agg[t]["dqs_vals"].append(r["dqs"])
        team_agg[t]["epa_left_vals"].append(r["epa_left_on_table"])
        team_agg[t]["epa_per_play_vals"].append(r["epa_left_per_play"])
        if r["stubbornness"] is not None:
            team_agg[t]["stub_vals"].append(r["stubbornness"])
        team_agg[t]["games"] += 1

    ranked = []
    for team, agg in team_agg.items():
        avg_dqs = sum(agg["dqs_vals"]) / len(agg["dqs_vals"]) if agg["dqs_vals"] else 0
        avg_epa_game = sum(agg["epa_left_vals"]) / len(agg["epa_left_vals"])
        avg_epa_play = sum(agg["epa_per_play_vals"]) / len(agg["epa_per_play_vals"])
        avg_stub = sum(agg["stub_vals"]) / len(agg["stub_vals"]) if agg["stub_vals"] else 0
        ranked.append((team, avg_dqs, avg_epa_game, avg_epa_play, avg_stub, agg["games"]))

    ranked.sort(key=lambda x: x[1], reverse=True)
    for i, (team, dqs, epa_game, epa_play, stub, games) in enumerate(ranked):
        lines.append(f"{i+1:<5} {team:<5} {dqs*100:>5.1f}% {epa_game:>9.2f} {epa_play:>9.4f} {stub*100:>8.1f}% {games:>6}")

    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Score coaching decisions against EPA-optimal baseline")
    parser.add_argument("game_id", nargs="?", help="Score a single game (e.g., 2024_01_ARI_BUF)")
    parser.add_argument("--season", type=int, help="Score all games in a season")
    parser.add_argument("--week", type=int, help="Filter to specific week (requires --season)")
    parser.add_argument("--json", action="store_true", dest="json_output", help="Output as JSON")
    args = parser.parse_args()

    if args.week and not args.season:
        parser.error("--week requires --season")
    if args.game_id and args.season:
        parser.error("provide game_id OR --season, not both")
    if not args.game_id and not args.season:
        parser.error("provide game_id or --season")

    if not os.path.exists(DB_PATH):
        print(f"ERROR: Database not found at {DB_PATH}. Run rebuild_db.py first.", file=sys.stderr)
        sys.exit(1)

    con = duckdb.connect(DB_PATH, read_only=True)
    try:
        results = score_games(con, game_id=args.game_id, season=args.season, week=args.week)
    finally:
        con.close()

    if not results:
        print("No plays found for the given criteria.", file=sys.stderr)
        sys.exit(1)

    if args.json_output:
        print(json.dumps(results, indent=2, default=str))
        return

    if args.game_id:
        print(format_game_report(args.game_id, results))
    elif args.season:
        print(format_season_summary(results))
        if args.week:
            games = {}
            for r in results:
                games.setdefault(r["game_id"], []).append(r)
            for gid, team_results in sorted(games.items()):
                print(f"\n{format_game_report(gid, team_results)}")


if __name__ == "__main__":
    main()
