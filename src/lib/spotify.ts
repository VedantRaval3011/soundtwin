import "server-only";
import { cookies } from "next/headers";
import { decrypt, encrypt } from "./crypto";
import { env } from "./env";

/**
 * Optional Spotify connection for exact lyric sync (playback position + pause state).
 * Spotify keeps new developer apps in "development mode" (owner + a few allow-listed
 * testers), so this is a per-device extra: the refresh token lives encrypted in an
 * httpOnly cookie, bound to the SoundTwin user who connected it.
 */
export const SPOTIFY_COOKIE = "st_sp";
export const SPOTIFY_SCOPES = "user-read-currently-playing user-read-playback-state";

export function spotifyRedirectUri() {
  return `${env.appUrl}/api/auth/spotify/callback`;
}

export function spotifyCookie(uid: string, refreshToken: string) {
  return {
    name: SPOTIFY_COOKIE,
    value: encrypt(JSON.stringify({ uid, rt: refreshToken }), env.encryptionKey),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  };
}

export async function readSpotifyCookie(uid: string): Promise<string | null> {
  const raw = (await cookies()).get(SPOTIFY_COOKIE)?.value;
  if (!raw) return null;
  try {
    const v = JSON.parse(decrypt(raw, env.encryptionKey)) as { uid: string; rt: string };
    return v.uid === uid ? v.rt : null;
  } catch {
    return null;
  }
}

const basic = () => Buffer.from(`${env.spotifyClientId}:${env.spotifyClientSecret}`).toString("base64");

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: `Basic ${basic()}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
    cache: "no-store",
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new SpotifyError(res.status, j.error_description || j.error || "Spotify token error");
  return j as { access_token: string; expires_in: number; refresh_token?: string };
}

export class SpotifyError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function exchangeCode(code: string) {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: spotifyRedirectUri() });
}

const access = new Map<string, { token: string; exp: number }>();

async function accessToken(rt: string): Promise<{ token: string; newRefresh?: string }> {
  const hit = access.get(rt);
  if (hit && hit.exp > Date.now() + 30_000) return { token: hit.token };
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: rt });
  access.set(rt, { token: t.access_token, exp: Date.now() + t.expires_in * 1000 });
  return { token: t.access_token, newRefresh: t.refresh_token && t.refresh_token !== rt ? t.refresh_token : undefined };
}

export type SpotifyNow = {
  playing: boolean;
  progressMs: number;
  durationMs: number;
  track: { name: string; artist: string; album: string | null; image: string | null };
  /** Spotify's own timestamp of the state (ms epoch). */
  at: number;
} | null;

/** What's playing right now on Spotify, or null if nothing. */
export async function currentlyPlaying(rt: string): Promise<{ now: SpotifyNow; newRefresh?: string }> {
  let { token, newRefresh } = await accessToken(rt);
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch("https://api.spotify.com/v1/me/player/currently-playing", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.status === 204) return { now: null, newRefresh };
    if (res.status === 401 && attempt === 0) {
      access.delete(rt);
      ({ token, newRefresh } = await accessToken(rt));
      continue;
    }
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new SpotifyError(res.status, j.error?.message || `Spotify ${res.status}`);
    }
    const j = await res.json();
    const item = j.item;
    if (!item || j.currently_playing_type !== "track") return { now: null, newRefresh };
    return {
      newRefresh,
      now: {
        playing: !!j.is_playing,
        progressMs: Number(j.progress_ms) || 0,
        durationMs: Number(item.duration_ms) || 0,
        at: Number(j.timestamp) || Date.now(),
        track: {
          name: item.name,
          artist: (item.artists ?? []).map((a: { name: string }) => a.name).join(", "),
          album: item.album?.name ?? null,
          image: item.album?.images?.[0]?.url ?? null,
        },
      },
    };
  }
  return { now: null, newRefresh };
}
