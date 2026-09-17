"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import type { TeamGame } from "@/lib/data";

const TEAL = "#2dd4bf";
const GRID = "#1f2937";
const TEXT = "#9ca3af";

interface TeamTrendProps {
  games: TeamGame[];
}

export default function TeamTrend({ games }: TeamTrendProps) {
  const data = games.map((g) => ({
    week: g.week,
    dqs: +(g.dqs * 100).toFixed(1),
    opponent: g.opponent,
    epa_left: g.epa_left,
  }));

  const avgDqs = +(
    data.reduce((sum, d) => sum + d.dqs, 0) / data.length
  ).toFixed(1);

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
      <h3 className="mb-4 text-sm font-medium uppercase tracking-wider text-gray-400">
        Weekly DQS Trend
      </h3>
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={data} margin={{ top: 8, right: 24, bottom: 8, left: 12 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
          <XAxis
            dataKey="week"
            tick={{ fill: TEXT, fontSize: 12 }}
            tickLine={{ stroke: GRID }}
            axisLine={{ stroke: GRID }}
            label={{
              value: "Week",
              position: "insideBottom",
              offset: -4,
              style: { fill: TEXT, fontSize: 12 },
            }}
          />
          <YAxis
            tickFormatter={(v: number) => `${v}%`}
            domain={["auto", "auto"]}
            tick={{ fill: TEXT, fontSize: 12 }}
            tickLine={{ stroke: GRID }}
            axisLine={{ stroke: GRID }}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const game = data.find((d) => d.week === label);
              return (
                <div className="rounded-md border border-gray-700 bg-gray-900 px-3 py-2 text-sm">
                  <p className="font-medium text-gray-200">
                    Week {label} vs {game?.opponent}
                  </p>
                  <p className="text-teal-400">DQS: {payload[0].value}%</p>
                  <p className="text-gray-400">
                    EPA Left: {game?.epa_left.toFixed(2)}
                  </p>
                </div>
              );
            }}
          />
          <ReferenceLine
            y={avgDqs}
            stroke="#6b7280"
            strokeDasharray="4 4"
            label={{
              value: `Avg ${avgDqs}%`,
              position: "right",
              fill: "#9ca3af",
              fontSize: 11,
            }}
          />
          <Line
            type="monotone"
            dataKey="dqs"
            stroke={TEAL}
            strokeWidth={2}
            dot={{ r: 3, fill: TEAL }}
            activeDot={{ r: 5, fill: TEAL }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
