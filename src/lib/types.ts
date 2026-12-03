export type RankedArtist = { name: string; key: string; rank: number; weight: number; playcount?: number };
export type RankedTrack = {
  name: string;
  artist: string;
  key: string;
  rank: number;
  weight: number;
  playcount?: number;
};

export type TasteProfile = {
  user_id: string;
  /** Blended 12-month/1-month artist list (70/30), sorted by blended weight. */
  top_artists: RankedArtist[];
  /** 1-month list on its own, used for "you both discovered X this month". */
  recent_artists: RankedArtist[];
  top_tracks: RankedTrack[];
  tag_vector: Record<string, number>;
  plays_per_month: number;
  hours_histogram: number[]; // 24 bins, local time (estimated from city longitude)
  wrapped_tag: string | null;
  sources: string[];
  artist_count: number;
  refreshed_at: string;
};

export type UserRow = {
  id: string;
  lastfm_username: string;
  lastfm_session_key: string;
  display_name: string;
  avatar_url: string | null;
  city_id: number | null;
  hide_from_matching: boolean;
  hide_live_listening: boolean;
  private_until: string | null;
  twin_id: string | null;
  twin_score: number | null;
  onboarded_at: string | null;
  created_at: string;
};

export type MatchRow = {
  user_id: string;
  other_id: string;
  score: number;
  artist_score: number;
  track_score: number;
  genre_score: number;
  rhythm_score: number;
  shared_artists: string[];
  shared_tracks: string[];
  computed_at: string;
};

export type City = { id: number; name: string; country: string; lat: number; lng: number; population?: number };
