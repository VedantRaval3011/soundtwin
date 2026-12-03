/** Pure lyric helpers: LRC parsing, timing estimates, active-line lookup. */

export type LyricWord = { t: number; text: string };
export type LyricLine = { t: number; text: string; words?: LyricWord[] };

const TAG = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;
const WORD = /<(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)>/g;

const toSec = (m: string, s: string) => Number(m) * 60 + Number(s.replace(":", "."));

/**
 * Parse LRC text. Supports several timestamps per line, the [offset:±ms] header,
 * and "enhanced" word timestamps like <00:12.34>word. Empty timed lines are kept
 * (they mark instrumental breaks).
 */
export function parseLRC(lrc: string): LyricLine[] {
  let offset = 0;
  const out: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const off = raw.match(/^\[offset:\s*([+-]?\d+)\s*\]/i);
    if (off) {
      offset = Number(off[1]) / 1000;
      continue;
    }
    const stamps = [...raw.matchAll(TAG)];
    if (!stamps.length) continue;
    const body = raw.replace(TAG, "");
    const wordStamps = [...body.matchAll(WORD)];
    let words: LyricWord[] | undefined;
    let text = body.replace(WORD, "").replace(/\s+/g, " ").trim();
    if (wordStamps.length) {
      words = [];
      const parts = body.split(WORD); // [pre, m, s, word, m, s, word, ...]
      for (let i = 1; i + 2 < parts.length; i += 3) {
        const w = parts[i + 2].trim();
        if (w) words.push({ t: Math.max(0, toSec(parts[i], parts[i + 1]) - offset), text: w });
      }
      text = words.map((w) => w.text).join(" ");
    }
    for (const s of stamps) out.push({ t: Math.max(0, toSec(s[1], s[2]) - offset), text, ...(words ? { words } : {}) });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Index of the line being sung at `pos` seconds, or -1 before the first line. */
export function activeIndex(lines: LyricLine[], pos: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= pos) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/**
 * How long a line is actually sung. Capped by a length-based estimate so a line
 * followed by a long instrumental doesn't sweep slowly across the whole gap.
 */
export function lineDuration(line: LyricLine, nextT: number | undefined): number {
  const gap = nextT != null ? Math.max(0.3, nextT - line.t) : 6;
  const est = Math.max(1.4, line.text.length * 0.085 + 0.6);
  return Math.min(gap, est);
}

/** Word start times: real ones if the LRC had them, else spread by character length. */
export function wordTimes(line: LyricLine, nextT: number | undefined): LyricWord[] {
  if (line.words?.length) return line.words;
  const parts = line.text.split(/\s+/).filter(Boolean);
  if (!parts.length) return [];
  const dur = lineDuration(line, nextT);
  const weights = parts.map((w) => w.length + 1.5);
  const total = weights.reduce((s, x) => s + x, 0);
  let acc = 0;
  return parts.map((text, i) => {
    const t = line.t + (acc / total) * dur;
    acc += weights[i];
    return { t, text };
  });
}

/** 0–1 progress through a line's sung part. */
export function lineProgress(line: LyricLine, nextT: number | undefined, pos: number): number {
  const d = lineDuration(line, nextT);
  return Math.max(0, Math.min(1, (pos - line.t) / d));
}

/**
 * Unsynced lyrics → evenly spaced lines across the song (approximate).
 * Leaves ~7% for an intro and ~5% for an outro.
 */
export function plainToLines(plain: string[], durationSec: number): LyricLine[] {
  const lines = plain.map((s) => s.trim()).filter(Boolean);
  if (!lines.length) return [];
  const start = durationSec * 0.07;
  const span = durationSec * 0.88;
  return lines.map((text, i) => ({ t: start + (span * i) / lines.length, text }));
}

/** Is `pos` inside an instrumental gap long enough to show the title card? */
export function inBreak(lines: LyricLine[], idx: number, pos: number, minGap = 6): boolean {
  if (!lines.length) return true;
  if (idx < 0) return pos < lines[0].t - 0.4;
  const cur = lines[idx];
  const next = lines[idx + 1];
  if (!cur.text) return next ? next.t - pos > 1.2 : true;
  if (!next) return pos - cur.t > lineDuration(cur, undefined) + 4;
  const gap = next.t - cur.t;
  return gap > minGap && pos > cur.t + lineDuration(cur, next.t) + 2 && next.t - pos > 1.5;
}

/** Strip remaster/feat/version noise from titles for a better lyrics lookup. */
export function cleanTitle(title: string): string {
  return title
    .replace(/\s*[([](feat\.?|ft\.?|with)\s[^)\]]*[)\]]/gi, "")
    .replace(/\s*-\s*(\d{4}\s*)?(remaster(ed)?|live|mono|stereo|single|radio edit|version|edit|sped up|slowed).*$/i, "")
    .replace(/\s*[([][^)\]]*(remaster|version|edit|live|mono|sped up|slowed)[^)\]]*[)\]]/gi, "")
    .trim();
}

/** First credited artist ("A, B & C feat. D" → "A"). */
export function primaryArtist(artist: string): string {
  return artist.split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\bx\b|\band\b)\s*/i)[0].trim() || artist;
}
