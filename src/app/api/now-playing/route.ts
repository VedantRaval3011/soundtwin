import { authed, error, json } from "@/lib/api";
import { getRecentTracks, getTrackInfo } from "@/lib/lastfm";
import { decrypt } from "@/lib/crypto";
import { env } from "@/lib/env";
import { db } from "@/lib/supabase";
import { currentlyPlaying, readSpotifyCookie, spotifyCookie, SpotifyError } from "@/lib/spotify";

export const dynamic = "force-dynamic";

export type NowPlayingPayload = {
  live: boolean;
  track: { name: string; artist: string; album: string | null; image: string | null } | null;
  /** Estimated playback start (ms epoch, server clock). Only for live tracks. */
  startedAt: number | null;
  durationMs: number;
  /** "spotify" = exact, "chain" = from the previous scrobble, "detected" = when we first saw it. */
  startSource: "spotify" | "chain" | "detected" | null;
  /** Spotify only: playback is paused at progressMs. */
  paused: boolean;
  progressMs: number | null;
  source: "spotify" | "lastfm";
  /** Is a Spotify connection set up on the server, and is it connected on this device? */
  spotify: "connected" | "available" | "off";
  spotifyError?: string;
  serverNow: number;
};

const CACHE_MS = 7000;
const cache = new Map<string, { at: number; payload: NowPlayingPayload }>();

/**
 * Your current track from Last.fm, with an estimate of when it started so lyrics can sync.
 *
 * Last.fm doesn't report playback position. We estimate the start time:
 *  1. If you've been listening continuously, the current track began when the previous
 *     scrobble ended (scrobble time + its length).
 *  2. Otherwise, the first time we saw it as "now playing".
 * The player lets you nudge the sync if it's off.
 */
export async function GET() {
  const uid = await authed();
  if (typeof uid !== "string") return uid;

  /* ── 1. Spotify (exact position) if connected on this device ── */
  const rt = env.spotifyEnabled ? await readSpotifyCookie(uid) : null;
  const spotify: NowPlayingPayload["spotify"] = !env.spotifyEnabled ? "off" : rt ? "connected" : "available";
  let spotifyError: string | undefined;
  if (rt) {
    try {
      const { now, newRefresh } = await currentlyPlaying(rt);
      if (now) {
        const t = Date.now();
        const res = json({
          live: true,
          track: now.track,
          startedAt: t - now.progressMs,
          durationMs: now.durationMs,
          startSource: "spotify",
          paused: !now.playing,
          progressMs: now.progressMs,
          source: "spotify",
          spotify,
          serverNow: t,
        } satisfies NowPlayingPayload);
        if (newRefresh) res.cookies.set(spotifyCookie(uid, newRefresh));
        return res;
      }
    } catch (e) {
      spotifyError =
        e instanceof SpotifyError && e.status === 403
          ? "Spotify blocked this account. Add your Spotify email under User Management in the Spotify developer dashboard."
          : "Couldn't reach Spotify, so we're using Last.fm.";
    }
  }

  /* ── 2. Last.fm (estimated position) ── */
  const hit = cache.get(uid);
  if (hit && Date.now() - hit.at < CACHE_MS) return json({ ...hit.payload, spotify, spotifyError, serverNow: Date.now() });

  const supa = db();
  const [{ data: u }, { data: stored }] = await Promise.all([
    supa.from("users").select("lastfm_username, lastfm_session_key").eq("id", uid).single(),
    supa.from("now_playing").select("track, artist, is_live, played_at").eq("user_id", uid).maybeSingle(),
  ]);
  if (!u) return error("User not found", 404);

  let sk: string | undefined;
  try {
    sk = decrypt(u.lastfm_session_key, env.encryptionKey);
  } catch {
    sk = undefined;
  }

  let recent;
  try {
    recent = await getRecentTracks(u.lastfm_username, 3, sk).catch(() => getRecentTracks(u.lastfm_username, 3));
  } catch {
    return error("Couldn't reach Last.fm right now.", 502);
  }

  const now = Date.now();
  const cur = recent[0];
  const base = { paused: false, progressMs: null, source: "lastfm" as const, spotify, spotifyError };
  let payload: NowPlayingPayload = { ...base, live: false, track: null, startedAt: null, durationMs: 0, startSource: null, serverNow: now };

  if (cur) {
    const info = await getTrackInfo(cur.artist, cur.name);
    const track = { name: cur.name, artist: cur.artist, album: cur.album || info.album, image: cur.image || info.image };

    if (cur.nowPlaying) {
      const same = stored?.is_live && stored.track === cur.name && stored.artist === cur.artist && stored.played_at;
      let startedAt: number;
      let startSource: "spotify" | "chain" | "detected";
      if (same) {
        startedAt = new Date(stored!.played_at!).getTime();
        startSource = "chain";
      } else {
        // Try chaining from the previous scrobble.
        const prev = recent.find((t) => !t.nowPlaying && t.uts);
        let chained: number | null = null;
        if (prev?.uts && info.durationMs) {
          const prevInfo = await getTrackInfo(prev.artist, prev.name);
          if (prevInfo.durationMs) {
            const prevEnd = prev.uts * 1000 + prevInfo.durationMs;
            if (prevEnd <= now + 2000 && prevEnd >= now - info.durationMs) chained = Math.min(prevEnd, now);
          }
        }
        startedAt = chained ?? now - 2000; // Last.fm usually reports "now playing" a couple of seconds late
        startSource = chained ? "chain" : "detected";
        await supa.from("now_playing").upsert({
          user_id: uid,
          track: cur.name,
          artist: cur.artist,
          artwork_url: track.image,
          is_live: true,
          played_at: new Date(startedAt).toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
      payload = { ...base, live: true, track, startedAt, durationMs: info.durationMs, startSource, serverNow: now };
    } else {
      if (stored?.is_live || stored?.track !== cur.name) {
        await supa.from("now_playing").upsert({
          user_id: uid,
          track: cur.name,
          artist: cur.artist,
          artwork_url: track.image,
          is_live: false,
          played_at: cur.uts ? new Date(cur.uts * 1000).toISOString() : new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
      payload = { ...base, live: false, track, startedAt: null, durationMs: info.durationMs, startSource: null, serverNow: now };
    }
  }

  cache.set(uid, { at: now, payload });
  return json(payload);
}
