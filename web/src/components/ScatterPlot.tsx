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
  ReferenceLine,
  Label,
  Cell,
  LabelList,
} from "recharts";
import type { TeamRanking } from "@/lib/data";
import { TEAM_COLORS } from "@/lib/team-colors";

interface ScatterPlotProps {
  rankings: TeamRanking[];
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function linearRegression(points: { x: number; y: number }[]) {
  const n = points.length;
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumX2 = points.reduce((s, p) => s + p.x * p.x, 0);
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  const r2 = (() => {
    const meanY = sumY / n;
    const ssTot = points.reduce((s, p) => s + (p.y - meanY) ** 2, 0);
    const ssRes = points.reduce((s, p) => s + (p.y - (slope * p.x + intercept)) ** 2, 0);
    return 1 - ssRes / ssTot;
  })();
  return { slope, intercept, r2 };
}

export default function ScatterPlot({ rankings }: ScatterPlotProps) {
  const data = useMemo(
    () =>
      rankings.map((r) => ({
        team: r.team,
        stubbornness: +(r.stubbornness * 100).toFixed(1),
        dqs: +(r.dqs * 100).toFixed(1),
      })),
    [rankings]
  );

  const medianDqs = useMemo(
    () => +(median(data.map((d) => d.dqs)).toFixed(1)),
    [data]
  );
  const medianStub = useMemo(
    () => +(median(data.map((d) => d.stubbornness)).toFixed(1)),
    [data]
  );

  const dqsValues = data.map((d) => d.dqs);
  const stubValues = data.map((d) => d.stubbornness);
  const dqsDomain: [number, number] = [Math.floor(Math.min(...dqsValues) - 3), Math.ceil(Math.max(...dqsValues) + 3)];
  const stubDomain: [number, number] = [Math.floor(Math.min(...stubValues) - 3), Math.ceil(Math.max(...stubValues) + 3)];

  const regression = useMemo(() => {
    const points = data.map((d) => ({ x: d.stubbornness, y: d.dqs }));
    return linearRegression(points);
  }, [data]);

  const trendLine = useMemo(() => {
    const x1 = stubDomain[0];
    const x2 = stubDomain[1];
    return [
      { stubbornness: x1, dqs: +(regression.slope * x1 + regression.intercept).toFixed(1) },
      { stubbornness: x2, dqs: +(regression.slope * x2 + regression.intercept).toFixed(1) },
    ];
  }, [regression, stubDomain]);

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
      <div className="mb-4 flex items-baseline justify-between">
        <h3 className="text-sm font-medium uppercase tracking-wider text-gray-400">
          Decision Quality vs Stubbornness
        </h3>
        <span className="text-xs text-gray-500 font-mono">
          y = {regression.slope.toFixed(2)}x {regression.intercept >= 0 ? "+" : "−"} {Math.abs(regression.intercept).toFixed(1)} &nbsp; R² = {regression.r2.toFixed(3)}
        </span>
      </div>
      <ResponsiveContainer width="100%" height={480}>
        <ScatterChart margin={{ top: 20, right: 30, bottom: 20, left: 20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
          <XAxis
            type="number"
            dataKey="stubbornness"
            name="Stubbornness"
            tickFormatter={(v: number) => `${v}%`}
            domain={stubDomain}
            tick={{ fill: "#9CA3AF", fontSize: 12 }}
            axisLine={{ stroke: "#4B5563" }}
            tickLine={{ stroke: "#4B5563" }}
          >
            <Label
              value="Stubbornness (%)"
              position="bottom"
              offset={0}
              style={{ fill: "#9CA3AF", fontSize: 12 }}
            />
          </XAxis>
          <YAxis
            type="number"
            dataKey="dqs"
            name="DQS"
            tickFormatter={(v: number) => `${v}%`}
            domain={dqsDomain}
            tick={{ fill: "#9CA3AF", fontSize: 12 }}
            axisLine={{ stroke: "#4B5563" }}
            tickLine={{ stroke: "#4B5563" }}
          >
            <Label
              value="DQS (%)"
              angle={-90}
              position="left"
              offset={0}
              style={{ fill: "#9CA3AF", fontSize: 12 }}
            />
          </YAxis>
          <ReferenceLine
            x={medianStub}
            stroke="#6B7280"
            strokeDasharray="4 4"
          />
          <ReferenceLine
            y={medianDqs}
            stroke="#6B7280"
            strokeDasharray="4 4"
          />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={({ payload }) => {
              if (!payload?.length) return null;
              const d = payload[0].payload as { team: string; dqs: number; stubbornness: number };
              return (
                <div className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-gray-100">
                  <div className="font-semibold mb-1">{d.team}</div>
                  <div>DQS: {d.dqs}%</div>
                  <div>Stubbornness: {d.stubbornness}%</div>
                </div>
              );
            }}
          />
          <Scatter data={trendLine} fill="none" line={{ stroke: "#6B7280", strokeDasharray: "6 4", strokeWidth: 1.5 }} legendType="none" isAnimationActive={false} />
          <Scatter data={data} fill="#60A5FA">
            {data.map((entry) => (
              <Cell
                key={entry.team}
                fill={TEAM_COLORS[entry.team] || "#60A5FA"}
                stroke="#ffffff"
                strokeWidth={1.5}
              />
            ))}
            <LabelList
              dataKey="team"
              position="top"
              style={{ fill: "#D1D5DB", fontSize: 10 }}
            />
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
