"use client";

import { useState, useEffect } from "react";
import type { TeamRanking } from "@/lib/data";
import { BASE_PATH } from "@/lib/config";
import type { MetricKey } from "./ConfigurableScatter";
import SeasonPicker from "./SeasonPicker";
import RankingsTable from "./RankingsTable";
import ConfigurableScatter from "./ConfigurableScatter";

interface RankingsProps {
  initialSeason: number;
  allSeasons: number[];
}

export default function Rankings({ initialSeason, allSeasons }: RankingsProps) {
  const [season, setSeason] = useState(initialSeason);
  const [rankings, setRankings] = useState<TeamRanking[]>([]);
  const [loading, setLoading] = useState(true);
  const [xKey, setXKey] = useState<MetricKey>("stubbornness");
  const [yKey, setYKey] = useState<MetricKey>("dqs");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    fetch(`${BASE_PATH}/data/rankings_${season}.json`)
      .then((r) => r.json())
      .then((data: TeamRanking[]) => {
        if (!cancelled) {
          setRankings(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [season]);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Team Rankings</h2>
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
          <ConfigurableScatter
            rankings={rankings}
            xKey={xKey}
            yKey={yKey}
            onXChange={setXKey}
            onYChange={setYKey}
          />
          <RankingsTable rankings={rankings} />
        </>
      )}
    </div>
  );
}
