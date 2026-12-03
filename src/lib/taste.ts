/** Pure builder: raw Last.fm data → taste profile fields. */
import { blendArtists, buildTagVector, localHour, normKey, rankWeight } from "./matching";
import type { RankedArtist, RankedTrack } from "./types";

export type RawTaste = {
  year: { name: string; rank: number; playcount?: number }[];
  month: { name: string; rank: number; playcount?: number }[];
  tracks: { name: string; artist: string; rank: number; playcount?: number }[];
  tagsByArtist: Record<string, { name: string; count: number }[]>;
  totalPlays: number;
  registeredUnix: number;
  recentUts: number[];
  cityLng: number | null;
  nowUnix?: number;
};

export function buildTaste(raw: RawTaste) {
  const top_artists: RankedArtist[] = blendArtists(raw.year, raw.month).slice(0, 75);
  const playByKey = new Map(raw.year.map((a) => [normKey(a.name), a.playcount]));
  for (const a of top_artists) a.playcount = playByKey.get(a.key);

  const recent_artists: RankedArtist[] = raw.month.map((a) => ({
    name: a.name,
    key: normKey(a.name),
    rank: a.rank,
    weight: rankWeight(a.rank),
    playcount: a.playcount,
  }));

  const top_tracks: RankedTrack[] = raw.tracks.map((t) => ({
    name: t.name,
    artist: t.artist,
    key: normKey(t.artist, t.name),
    rank: t.rank,
    weight: rankWeight(t.rank),
    playcount: t.playcount,
  }));

  const tag_vector = buildTagVector(top_artists, raw.tagsByArtist);

  const now = raw.nowUnix ?? Math.floor(Date.now() / 1000);
  const months = raw.registeredUnix > 0 ? Math.max(1, (now - raw.registeredUnix) / (86400 * 30.44)) : 1;
  const plays_per_month = Math.round(raw.totalPlays / months);

  const hours_histogram = new Array(24).fill(0);
  for (const uts of raw.recentUts) hours_histogram[localHour(new Date(uts * 1000).getUTCHours(), raw.cityLng)]++;

  const artist_count = new Set([...raw.year, ...raw.month].map((a) => normKey(a.name))).size;

  return { top_artists, recent_artists, top_tracks, tag_vector, plays_per_month, hours_histogram, artist_count };
}

/** Top N tags from a tag vector, normalised so the largest = 1. */
export function topTags(v: Record<string, number>, n = 8): { tag: string; value: number }[] {
  const list = Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, n);
  const max = list[0]?.[1] || 1;
  return list.map(([tag, x]) => ({ tag, value: x / max }));
}

type Scrobble = { name: string; artist: string; uts: number | null };
type Ranked = { name: string; rank: number; playcount: number };
type RankedT = { name: string; artist: string; rank: number; playcount: number };

/**
 * Count plays per artist and per track from raw scrobbles. Used when Last.fm's
 * top charts are still empty or thin (they update with a delay for new accounts).
 */
export function rankFromScrobbles(scrobbles: Scrobble[], sinceUnix = 0, limit = 50) {
  const artists = new Map<string, { name: string; n: number }>();
  const tracks = new Map<string, { name: string; artist: string; n: number }>();
  for (const s of scrobbles) {
    if (!s.artist || (s.uts != null && s.uts < sinceUnix)) continue;
    const ak = normKey(s.artist);
    const a = artists.get(ak) ?? { name: s.artist, n: 0 };
    a.n++;
    artists.set(ak, a);
    const tk = normKey(s.artist, s.name);
    const t = tracks.get(tk) ?? { name: s.name, artist: s.artist, n: 0 };
    t.n++;
    tracks.set(tk, t);
  }
  const rank = <T extends { n: number }>(m: Map<string, T>) =>
    [...m.values()].sort((x, y) => y.n - x.n).slice(0, limit).map((x, i) => ({ ...x, rank: i + 1, playcount: x.n }));
  return {
    artists: rank(artists).map(({ name, rank, playcount }) => ({ name, rank, playcount })) as Ranked[],
    tracks: rank(tracks).map(({ name, artist, rank, playcount }) => ({ name, artist, rank, playcount })) as RankedT[],
  };
}

/** Keep the primary list's order, append fallback items it doesn't have, re-rank, cap at `limit`. */
export function mergeRanked<T extends { name: string; rank: number; artist?: string }>(primary: T[], fallback: T[], limit = 50): T[] {
  const key = (x: T) => (x.artist ? normKey(x.artist, x.name) : normKey(x.name));
  const seen = new Set(primary.map(key));
  const merged = [...primary, ...fallback.filter((x) => !seen.has(key(x)))];
  return merged.slice(0, limit).map((x, i) => ({ ...x, rank: i + 1 }));
}
