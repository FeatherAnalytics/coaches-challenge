"use client";

import { useMemo } from "react";
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Label,
  Cell,
  LabelList,
} from "recharts";
import type { TeamRanking } from "@/lib/data";
import { TEAM_COLORS } from "@/lib/team-colors";

export type MetricKey = "dqs" | "epa_per_game" | "stubbornness" | "pass_rate" | "win_pct" | "winnable_rate";

export const METRIC_OPTIONS: { key: MetricKey; label: string; pct: boolean }[] = [
  { key: "dqs", label: "DQS", pct: true },
  { key: "epa_per_game", label: "EPA Lost/Game", pct: false },
  { key: "stubbornness", label: "Stubbornness", pct: true },
  { key: "pass_rate", label: "Pass Rate", pct: true },
  { key: "win_pct", label: "Win Rate", pct: true },
  { key: "winnable_rate", label: "Winnable Rate", pct: true },
];

function linearRegression(points: { x: number; y: number }[]) {
  const n = points.length;
  if (n < 2) return { slope: 0, intercept: 0, r2: 0 };
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumX2 = points.reduce((s, p) => s + p.x * p.x, 0);
  const denom = n * sumX2 - sumX * sumX;
  if (denom === 0) return { slope: 0, intercept: sumY / n, r2: 0 };
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  const meanY = sumY / n;
  const ssTot = points.reduce((s, p) => s + (p.y - meanY) ** 2, 0);
  const ssRes = points.reduce((s, p) => s + (p.y - (slope * p.x + intercept)) ** 2, 0);
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
  return { slope, intercept, r2 };
}

function getValue(r: TeamRanking, key: MetricKey): number {
  return r[key] as number;
}

function formatVal(v: number, pct: boolean): string {
  return pct ? `${(v * 100).toFixed(1)}%` : v.toFixed(2);
}

interface Props {
  rankings: TeamRanking[];
  xKey: MetricKey;
  yKey: MetricKey;
  onXChange: (key: MetricKey) => void;
  onYChange: (key: MetricKey) => void;
}

export default function ConfigurableScatter({ rankings, xKey, yKey, onXChange, onYChange }: Props) {
  const xMeta = METRIC_OPTIONS.find((m) => m.key === xKey)!;
  const yMeta = METRIC_OPTIONS.find((m) => m.key === yKey)!;

  const data = useMemo(
    () =>
      rankings.map((r) => ({
        team: r.team,
        x: xMeta.pct ? +(getValue(r, xKey) * 100).toFixed(1) : +getValue(r, xKey).toFixed(2),
        y: yMeta.pct ? +(getValue(r, yKey) * 100).toFixed(1) : +getValue(r, yKey).toFixed(2),
      })),
    [rankings, xKey, yKey, xMeta.pct, yMeta.pct]
  );

  const xValues = data.map((d) => d.x);
  const yValues = data.map((d) => d.y);
  const pad = (vals: number[], pct: boolean) => {
    const p = pct ? 3 : 0.5;
    return [+(Math.min(...vals) - p).toFixed(1), +(Math.max(...vals) + p).toFixed(1)] as [number, number];
  };
  const xDomain = pad(xValues, xMeta.pct);
  const yDomain = pad(yValues, yMeta.pct);

  const regression = useMemo(() => {
    return linearRegression(data.map((d) => ({ x: d.x, y: d.y })));
  }, [data]);

  const trendLine = useMemo(() => {
    return [
      { x: xDomain[0], y: +(regression.slope * xDomain[0] + regression.intercept).toFixed(2) },
      { x: xDomain[1], y: +(regression.slope * xDomain[1] + regression.intercept).toFixed(2) },
    ];
  }, [regression, xDomain]);

  const fmtTick = (pct: boolean) => (v: number) => pct ? `${v}%` : `${v}`;

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <span>X:</span>
          <select
            value={xKey}
            onChange={(e) => onXChange(e.target.value as MetricKey)}
            className="rounded border border-gray-700 bg-gray-800 px-2 py-1 text-sm text-gray-100"
          >
            {METRIC_OPTIONS.map((m) => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <span>Y:</span>
          <select
            value={yKey}
            onChange={(e) => onYChange(e.target.value as MetricKey)}
            className="rounded border border-gray-700 bg-gray-800 px-2 py-1 text-sm text-gray-100"
          >
            {METRIC_OPTIONS.map((m) => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
          </select>
        </div>
        <span className="ml-auto text-xs text-gray-500 font-mono">
          R² = {regression.r2.toFixed(3)}
        </span>
      </div>
      <ResponsiveContainer width="100%" height={480}>
        <ScatterChart margin={{ top: 20, right: 30, bottom: 20, left: 20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
          <XAxis
            type="number"
            dataKey="x"
            name={xMeta.label}
            tickFormatter={fmtTick(xMeta.pct)}
            domain={xDomain}
            tick={{ fill: "#9CA3AF", fontSize: 12 }}
            axisLine={{ stroke: "#4B5563" }}
            tickLine={{ stroke: "#4B5563" }}
          >
            <Label value={xMeta.label} position="bottom" offset={0} style={{ fill: "#9CA3AF", fontSize: 12 }} />
          </XAxis>
          <YAxis
            type="number"
            dataKey="y"
            name={yMeta.label}
            tickFormatter={fmtTick(yMeta.pct)}
            domain={yDomain}
            tick={{ fill: "#9CA3AF", fontSize: 12 }}
            axisLine={{ stroke: "#4B5563" }}
            tickLine={{ stroke: "#4B5563" }}
          >
            <Label value={yMeta.label} angle={-90} position="left" offset={0} style={{ fill: "#9CA3AF", fontSize: 12 }} />
          </YAxis>
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={({ payload }) => {
              if (!payload?.length) return null;
              const d = payload[0].payload as { team: string; x: number; y: number };
              return (
                <div className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-gray-100">
                  <div className="font-semibold mb-1">{d.team}</div>
                  <div>{xMeta.label}: {xMeta.pct ? `${d.x}%` : d.x}</div>
                  <div>{yMeta.label}: {yMeta.pct ? `${d.y}%` : d.y}</div>
                </div>
              );
            }}
          />
          <Scatter data={trendLine} fill="none" line={{ stroke: "#6B7280", strokeDasharray: "6 4", strokeWidth: 1.5 }} legendType="none" isAnimationActive={false} />
          <Scatter data={data} fill="#60A5FA">
            {data.map((entry) => (
              <Cell key={entry.team} fill={TEAM_COLORS[entry.team] || "#60A5FA"} stroke="#ffffff" strokeWidth={1.5} />
            ))}
            <LabelList dataKey="team" position="top" style={{ fill: "#D1D5DB", fontSize: 10 }} />
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
