export type LeaderboardPeriod = "all_time" | "this_month" | "this_week" | "today";

export interface LeaderboardPet {
  species: string;
  name: string;
  level: number;
  theme: string;
  accessory: string | null;
}

export interface LeaderboardEntry {
  user_id: number;
  rank: number;
  display_name: string;
  total_xp: number;
  all_time_xp: number;
  level: number;
  current_streak: number;
  is_current_user: boolean;
  pet: LeaderboardPet | null;
}

export interface MyLeaderboardRanking {
  eligible: boolean;
  reason: string | null;
  rank: number | null;
  total_xp: number;
  all_time_xp: number;
  level: number | null;
  current_streak: number;
  xp_to_next_rank: number | null;
  display_name: string;
  pet: LeaderboardPet | null;
}

export interface GlobalLeaderboardResponse {
  period: LeaderboardPeriod;
  last_updated_at: string;
  top_three: LeaderboardEntry[];
  rankings: LeaderboardEntry[];
  my_ranking: MyLeaderboardRanking;
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}
