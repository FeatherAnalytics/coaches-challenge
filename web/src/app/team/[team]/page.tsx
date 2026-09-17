import type { Meta, TeamGame, TeamRanking } from "@/lib/data";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import Link from "next/link";
import TeamDetail from "@/components/TeamDetail";

export function generateStaticParams() {
  const meta: Meta = JSON.parse(
    readFileSync(join(process.cwd(), "public/data/meta.json"), "utf-8")
  );
  return meta.teams.map((team) => ({ team }));
}

interface TeamPageProps {
  params: Promise<{ team: string }>;
}

export default async function TeamPage({ params }: TeamPageProps) {
  const { team } = await params;
  const dataDir = join(process.cwd(), "public/data");

  const meta: Meta = JSON.parse(
    readFileSync(join(dataDir, "meta.json"), "utf-8")
  );

  const latestSeason = meta.ranking_seasons[meta.ranking_seasons.length - 1];

  // Load team games for latest season
  const gamesPath = join(dataDir, `team_games/${team}_${latestSeason}.json`);
  const games: TeamGame[] = existsSync(gamesPath)
    ? JSON.parse(readFileSync(gamesPath, "utf-8"))
    : [];

  // Load rankings for latest season to get team summary
  const rankingsPath = join(dataDir, `rankings_${latestSeason}.json`);
  const rankings: TeamRanking[] = existsSync(rankingsPath)
    ? JSON.parse(readFileSync(rankingsPath, "utf-8"))
    : [];
  const teamRanking = rankings.find((r) => r.team === team) ?? null;

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 space-y-8">
      <Link
        href="/"
        className="inline-flex items-center text-sm text-gray-400 hover:text-gray-200 transition-colors"
      >
        &larr; Rankings
      </Link>

      <TeamDetail
        team={team}
        initialSeason={latestSeason}
        allSeasons={meta.ranking_seasons}
        initialGames={games}
        initialRanking={teamRanking}
      />
    </div>
  );
}
