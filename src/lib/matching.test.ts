import { describe, expect, it } from "vitest";
import {
  artistScore,
  blendArtists,
  buildTagVector,
  cosine,
  genreScore,
  localHour,
  rankWeight,
  rhythmScore,
  sharesAtLeast,
  trackScore,
  twinScore,
  normKey,
  type ScoreInput,
} from "./matching";
import type { RankedTrack } from "./types";

const names = (n: number, prefix = "Artist") => Array.from({ length: n }, (_, i) => ({ name: `${prefix} ${i + 1}`, rank: i + 1 }));

function profile(artists: string[], opts: Partial<ScoreInput> = {}): ScoreInput {
  const top_artists = blendArtists(
    artists.map((name, i) => ({ name, rank: i + 1 })),
    [],
  );
  return {
    top_artists,
    top_tracks: [],
    tag_vector: {},
    plays_per_month: 1000,
    hours_histogram: new Array(24).fill(0),
    ...opts,
  };
}

const tracks = (list: [string, string][]): RankedTrack[] =>
  list.map(([artist, name], i) => ({ artist, name, key: normKey(artist, name), rank: i + 1, weight: rankWeight(i + 1) }));

describe("rankWeight", () => {
  it("maps rank 1 → 1.0 and rank 50 → 0.1", () => {
    expect(rankWeight(1)).toBe(1);
    expect(rankWeight(50)).toBeCloseTo(0.1, 10);
    expect(rankWeight(25.5)).toBeCloseTo(0.55, 10);
  });
  it("clamps outside the list", () => {
    expect(rankWeight(80)).toBe(0.1);
    expect(rankWeight(0)).toBe(1);
  });
});

describe("blendArtists", () => {
  it("weights the 12-month list 70% and the 1-month list 30%", () => {
    const out = blendArtists([{ name: "A", rank: 1 }], [{ name: "A", rank: 1 }, { name: "B", rank: 1 }]);
    const a = out.find((x) => x.key === "a")!;
    const b = out.find((x) => x.key === "b")!;
    expect(a.weight).toBeCloseTo(1.0, 5);
    expect(b.weight).toBeCloseTo(0.3, 5);
    expect(out[0].key).toBe("a");
    expect(out.map((x) => x.rank)).toEqual([1, 2]);
  });
  it("merges names case- and accent-insensitively", () => {
    const out = blendArtists([{ name: "Beyoncé", rank: 1 }], [{ name: "beyonce", rank: 1 }]);
    expect(out).toHaveLength(1);
  });
});

describe("cosine", () => {
  it("is 1 for identical, 0 for disjoint and empty vectors", () => {
    expect(cosine({ a: 1, b: 2 }, { a: 1, b: 2 })).toBeCloseTo(1, 10);
    expect(cosine({ a: 1 }, { b: 1 })).toBe(0);
    expect(cosine({}, { a: 1 })).toBe(0);
  });
  it("is scale-invariant", () => {
    expect(cosine({ a: 1, b: 2 }, { a: 10, b: 20 })).toBeCloseTo(1, 10);
  });
});

describe("artistScore", () => {
  it("is 1 for the same list and 0 for no overlap", () => {
    const a = blendArtists(names(50), names(10));
    const b = blendArtists(names(50, "Other"), []);
    expect(artistScore(a, a)).toBeCloseTo(1, 10);
    expect(artistScore(a, b)).toBe(0);
  });
  it("rewards overlap at the top more than overlap at the bottom", () => {
    const base = names(50).map((x) => x.name);
    const topShared = [...base.slice(0, 5), ...names(45, "X").map((x) => x.name)];
    const bottomShared = [...names(45, "Y").map((x) => x.name), ...base.slice(45)];
    const me = profile(base).top_artists;
    expect(artistScore(me, profile(topShared).top_artists)).toBeGreaterThan(
      artistScore(me, profile(bottomShared).top_artists),
    );
  });
});

describe("trackScore", () => {
  it("is 1 for identical lists, 0 for none shared or empty", () => {
    const t = tracks([["A", "One"], ["B", "Two"]]);
    expect(trackScore(t, t)).toBeCloseTo(1, 10);
    expect(trackScore(t, tracks([["C", "Three"]]))).toBe(0);
    expect(trackScore([], t)).toBe(0);
  });
  it("stays within 0–1 and grows with overlap", () => {
    const a = tracks(Array.from({ length: 50 }, (_, i) => ["A", `S${i}`] as [string, string]));
    const few = tracks([["A", "S0"], ["Z", "Q1"], ["Z", "Q2"]]);
    const more = tracks([["A", "S0"], ["A", "S1"], ["A", "S2"]]);
    const s1 = trackScore(a, few);
    const s2 = trackScore(a, more);
    expect(s1).toBeGreaterThan(0);
    expect(s2).toBeGreaterThan(s1);
    expect(s2).toBeLessThanOrEqual(1);
  });
});

describe("tag vectors and genreScore", () => {
  it("multiplies tag weight by artist weight and ignores habit tags", () => {
    const v = buildTagVector([{ key: "a", weight: 0.5 }], {
      a: [
        { name: "Indie", count: 100 },
        { name: "seen live", count: 80 },
        { name: "dream pop", count: 50 },
      ],
    });
    expect(v).toEqual({ indie: 0.5, "dream pop": 0.25 });
  });
  it("is high for the same genres and 0 for different ones", () => {
    expect(genreScore({ rock: 1, indie: 0.5 }, { rock: 2, indie: 1 })).toBeCloseTo(1, 10);
    expect(genreScore({ rock: 1 }, { "hip-hop": 1 })).toBe(0);
  });
});

describe("rhythmScore", () => {
  const flat = new Array(24).fill(1);
  const night = Array.from({ length: 24 }, (_, h) => (h >= 22 || h < 3 ? 10 : 0));
  const morning = Array.from({ length: 24 }, (_, h) => (h >= 6 && h < 11 ? 10 : 0));
  it("is 1 for same volume and hours", () => {
    expect(rhythmScore({ plays_per_month: 900, hours_histogram: flat }, { plays_per_month: 900, hours_histogram: flat })).toBeCloseTo(1, 10);
  });
  it("uses min/max for volume and falls back to volume when hours are missing", () => {
    const empty = new Array(24).fill(0);
    expect(rhythmScore({ plays_per_month: 500, hours_histogram: empty }, { plays_per_month: 1000, hours_histogram: flat })).toBe(0.5);
  });
  it("penalises night owls vs early birds", () => {
    const s = rhythmScore({ plays_per_month: 1000, hours_histogram: night }, { plays_per_month: 1000, hours_histogram: morning });
    expect(s).toBeCloseTo(0.5, 10);
  });
});

describe("twinScore", () => {
  const artists = names(50).map((x) => x.name);
  const tags = { indie: 3, rock: 2 };
  const hours = Array.from({ length: 24 }, (_, h) => h);
  const me = profile(artists, {
    tag_vector: tags,
    hours_histogram: hours,
    top_tracks: tracks([["Artist 1", "Song"]]),
  });

  it("caps identical taste at 99", () => {
    const r = twinScore(me, me);
    expect(r.score).toBe(99);
    expect(r.artist_score).toBe(1);
    expect(r.genre_score).toBe(1);
  });

  it("applies the 45/20/25/10 weights", () => {
    const other = profile(names(50, "Nobody").map((x) => x.name), {
      tag_vector: tags, // same genres
      hours_histogram: hours, // same rhythm
    });
    const r = twinScore(me, other);
    // A=0, T=0, G=1, R=1 → 25 + 10 = 35
    expect(r.artist_score).toBe(0);
    expect(r.track_score).toBe(0);
    expect(r.score).toBe(35);
  });

  it("adds +5 for the same Wrapped club and still caps at 99", () => {
    const other = profile(names(50, "Nobody").map((x) => x.name), { tag_vector: tags, hours_histogram: hours, wrapped_tag: "Hopeless Romantic" });
    const r = twinScore({ ...me, wrapped_tag: "hopeless romantic" }, other);
    expect(r.bonus).toBe(5);
    expect(r.score).toBe(40);
    expect(twinScore({ ...me, wrapped_tag: "x" }, { ...me, wrapped_tag: "X" }).score).toBe(99);
  });

  it("is symmetric", () => {
    const other = profile([...artists.slice(0, 20), ...names(30, "Z").map((x) => x.name)], { tag_vector: { indie: 1, folk: 2 }, hours_histogram: hours.slice().reverse() });
    expect(twinScore(me, other).score).toBe(twinScore(other, me).score);
  });

  it("lists shared artists strongest first", () => {
    const other = profile(["Artist 30", "Artist 1", "Someone"]);
    expect(twinScore(me, other).shared_artists).toEqual(["artist 1", "artist 30"]);
  });

  it("never goes below 0", () => {
    const empty = profile([], { plays_per_month: 0 });
    expect(twinScore(empty, empty).score).toBe(0);
  });
});

describe("helpers", () => {
  it("sharesAtLeast pre-filters candidates", () => {
    const a = profile(["A", "B", "C", "D"]).top_artists;
    expect(sharesAtLeast(a, profile(["A", "B", "C"]).top_artists)).toBe(true);
    expect(sharesAtLeast(a, profile(["A", "B", "X"]).top_artists)).toBe(false);
  });
  it("localHour estimates local time from longitude", () => {
    expect(localHour(20, 72.58)).toBe(1); // Ahmedabad ≈ UTC+5
    expect(localHour(2, -74)).toBe(21); // New York ≈ UTC−5
    expect(localHour(10, null)).toBe(10);
  });
});
