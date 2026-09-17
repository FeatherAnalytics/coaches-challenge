import { promises as fs } from "fs";
import path from "path";
import EvolutionChart from "@/components/EvolutionChart";
import Rankings from "@/components/Rankings";
import type { EvolutionSeason, Meta } from "@/lib/data";

export default async function Home() {
  const dataDir = path.join(process.cwd(), "public", "data");
  const [evolutionRaw, metaRaw] = await Promise.all([
    fs.readFile(path.join(dataDir, "evolution.json"), "utf-8"),
    fs.readFile(path.join(dataDir, "meta.json"), "utf-8"),
  ]);
  const evolution: EvolutionSeason[] = JSON.parse(evolutionRaw);
  const meta: Meta = JSON.parse(metaRaw);

  const latestSeason = meta.ranking_seasons[meta.ranking_seasons.length - 1];

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 space-y-16">
      <section>
        <details className="rounded-lg border border-gray-800 bg-gray-900/50 px-5 py-3 mb-8">
          <summary className="cursor-pointer text-sm font-medium text-gray-300 select-none">
            Key Metrics
          </summary>
          <div className="mt-3 grid gap-x-8 gap-y-2 text-sm text-gray-400 sm:grid-cols-2">
            <div><span className="font-medium text-gray-200">Pass Rate</span> — fraction of plays that are pass attempts (includes sacks and scrambles)</div>
            <div><span className="font-medium text-gray-200">EPA</span> — Expected Points Added per play; measures how much a play improved scoring expectation</div>
            <div><span className="font-medium text-gray-200">DQS</span> — Decision Quality Score; weighted percentage of plays where the coach chose the EPA-optimal call (run or pass)</div>
            <div><span className="font-medium text-gray-200">EPA Left on Table</span> — total EPA gap on plays where the coach chose the non-optimal call</div>
            <div><span className="font-medium text-gray-200">Stubbornness</span> — how often the coach chose the inferior call when the EPA gap was large (&gt;0.1)</div>
            <div><span className="font-medium text-gray-200">Winnable Rate</span> — percentage of losses where the margin was less than the EPA left on the table that game</div>
            <div><span className="font-medium text-gray-200">Baseline</span> — pooled 1999–2025 historical EPA by game state (down, distance, field position, score, half)</div>
          </div>
        </details>
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight text-gray-100 mb-8">
          How the Game Has Changed
        </h2>
        <EvolutionChart data={evolution} />
      </section>

      <section>
        <Rankings initialSeason={latestSeason} allSeasons={meta.ranking_seasons} />
      </section>
    </div>
  );
}
