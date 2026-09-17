"use client";

import type { TeamGame } from "@/lib/data";

interface TeamGameTableProps {
  games: TeamGame[];
}

function dqsColor(dqs: number): string {
  if (dqs >= 0.65) return "text-green-400";
  if (dqs >= 0.5) return "text-yellow-400";
  return "text-red-400";
}

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

const columns = [
  { key: "week" as const, label: "Week" },
  { key: "opponent" as const, label: "Opponent" },
  { key: "dqs" as const, label: "DQS" },
  { key: "epa_left" as const, label: "EPA Left" },
  { key: "pass_rate" as const, label: "Pass Rate" },
  { key: "epa_per_play" as const, label: "EPA/Play" },
];

export default function TeamGameTable({ games }: TeamGameTableProps) {
  const sorted = [...games].sort((a, b) => a.week - b.week);

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-800 bg-gray-900 text-left text-xs uppercase tracking-wider text-gray-400">
            {columns.map((col) => (
              <th key={col.key} className="px-4 py-3">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((game, i) => (
            <tr
              key={game.game_id}
              className={`border-b border-gray-800/50 transition-colors hover:bg-gray-800 ${
                i % 2 === 0 ? "bg-gray-900" : "bg-gray-950"
              }`}
            >
              <td className="px-4 py-3">{game.week}</td>
              <td className="px-4 py-3 font-medium">{game.opponent}</td>
              <td className={`px-4 py-3 font-medium ${dqsColor(game.dqs)}`}>
                {pct(game.dqs)}
              </td>
              <td className="px-4 py-3">{game.epa_left.toFixed(2)}</td>
              <td className="px-4 py-3">{pct(game.pass_rate)}</td>
              <td className="px-4 py-3">{game.epa_per_play.toFixed(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
