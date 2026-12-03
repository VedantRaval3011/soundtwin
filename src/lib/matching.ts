/**
 * SoundTwin twin score.
 *
 *   Twin = 0.45·A + 0.20·T + 0.25·G + 0.10·R   (+5 bonus for same Wrapped club, capped at 99)
 *
 * A — cosine similarity of rank-weighted artist vectors (12-month and 1-month lists blended 70/30)
 * T — shared top tracks, rank-weighted, normalised to 0–1
 * G — cosine similarity of tag vectors (tag weight × artist weight)
 * R — listening rhythm: monthly volume similarity + hour-of-day histogram similarity
 *
 * Everything here is pure so it can be unit-tested and reused by the match job.
 */
import type { RankedArtist, RankedTrack } from "./types";

export const WEIGHTS = { artists: 0.45, tracks: 0.2, genres: 0.25, rhythm: 0.1 } as const;
export const BONUS_SAME_WRAPPED = 5;
export const MAX_SCORE = 99;
export const MIN_ARTISTS = 20;

/** Rank 1 → 1.0, rank 50 → 0.1, linear in between (and clamped beyond 50). */
export function rankWeight(rank: number, listSize = 50): number {
  if (rank < 1) return 1;
  const n = Math.max(listSize, 2);
  const w = 1 - (0.9 * (rank - 1)) / (n - 1);
  return Math.max(0.1, Math.min(1, w));
}

export function normKey(...parts: string[]): string {
  return parts
    .map((p) =>
      p
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .join(" — ");
}

type NamedRank = { name: string; rank: number };

/**
 * Blend 12-month and 1-month artist lists: weight = 0.7·w12 + 0.3·w1.
 * An artist only in one list gets only that share.
 */
export function blendArtists(year: NamedRank[], month: NamedRank[]): RankedArtist[] {
  const map = new Map<string, { name: string; weight: number }>();
  const add = (list: NamedRank[], share: number) => {
    for (const a of list) {
      const key = normKey(a.name);
      const cur = map.get(key) ?? { name: a.name, weight: 0 };
      cur.weight += share * rankWeight(a.rank);
      map.set(key, cur);
    }
  };
  add(year, 0.7);
  add(month, 0.3);
  return [...map.entries()]
    .map(([key, v]) => ({ key, name: v.name, weight: round(v.weight, 4), rank: 0 }))
    .sort((a, b) => b.weight - a.weight)
    .map((a, i) => ({ ...a, rank: i + 1 }));
}

export function cosine(a: Record<string, number>, b: Record<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const k in a) {
    na += a[k] * a[k];
    if (k in b) dot += a[k] * b[k];
  }
  for (const k in b) nb += b[k] * b[k];
  if (na === 0 || nb === 0) return 0;
  return clamp01(dot / Math.sqrt(na * nb));
}

export function cosineArr(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return clamp01(dot / Math.sqrt(na * nb));
}

const toVec = (list: { key: string; weight: number }[]) => {
  const v: Record<string, number> = {};
  for (const x of list) v[x.key] = (v[x.key] ?? 0) + x.weight;
  return v;
};

/** A: cosine of artist weight vectors. */
export function artistScore(a: RankedArtist[], b: RankedArtist[]): number {
  return cosine(toVec(a), toVec(b));
}

/**
 * T: Σ over shared tracks of min(wA, wB), divided by the smaller list's total weight.
 * Two identical lists → 1. Exact track overlap is sparse, so we take the square root
 * to spread small overlaps (3 shared favourites should register, not round to zero).
 */
export function trackScore(a: RankedTrack[], b: RankedTrack[]): number {
  if (!a.length || !b.length) return 0;
  const va = toVec(a);
  const vb = toVec(b);
  let shared = 0;
  for (const k in va) if (k in vb) shared += Math.min(va[k], vb[k]);
  const sum = (v: Record<string, number>) => Object.values(v).reduce((s, x) => s + x, 0);
  const denom = Math.min(sum(va), sum(vb));
  if (denom === 0) return 0;
  return clamp01(Math.sqrt(shared / denom));
}

/** Build a tag vector: Σ artistWeight × (tagCount / 100) per tag. */
export function buildTagVector(
  artists: { key: string; weight: number }[],
  tagsByArtist: Record<string, { name: string; count: number }[]>,
): Record<string, number> {
  const v: Record<string, number> = {};
  for (const a of artists) {
    for (const t of tagsByArtist[a.key] ?? []) {
      const tag = t.name.toLowerCase().trim();
      if (!tag || IGNORED_TAGS.has(tag)) continue;
      v[tag] = (v[tag] ?? 0) + a.weight * (t.count / 100);
    }
  }
  for (const k in v) v[k] = round(v[k], 4);
  return v;
}

/** Tags that describe listening habits rather than sound. */
const IGNORED_TAGS = new Set(["seen live", "favorites", "favourite", "favorite", "albums i own", "under 2000 listeners", "spotify"]);

/** G: cosine of tag vectors. */
export function genreScore(a: Record<string, number>, b: Record<string, number>): number {
  return cosine(a, b);
}

/** R: 50% volume similarity (min/max of plays per month), 50% hour-of-day cosine. */
export function rhythmScore(
  a: { plays_per_month: number; hours_histogram: number[] },
  b: { plays_per_month: number; hours_histogram: number[] },
): number {
  const hi = Math.max(a.plays_per_month, b.plays_per_month);
  const vol = hi <= 0 ? 0 : Math.min(a.plays_per_month, b.plays_per_month) / hi;
  const hasHours = sumArr(a.hours_histogram) > 0 && sumArr(b.hours_histogram) > 0;
  if (!hasHours) return clamp01(vol);
  return clamp01(0.5 * vol + 0.5 * cosineArr(a.hours_histogram, b.hours_histogram));
}

export type ScoreInput = {
  top_artists: RankedArtist[];
  top_tracks: RankedTrack[];
  tag_vector: Record<string, number>;
  plays_per_month: number;
  hours_histogram: number[];
  wrapped_tag?: string | null;
};

export type ScoreResult = {
  score: number; // 0–99 integer
  artist_score: number; // 0–1
  track_score: number;
  genre_score: number;
  rhythm_score: number;
  bonus: number;
  shared_artists: string[];
  shared_tracks: string[];
};

export function twinScore(a: ScoreInput, b: ScoreInput): ScoreResult {
  const A = artistScore(a.top_artists, b.top_artists);
  const T = trackScore(a.top_tracks, b.top_tracks);
  const G = genreScore(a.tag_vector, b.tag_vector);
  const R = rhythmScore(a, b);
  const bonus =
    a.wrapped_tag && b.wrapped_tag && a.wrapped_tag.toLowerCase() === b.wrapped_tag.toLowerCase()
      ? BONUS_SAME_WRAPPED
      : 0;
  const raw = 100 * (WEIGHTS.artists * A + WEIGHTS.tracks * T + WEIGHTS.genres * G + WEIGHTS.rhythm * R);
  const score = Math.max(0, Math.min(MAX_SCORE, Math.round(raw) + bonus));
  return {
    score,
    artist_score: round(A, 4),
    track_score: round(T, 4),
    genre_score: round(G, 4),
    rhythm_score: round(R, 4),
    bonus,
    shared_artists: sharedNames(a.top_artists, b.top_artists),
    shared_tracks: sharedNames(a.top_tracks, b.top_tracks),
  };
}

/** Shared items, ordered by combined weight (strongest overlap first). */
function sharedNames<T extends { key: string; weight: number; name: string }>(a: T[], b: T[]): string[] {
  const bm = new Map(b.map((x) => [x.key, x]));
  return a
    .filter((x) => bm.has(x.key))
    .map((x) => ({ k: x.key, w: x.weight + bm.get(x.key)!.weight }))
    .sort((x, y) => y.w - x.w)
    .map((x) => x.k);
}

/** Candidate pre-filter for large user bases: share at least `min` top artists. */
export function sharesAtLeast(a: RankedArtist[], b: RankedArtist[], min = 3): boolean {
  const set = new Set(a.map((x) => x.key));
  let n = 0;
  for (const x of b) if (set.has(x.key) && ++n >= min) return true;
  return false;
}

/** Map a UTC hour to an approximate local hour using longitude (15° per hour). */
export function localHour(utcHour: number, lng: number | null | undefined): number {
  const offset = lng == null ? 0 : Math.round(lng / 15);
  return (((utcHour + offset) % 24) + 24) % 24;
}

function sumArr(a: number[]) {
  return (a ?? []).reduce((s, x) => s + x, 0);
}
function clamp01(x: number) {
  return Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0;
}
function round(x: number, d: number) {
  const f = 10 ** d;
  return Math.round(x * f) / f;
}
