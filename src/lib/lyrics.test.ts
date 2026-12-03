import { describe, expect, it } from "vitest";
import { activeIndex, cleanTitle, inBreak, lineDuration, lineProgress, parseLRC, plainToLines, primaryArtist, wordTimes } from "./lyrics";

// Placeholder lines only — no real song lyrics in tests.
const LRC = `[ar:Test]
[00:05.00]First line here
[00:09.50][00:30.00]Repeated chorus line
[00:15.20]
[00:20.75]Third line`;

describe("parseLRC", () => {
  it("parses, expands multi-stamps, keeps empty breaks, sorts", () => {
    const l = parseLRC(LRC);
    expect(l.map((x) => x.t)).toEqual([5, 9.5, 15.2, 20.75, 30]);
    expect(l[1].text).toBe("Repeated chorus line");
    expect(l[4].text).toBe("Repeated chorus line");
    expect(l[2].text).toBe("");
  });
  it("applies [offset:]", () => {
    expect(parseLRC("[offset:+500]\n[00:10.00]x")[0].t).toBe(9.5);
  });
  it("reads enhanced word stamps", () => {
    const [line] = parseLRC("[00:01.00]<00:01.00>hello <00:01.60>there <00:02.10>friend");
    expect(line.text).toBe("hello there friend");
    expect(line.words?.map((w) => w.t)).toEqual([1, 1.6, 2.1]);
  });
  it("accepts mm:ss:xx and 3-digit ms", () => {
    expect(parseLRC("[01:02:50]a\n[00:03.250]b").map((x) => x.t)).toEqual([3.25, 62.5]);
  });
});

describe("timing", () => {
  const lines = parseLRC(LRC);
  it("finds the active line", () => {
    expect(activeIndex(lines, 2)).toBe(-1);
    expect(activeIndex(lines, 5)).toBe(0);
    expect(activeIndex(lines, 12)).toBe(1);
    expect(activeIndex(lines, 99)).toBe(4);
  });
  it("caps line duration at a length estimate", () => {
    expect(lineDuration({ t: 0, text: "short" }, 60)).toBeLessThan(3);
    expect(lineDuration({ t: 0, text: "a fairly long line of placeholder text here" }, 2)).toBe(2);
  });
  it("spreads words across the line in order", () => {
    const w = wordTimes({ t: 10, text: "one two three" }, 20);
    expect(w).toHaveLength(3);
    expect(w[0].t).toBe(10);
    expect(w[1].t).toBeGreaterThan(w[0].t);
    expect(w[2].t).toBeGreaterThan(w[1].t);
  });
  it("reports progress 0–1", () => {
    expect(lineProgress({ t: 10, text: "abc" }, 20, 9)).toBe(0);
    expect(lineProgress({ t: 10, text: "abc" }, 20, 100)).toBe(1);
  });
  it("detects intro and long instrumental breaks", () => {
    expect(inBreak(lines, -1, 1)).toBe(true);
    expect(inBreak(lines, 0, 5.5)).toBe(false);
    expect(inBreak(lines, 2, 16)).toBe(true); // empty line, next is 4.7 s away
    expect(inBreak([], -1, 0)).toBe(true);
  });
  it("spaces plain lyrics across the song", () => {
    const p = plainToLines(["a", "", "b", "c"], 100);
    expect(p).toHaveLength(3);
    expect(p[0].t).toBeCloseTo(7);
    expect(p[2].t).toBeLessThan(95);
  });
});

describe("title cleanup", () => {
  it("removes feat/remaster/sped-up noise", () => {
    expect(cleanTitle("Song Name (feat. Someone)")).toBe("Song Name");
    expect(cleanTitle("Song Name - 2011 Remaster")).toBe("Song Name");
    expect(cleanTitle("Song Name - Sped Up Remix")).toBe("Song Name");
    expect(cleanTitle("Song Name [Live Version]")).toBe("Song Name");
  });
  it("takes the first artist", () => {
    expect(primaryArtist("A, B & C")).toBe("A");
    expect(primaryArtist("A feat. B")).toBe("A");
    expect(primaryArtist("Solo")).toBe("Solo");
  });
});
