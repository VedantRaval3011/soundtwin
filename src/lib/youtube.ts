/** Pure helpers for picking the best YouTube video for a track. */

export type YtCandidate = { id: string; title: string; channel: string; durationSec: number };

/** ISO 8601 duration (PT3M25S) → seconds. */
export function isoDuration(iso: string): number {
  const m = iso.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return 0;
  return (Number(m[1] ?? 0) * 86400) + (Number(m[2] ?? 0) * 3600) + (Number(m[3] ?? 0) * 60) + Number(m[4] ?? 0);
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/**
 * Score a candidate (lower is better). Prefers official audio / "Topic" uploads whose
 * length matches the track, so the lyric timestamps line up with the audio.
 */
export function scoreCandidate(c: YtCandidate, track: string, artist: string, durationSec: number | null): number {
  const t = norm(c.title);
  const ch = norm(c.channel);
  let s = 0;
  if (durationSec) s += Math.min(60, Math.abs(c.durationSec - durationSec)) * 2;
  if (ch.endsWith(" - topic")) s -= 25; // YouTube's auto-generated "Artist - Topic" audio uploads
  if (/\b(official\s+)?audio\b/.test(t)) s -= 12;
  if (/\blyrics?\b/.test(t)) s -= 4;
  if (/\b(live|cover|karaoke|instrumental|remix|slowed|sped up|reverb|8d|nightcore|reaction)\b/.test(t) && !/\b(live|cover|remix|slowed|sped up)\b/.test(norm(track))) s += 40;
  if (/\bofficial (music )?video\b/.test(t)) s += 6; // music videos often have intros/skits
  if (!t.includes(norm(track).split(" (")[0].slice(0, 24))) s += 15;
  if (!t.includes(norm(artist).split(",")[0]) && !ch.includes(norm(artist).split(",")[0])) s += 10;
  if (c.durationSec > 0 && c.durationSec < 60) s += 50;
  return s;
}

export function pickBest(cands: YtCandidate[], track: string, artist: string, durationSec: number | null): YtCandidate | null {
  if (!cands.length) return null;
  return [...cands].sort((a, b) => scoreCandidate(a, track, artist, durationSec) - scoreCandidate(b, track, artist, durationSec))[0];
}
