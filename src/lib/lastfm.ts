import "server-only";
import { createHash } from "node:crypto";
import { env } from "./env";

const API = "https://ws.audioscrobbler.com/2.0/";

export class LastfmError extends Error {
  constructor(public code: number, message: string) {
    super(message);
  }
}

/** api_sig = md5(sorted key+value pairs, excluding format/callback, + shared secret) */
export function apiSig(params: Record<string, string>, secret: string): string {
  const base = Object.keys(params)
    .filter((k) => k !== "format" && k !== "callback")
    .sort()
    .map((k) => k + params[k])
    .join("");
  return createHash("md5").update(base + secret, "utf8").digest("hex");
}

async function call<T>(
  method: string,
  params: Record<string, string>,
  opts: { signed?: boolean; revalidate?: number; sk?: string } = {},
): Promise<T> {
  const p: Record<string, string> = { method, api_key: env.lastfmKey, ...params };
  // A user session key lets us read that user's data even with private listening turned on.
  if (opts.sk) p.sk = opts.sk;
  if (opts.signed || opts.sk) p.api_sig = apiSig(p, env.lastfmSecret);
  p.format = "json";
  const url = `${API}?${new URLSearchParams(p)}`;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "SoundTwin/1.0 (+https://soundtwin.vercel.app)" },
        ...(opts.revalidate ? { next: { revalidate: opts.revalidate } } : { cache: "no-store" as const }),
      });
      const json = await res.json().catch(() => null);
      if (json?.error) {
        // 29 = rate limit, 8/16 = temporary failure → retry; others are final
        if ([8, 11, 16, 29].includes(json.error)) {
          lastErr = new LastfmError(json.error, json.message);
          await sleep(400 * (attempt + 1));
          continue;
        }
        throw new LastfmError(json.error, json.message);
      }
      if (!res.ok || !json) throw new LastfmError(res.status, `Last.fm HTTP ${res.status}`);
      return json as T;
    } catch (e) {
      if (e instanceof LastfmError && ![8, 11, 16, 29].includes(e.code)) throw e;
      lastErr = e;
      await sleep(400 * (attempt + 1));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Last.fm request failed");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const arr = <T>(x: T | T[] | undefined): T[] => (x == null ? [] : Array.isArray(x) ? x : [x]);

type LfImage = { "#text": string; size: string };
const PLACEHOLDER = "2a96cbd8b46e442fc41c2b86b821562f";
export function pickImage(images: LfImage[] | undefined): string | null {
  const list = arr(images).filter((i) => i["#text"] && !i["#text"].includes(PLACEHOLDER));
  const best = list.find((i) => i.size === "extralarge") ?? list.find((i) => i.size === "large") ?? list.at(-1);
  return best?.["#text"] || null;
}

export function authUrl(callback: string): string {
  return `https://www.last.fm/api/auth/?${new URLSearchParams({ api_key: env.lastfmKey, cb: callback })}`;
}

export async function getSession(token: string): Promise<{ name: string; key: string }> {
  const r = await call<{ session: { name: string; key: string } }>("auth.getSession", { token }, { signed: true });
  return r.session;
}

export type LfUserInfo = { name: string; realname: string; playcount: number; registered: number; image: string | null; url: string };
export async function getUserInfo(user: string): Promise<LfUserInfo> {
  const r = await call<{
    user: { name: string; realname: string; playcount: string; registered: { unixtime: string }; image: LfImage[]; url: string };
  }>("user.getInfo", { user });
  return {
    name: r.user.name,
    realname: r.user.realname,
    playcount: Number(r.user.playcount) || 0,
    registered: Number(r.user.registered?.unixtime) || 0,
    image: pickImage(r.user.image),
    url: r.user.url,
  };
}

export type LfArtist = { name: string; rank: number; playcount: number };
export async function getTopArtists(user: string, period: "12month" | "1month" | "overall", sk?: string): Promise<LfArtist[]> {
  const r = await call<{ topartists: { artist: { name: string; playcount: string; "@attr": { rank: string } }[] } }>(
    "user.getTopArtists",
    { user, period, limit: "50" },
    { sk },
  );
  return arr(r.topartists?.artist).map((a) => ({ name: a.name, rank: Number(a["@attr"].rank), playcount: Number(a.playcount) }));
}

export type LfTrack = { name: string; artist: string; rank: number; playcount: number };
export async function getTopTracks(user: string, period: "12month" | "overall" = "12month", sk?: string): Promise<LfTrack[]> {
  const r = await call<{
    toptracks: { track: { name: string; playcount: string; artist: { name: string }; "@attr": { rank: string } }[] };
  }>("user.getTopTracks", { user, period, limit: "50" }, { sk });
  return arr(r.toptracks?.track).map((t) => ({
    name: t.name,
    artist: t.artist.name,
    rank: Number(t["@attr"].rank),
    playcount: Number(t.playcount),
  }));
}

export type LfTag = { name: string; count: number };
export async function getArtistTopTags(artist: string): Promise<LfTag[]> {
  try {
    const r = await call<{ toptags: { tag: { name: string; count: number }[] } }>("artist.getTopTags", { artist, autocorrect: "1" });
    return arr(r.toptags?.tag)
      .slice(0, 10)
      .map((t) => ({ name: t.name, count: Number(t.count) || 0 }))
      .filter((t) => t.count > 0);
  } catch (e) {
    if (e instanceof LastfmError && e.code === 6) return []; // artist not found
    throw e;
  }
}

export type LfRecent = { name: string; artist: string; album: string; image: string | null; nowPlaying: boolean; uts: number | null };
/**
 * Pass the user's own session key (`sk`) to read their plays even when
 * "Hide recent listening information" is on in their Last.fm privacy settings.
 */
export async function getRecentTracks(user: string, limit = 200, sk?: string, page = 1): Promise<LfRecent[]> {
  const r = await call<{
    recenttracks: {
      track: {
        name: string;
        artist: { "#text": string };
        album: { "#text": string };
        image: LfImage[];
        date?: { uts: string };
        "@attr"?: { nowplaying: string };
      }[];
    };
  }>("user.getRecentTracks", { user, limit: String(limit), page: String(page) }, { sk });
  return arr(r.recenttracks?.track).map((t) => ({
    name: t.name,
    artist: t.artist["#text"],
    album: t.album?.["#text"] ?? "",
    image: pickImage(t.image),
    nowPlaying: t["@attr"]?.nowplaying === "true",
    uts: t.date ? Number(t.date.uts) : null,
  }));
}

/** Up to `pages` × 200 recent scrobbles, newest first (stops early when history runs out). */
export async function getRecentHistory(user: string, sk?: string, pages = 5): Promise<LfRecent[]> {
  const out: LfRecent[] = [];
  for (let page = 1; page <= pages; page++) {
    const batch = await getRecentTracks(user, 200, sk, page);
    // Page 2+ repeats the now-playing track at the top; skip it.
    out.push(...(page > 1 ? batch.filter((t) => !t.nowPlaying) : batch));
    if (batch.filter((t) => !t.nowPlaying).length < 200) break;
  }
  return out;
}

/** Track length (ms, 0 if Last.fm doesn't know), album and artwork. Cached for a week. */
export async function getTrackInfo(artist: string, track: string): Promise<{ durationMs: number; album: string | null; image: string | null }> {
  try {
    const r = await call<{ track: { duration: string; album?: { title: string; image: LfImage[] } } }>(
      "track.getInfo",
      { artist, track, autocorrect: "1" },
      { revalidate: 7 * 86400 },
    );
    return { durationMs: Number(r.track?.duration) || 0, album: r.track?.album?.title ?? null, image: pickImage(r.track?.album?.image) };
  } catch {
    return { durationMs: 0, album: null, image: null };
  }
}
