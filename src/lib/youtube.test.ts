import { describe, expect, it } from "vitest";
import { isoDuration, pickBest, type YtCandidate } from "./youtube";

describe("isoDuration", () => {
  it("parses ISO 8601 durations", () => {
    expect(isoDuration("PT3M25S")).toBe(205);
    expect(isoDuration("PT1H2M3S")).toBe(3723);
    expect(isoDuration("PT45S")).toBe(45);
    expect(isoDuration("bad")).toBe(0);
  });
});

describe("pickBest", () => {
  const c = (id: string, title: string, channel: string, durationSec: number): YtCandidate => ({ id, title, channel, durationSec });
  it("prefers the Topic / official audio upload with matching length", () => {
    const best = pickBest(
      [
        c("mv", "Band - Song (Official Music Video)", "BandVEVO", 262),
        c("live", "Band - Song (Live at Somewhere)", "Fan", 240),
        c("topic", "Song", "Band - Topic", 215),
        c("cover", "Song cover", "Someone", 214),
      ],
      "Song",
      "Band",
      214,
    );
    expect(best?.id).toBe("topic");
  });
  it("avoids sped-up versions unless the track itself is one", () => {
    const list = [c("fast", "Band - Song (sped up)", "Edits", 170), c("orig", "Band - Song (Audio)", "Band", 214)];
    expect(pickBest(list, "Song", "Band", 214)?.id).toBe("orig");
    expect(pickBest(list, "Song - Sped Up", "Band", 170)?.id).toBe("fast");
  });
  it("returns null for no candidates", () => {
    expect(pickBest([], "a", "b", null)).toBeNull();
  });
});
