"use client";

import { useMemo } from "react";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import type { EvolutionSeason } from "@/lib/data";

const BLUE = "#60a5fa";
const ORANGE = "#f97316";
const GRID = "#1f2937";
const TEXT = "#9ca3af";

const ANNOTATIONS: { season: number; label: string }[] = [
  { season: 2004, label: "Illegal contact emphasis" },
  { season: 2011, label: "Lockout season" },
  { season: 2018, label: "Roughing the passer" },
];

function pctFormatter(v: number) {
  return `${Math.round(v)}%`;
}

function epaFormatter(v: number) {
  return v.toFixed(3);
}

interface Props {
  data: EvolutionSeason[];
}

export default function EvolutionChart({ data }: Props) {
  const areaData = useMemo(
    () =>
      data.map((d) => ({
        season: d.season,
        pass_pct: +(d.pass_rate * 100).toFixed(1),
      })),
    [data]
  );

  return (
    <div className="space-y-12">
      <section>
        <h3 className="mb-4 text-lg font-semibold text-gray-200">
          Run / Pass Split (1999 &ndash; 2025)
        </h3>
        <ResponsiveContainer width="100%" height={320}>
          <AreaChart data={areaData} margin={{ top: 24, right: 24, bottom: 8, left: 12 }}>
            <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
            <XAxis
              dataKey="season"
              tick={{ fill: TEXT, fontSize: 12 }}
              tickLine={{ stroke: GRID }}
              axisLine={{ stroke: GRID }}
            />
            <YAxis
              tickFormatter={pctFormatter}
              domain={[50, 70]}
              tick={{ fill: TEXT, fontSize: 12 }}
              tickLine={{ stroke: GRID }}
              axisLine={{ stroke: GRID }}
              label={{
                value: "Pass %",
                angle: -90,
                position: "insideLeft",
                fill: TEXT,
                fontSize: 12,
                offset: 0,
              }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#111827",
                border: "1px solid #374151",
                borderRadius: 6,
              }}
              labelStyle={{ color: "#e5e7eb" }}
              formatter={(value) => [
                `Pass: ${value}% / Rush: ${(100 - (value as number)).toFixed(1)}%`,
                "Split",
              ]}
            />
            {ANNOTATIONS.map((a) => (
              <ReferenceLine
                key={a.season}
                x={a.season}
                stroke="#6b7280"
                strokeDasharray="4 4"
                label={{
                  value: a.label,
                  position: "insideTopRight",
                  fill: "#9ca3af",
                  fontSize: 11,
                  offset: 10,
                }}
              />
            ))}
            <Area
              type="monotone"
              dataKey="pass_pct"
              stroke={BLUE}
              strokeWidth={2}
              fill={BLUE}
              fillOpacity={0.25}
              dot={false}
              activeDot={{ r: 4, fill: BLUE }}
              baseValue={50}
            />
          </AreaChart>
        </ResponsiveContainer>
        <div className="mt-2 flex justify-center gap-6 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-blue-400/40" />
            Above 50% = pass-heavy
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm border border-gray-800" />
            Below 50% = rush-heavy
          </span>
        </div>
      </section>

      <section>
        <h3 className="mb-4 text-lg font-semibold text-gray-200">
          EPA by Play Type
        </h3>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data} margin={{ top: 8, right: 24, bottom: 8, left: 12 }}>
            <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
            <XAxis
              dataKey="season"
              tick={{ fill: TEXT, fontSize: 12 }}
              tickLine={{ stroke: GRID }}
              axisLine={{ stroke: GRID }}
            />
            <YAxis
              tickFormatter={epaFormatter}
              domain={[
                (min: number) => Math.min(min, 0),
                (max: number) => Math.max(max, 0),
              ]}
              tick={{ fill: TEXT, fontSize: 12 }}
              tickLine={{ stroke: GRID }}
              axisLine={{ stroke: GRID }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#111827",
                border: "1px solid #374151",
                borderRadius: 6,
              }}
              labelStyle={{ color: "#e5e7eb" }}
              formatter={(value, name) => [
                epaFormatter(value as number),
                name === "pass_epa" ? "Pass EPA" : "Rush EPA",
              ]}
            />
            <Legend
              formatter={(value: string) =>
                value === "pass_epa" ? "Pass EPA" : "Rush EPA"
              }
              wrapperStyle={{ color: TEXT }}
            />
            <ReferenceLine y={0} stroke="#4b5563" strokeDasharray="3 3" />
            <Line
              type="monotone"
              dataKey="pass_epa"
              stroke={BLUE}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: BLUE }}
            />
            <Line
              type="monotone"
              dataKey="rush_epa"
              stroke={ORANGE}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: ORANGE }}
            />
          </LineChart>
        </ResponsiveContainer>
      </section>
    </div>
  );
}
