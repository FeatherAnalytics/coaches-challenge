"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import type { TeamRanking } from "@/lib/data";
import { TEAM_COLORS } from "@/lib/team-colors";
import { BASE_PATH } from "@/lib/config";

type SortKey =
  | "rank"
  | "team"
  | "coach"
  | "dqs"
  | "epa_per_game"
  | "stubbornness"
  | "pass_rate"
  | "win_pct"
  | "winnable_rate";

interface RankingsTableProps {
  rankings: TeamRanking[];
}

const columns: { key: SortKey; label: string }[] = [
  { key: "rank", label: "Rank" },
  { key: "team", label: "Team" },
  { key: "coach", label: "Coach" },
  { key: "dqs", label: "DQS" },
  { key: "epa_per_game", label: "EPA Lost/Game" },
  { key: "stubbornness", label: "Stubbornness" },
  { key: "pass_rate", label: "Pass Rate" },
  { key: "win_pct", label: "Win Rate" },
  { key: "winnable_rate", label: "Winnable Rate" },
];

function formatValue(key: SortKey, value: number | string): string {
  if (typeof value === "string") return value;
  switch (key) {
    case "dqs":
    case "stubbornness":
    case "pass_rate":
    case "win_pct":
    case "winnable_rate":
      return `${(value * 100).toFixed(1)}%`;
    case "epa_per_game":
      return value.toFixed(2);
    default:
      return String(value);
  }
}

export default function RankingsTable({ rankings }: RankingsTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("dqs");
  const [sortAsc, setSortAsc] = useState(false);

  const sorted = useMemo(() => {
    const copy = [...rankings];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === "string" && typeof bv === "string") {
        return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortAsc
        ? (av as number) - (bv as number)
        : (bv as number) - (av as number);
    });
    return copy;
  }, [rankings, sortKey, sortAsc]);

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      // Default descending for numeric, ascending for team name
      setSortAsc(key === "team" || key === "coach" || key === "rank");
    }
  }

  function sortIndicator(key: SortKey) {
    if (key !== sortKey) return null;
    return sortAsc ? " ▲" : " ▼";
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-800 bg-gray-900 text-left text-xs uppercase tracking-wider text-gray-400">
            {columns.map((col) => (
              <th
                key={col.key}
                onClick={() => handleSort(col.key)}
                className="cursor-pointer px-4 py-3 select-none hover:text-gray-200"
              >
                {col.label}
                {sortIndicator(col.key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row, i) => (
            <tr
              key={row.team}
              className="border-b border-gray-800/50 transition-colors hover:brightness-125"
              style={{ backgroundColor: `${TEAM_COLORS[row.team] || "#111827"}30` }}
            >
              {columns.map((col) => (
                <td key={col.key} className="px-4 py-3">
                  {col.key === "team" ? (
                    <Link
                      href={`${BASE_PATH}/team/${row.team}`}
                      className="font-medium text-blue-400 hover:text-blue-300 hover:underline"
                    >
                      {row.team}
                    </Link>
                  ) : (
                    formatValue(col.key, row[col.key])
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
