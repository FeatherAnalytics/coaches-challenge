"use client";

import { useState, useEffect } from "react";
import type { TeamGame, TeamRanking } from "@/lib/data";
import { BASE_PATH } from "@/lib/config";
import SeasonPicker from "./SeasonPicker";
import TeamTrend from "./TeamTrend";
import TeamGameTable from "./TeamGameTable";

interface TeamDetailProps {
  team: string;
  initialSeason: number;
  allSeasons: number[];
  initialGames: TeamGame[];
  initialRanking: TeamRanking | null;
}

function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
        {label}
      </p>
      <p className="mt-1 text-2xl font-bold text-gray-100">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-gray-500">{sub}</p>}
    </div>
  );
}

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

export default function TeamDetail({
  team,
  initialSeason,
  allSeasons,
  initialGames,
  initialRanking,
}: TeamDetailProps) {
  const [season, setSeason] = useState(initialSeason);
  const [games, setGames] = useState<TeamGame[]>(initialGames);
  const [ranking, setRanking] = useState<TeamRanking | null>(initialRanking);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (season === initialSeason) {
      setGames(initialGames);
      setRanking(initialRanking);
      return;
    }

    let cancelled = false;
    setLoading(true);

    Promise.all([
      fetch(`${BASE_PATH}/data/team_games/${team}_${season}.json`).then(
        (r) => (r.ok ? r.json() : [])
      ),
      fetch(`${BASE_PATH}/data/rankings_${season}.json`).then((r) =>
        r.ok ? r.json() : []
      ),
    ])
      .then(([gamesData, rankingsData]: [TeamGame[], TeamRanking[]]) => {
        if (cancelled) return;
        setGames(gamesData);
        setRanking(rankingsData.find((r) => r.team === team) ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [season, team, initialSeason, initialGames, initialRanking]);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100">
          {team} &mdash; {season} Season
        </h1>
        <SeasonPicker
          seasons={allSeasons}
          selected={season}
          onChange={setSeason}
        />
      </div>

      {loading ? (
        <div className="py-12 text-center text-gray-500">Loading...</div>
      ) : (
        <>
          {ranking && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <StatCard label="DQS" value={pct(ranking.dqs)} sub="Decision Quality Score" />
              <StatCard
                label="EPA / Game"
                value={ranking.epa_per_game.toFixed(2)}
                sub="Expected Points Added"
              />
              <StatCard
                label="Stubbornness"
                value={pct(ranking.stubbornness)}
                sub="Run rate when passing is better"
              />
              <StatCard
                label="Rank"
                value={`#${ranking.rank}`}
                sub={`of 32 teams`}
              />
            </div>
          )}

          {games.length > 0 && (
            <>
              <TeamTrend games={games} />
              <TeamGameTable games={games} />
            </>
          )}

          {games.length === 0 && !ranking && (
            <p className="py-8 text-center text-gray-500">
              No data available for {team} in {season}.
            </p>
          )}
        </>
      )}
    </div>
  );
}
