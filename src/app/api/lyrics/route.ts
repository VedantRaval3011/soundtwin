import { NextRequest } from "next/server";
import { authed, error, json, rateLimited } from "@/lib/api";
import { cleanTitle, parseLRC, primaryArtist, type LyricLine } from "@/lib/lyrics";

export const dynamic = "force-dynamic";

const LRCLIB = "https://lrclib.net/api";
const UA = "SoundTwin/1.0 (https://github.com/VedantRaval3011/soundtwin)";

type LrclibRecord = {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
};

export type LyricsPayload = {
  found: boolean;
  instrumental: boolean;
  synced: LyricLine[] | null;
  plain: string[] | null;
  duration: number | null;
  source: "lrclib";
};

async function lrclib<T>(path: string, params: Record<string, string>): Promise<T | null> {
  const res = await fetch(`${LRCLIB}${path}?${new URLSearchParams(params)}`, {
    headers: { "User-Agent": UA, "Lrclib-Client": UA },
    next: { revalidate: 86400 },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`LRCLIB ${res.status}`);
  return (await res.json()) as T;
}

function best(list: LrclibRecord[], duration: number | null): LrclibRecord | null {
  if (!list.length) return null;
  const score = (r: LrclibRecord) =>
    (r.syncedLyrics ? 0 : 1000) + (r.instrumental ? 500 : 0) + (duration ? Math.abs(r.duration - duration) : 0);
  const sorted = [...list].sort((a, b) => score(a) - score(b));
  const top = sorted[0];
  // Reject wildly different lengths (likely a different song or version).
  if (duration && Math.abs(top.duration - duration) > 20 && !top.instrumental) return null;
  return top;
}

/**
 * Lyrics for a track, from LRCLIB (free, open lyrics database). Cached for a day.
 * Note: lyrics are copyrighted by their writers; showing them publicly at scale needs a licence.
 */
export async function GET(req: NextRequest) {
  const uid = await authed();
  if (typeof uid !== "string") return uid;
  if (rateLimited(`lyrics:${uid}`, 30, 60_000)) return error("Too many lyric lookups. Wait a moment.", 429);

  const sp = req.nextUrl.searchParams;
  const track = (sp.get("track") ?? "").slice(0, 200);
  const artist = (sp.get("artist") ?? "").slice(0, 200);
  const album = (sp.get("album") ?? "").slice(0, 200);
  const duration = Number(sp.get("duration")) || null;
  if (!track || !artist) return error("track and artist are required");

  const empty: LyricsPayload = { found: false, instrumental: false, synced: null, plain: null, duration, source: "lrclib" };

  try {
    const names = [...new Set([track, cleanTitle(track)])].filter(Boolean);
    const artists = [...new Set([artist, primaryArtist(artist)])];
    let rec: LrclibRecord | null = null;

    // 1. Exact signature match.
    outer: for (const t of names) {
      for (const a of artists) {
        const params: Record<string, string> = { track_name: t, artist_name: a };
        if (album) params.album_name = album;
        if (duration) params.duration = String(Math.round(duration));
        rec = await lrclib<LrclibRecord>("/get", params);
        if (rec && !rec.syncedLyrics && !rec.plainLyrics && !rec.instrumental) rec = null;
        if (rec) break outer;
      }
    }
    // 2. Search fallback.
    if (!rec) {
      for (const t of names) {
        const list = (await lrclib<LrclibRecord[]>("/search", { track_name: t, artist_name: primaryArtist(artist) })) ?? [];
        rec = best(list, duration);
        if (rec) break;
      }
    }
    if (!rec) return json(empty);

    const synced = rec.syncedLyrics ? parseLRC(rec.syncedLyrics) : null;
    const plain = rec.plainLyrics ? rec.plainLyrics.split(/\r?\n/) : null;
    return json({
      found: !!(synced?.length || plain?.length || rec.instrumental),
      instrumental: rec.instrumental,
      synced: synced?.length ? synced : null,
      plain,
      duration: rec.duration || duration,
      source: "lrclib",
    } satisfies LyricsPayload);
  } catch (e) {
    console.error("lyrics lookup failed", e);
    return json(empty);
  }
}
