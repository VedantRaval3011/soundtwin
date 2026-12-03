import { describe, expect, it } from "vitest";
import { buildTaste, topTags } from "./taste";

describe("buildTaste", () => {
  const base = {
    year: [
      { name: "Radiohead", rank: 1, playcount: 500 },
      { name: "Bon Iver", rank: 2, playcount: 300 },
    ],
    month: [{ name: "Phoebe Bridgers", rank: 1 }],
    tracks: [{ name: "Creep", artist: "Radiohead", rank: 1 }],
    tagsByArtist: { radiohead: [{ name: "alternative", count: 100 }], "bon iver": [{ name: "folk", count: 100 }] },
    totalPlays: 12000,
    registeredUnix: 1_700_000_000 - 86400 * 30.44 * 12,
    recentUts: [Date.UTC(2026, 0, 1, 20, 0) / 1000],
    cityLng: 72.58,
    nowUnix: 1_700_000_000,
  };

  it("blends artists, builds tags, volume and local-hour histogram", () => {
    const t = buildTaste(base);
    expect(t.top_artists.map((a) => a.name)).toEqual(["Radiohead", "Bon Iver", "Phoebe Bridgers"]);
    expect(t.top_artists[0].playcount).toBe(500);
    expect(t.tag_vector.alternative).toBeCloseTo(0.7, 5);
    expect(t.plays_per_month).toBe(1000);
    expect(t.hours_histogram[1]).toBe(1); // 20:00 UTC ≈ 01:00 in Ahmedabad
    expect(t.artist_count).toBe(3);
    expect(t.top_tracks[0].key).toBe("radiohead — creep");
    expect(t.recent_artists[0].key).toBe("phoebe bridgers");
  });
});

describe("topTags", () => {
  it("normalises to the largest tag", () => {
    expect(topTags({ a: 2, b: 1, c: 4 }, 2)).toEqual([
      { tag: "c", value: 1 },
      { tag: "a", value: 0.5 },
    ]);
  });
});

import { mergeRanked, rankFromScrobbles } from "./taste";

describe("rankFromScrobbles", () => {
  const s = [
    { artist: "Arijit Singh", name: "Tum Hi Ho", uts: 2000 },
    { artist: "Arijit Singh", name: "Kesariya", uts: 1900 },
    { artist: "Prateek Kuhad", name: "cold/mess", uts: 1800 },
    { artist: "arijit singh", name: "Tum Hi Ho", uts: 100 },
  ];
  it("counts plays per artist and track, merging case", () => {
    const r = rankFromScrobbles(s);
    expect(r.artists[0]).toEqual({ name: "Arijit Singh", rank: 1, playcount: 3 });
    expect(r.artists[1].name).toBe("Prateek Kuhad");
    expect(r.tracks[0]).toMatchObject({ name: "Tum Hi Ho", playcount: 2, rank: 1 });
  });
  it("respects a since-time", () => {
    expect(rankFromScrobbles(s, 1000).artists[0].playcount).toBe(2);
  });
});

describe("mergeRanked", () => {
  it("keeps primary order, appends new fallback items and re-ranks", () => {
    const out = mergeRanked(
      [{ name: "A", rank: 1 }],
      [{ name: "a", rank: 1 }, { name: "B", rank: 2 }],
    );
    expect(out).toEqual([{ name: "A", rank: 1 }, { name: "B", rank: 2 }]);
  });
});
