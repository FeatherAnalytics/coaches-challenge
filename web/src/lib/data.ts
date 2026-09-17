export interface EvolutionSeason {
  season: number;
  total_plays: number;
  games: number;
  pass_rate: number;
  pass_epa: number;
  rush_epa: number;
  overall_epa: number;
  success_rate: number;
  pass_success_rate: number;
  rush_success_rate: number;
}

export interface TeamRanking {
  rank: number;
  team: string;
  coach: string;
  games: number;
  win_pct: number;
  winnable_rate: number;
  pass_rate: number;
  epa_per_play: number;
  pass_epa: number;
  rush_epa: number;
  dqs: number;
  epa_per_game: number;
  epa_left_total: number;
  plays_scored: number;
  stubbornness: number;
}

export interface TeamGame {
  game_id: string;
  week: number;
  opponent: string;
  plays_scored: number;
  dqs: number;
  epa_left: number;
  pass_rate: number;
  epa_per_play: number;
  coach: string;
}

export interface Meta {
  evolution_seasons: number[];
  ranking_seasons: number[];
  teams: string[];
}
