import "server-only";
import * as lf from "./lastfm";
import { db } from "./supabase";
import { normKey } from "./matching";
import { buildTaste, mergeRanked, rankFromScrobbles } from "./taste";
import { MIN_ARTISTS } from "./matching";
import { recomputeMatchesFor } from "./match-runner";
import { decrypt } from "./crypto";
import { env } from "./env";

const TAG_TTL_MS = 7 * 24 * 3600 * 1000;
const TAG_CONCURRENCY = 5;

/** Fetch tags for artists, using the shared 7-day cache. */
async function tagsFor(artists: { name: string; key: string }[]) {
  const supa = db();
  const keys = artists.map((a) => a.key);
  const { data: cached } = await supa.from("artist_tags").select("artist_key, tags, fetched_at").in("artist_key", keys);
  const out: Record<string, { name: string; count: number }[]> = {};
  const fresh = new Set<string>();
  for (const c of cached ?? []) {
    out[c.artist_key] = c.tags;
    if (Date.now() - new Date(c.fetched_at).getTime() < TAG_TTL_MS) fresh.add(c.artist_key);
  }
  const todo = artists.filter((a) => !fresh.has(a.key));
  const upserts: { artist_key: string; name: string; tags: unknown; fetched_at: string }[] = [];
  for (let i = 0; i < todo.length; i += TAG_CONCURRENCY) {
    await Promise.all(
      todo.slice(i, i + TAG_CONCURRENCY).map(async (a) => {
        try {
          const tags = await lf.getArtistTopTags(a.name);
          out[a.key] = tags;
          upserts.push({ artist_key: a.key, name: a.name, tags, fetched_at: new Date().toISOString() });
        } catch {
          /* keep stale tags if any; skip on error */
        }
      }),
    );
  }
  if (upserts.length) await supa.from("artist_tags").upsert(upserts);
  return out;
}

export type RefreshResult = { artistCount: number; scored: number; twinId: string | null };

/** Pull Last.fm data, rebuild the taste profile, recompute matches. */
export async function refreshTaste(userId: string): Promise<RefreshResult> {
  const supa = db();
  const { data: user, error } = await supa
    .from("users")
    .select("id, lastfm_username, lastfm_session_key, city_id, cities(lng)")
    .eq("id", userId)
    .single();
  if (error || !user) throw new Error("User not found");
  const name = user.lastfm_username as string;
  let sk: string | undefined;
  try {
    sk = decrypt(user.lastfm_session_key as string, env.encryptionKey);
  } catch {
    sk = undefined;
  }
  const cityLng = (user as unknown as { cities: { lng: number } | null }).cities?.lng ?? null;

  // Prefer the user's session key (works with private listening); fall back to public reads.
  const withSk = <T>(f: (sk?: string) => Promise<T>, empty: T) => f(sk).catch(() => (sk ? f(undefined) : Promise.reject())).catch(() => empty);

  const [info, year0, month0, tracks0, recent] = await Promise.all([
    lf.getUserInfo(name),
    withSk((k) => lf.getTopArtists(name, "12month", k), []),
    withSk((k) => lf.getTopArtists(name, "1month", k), []),
    withSk((k) => lf.getTopTracks(name, "12month", k), []),
    withSk((k) => lf.getRecentHistory(name, k, 1), []),
  ]);

  // New accounts may have nothing in the 12-month window yet; fall back to overall.
  let year = year0.length ? year0 : await withSk((k) => lf.getTopArtists(name, "overall", k), []);
  let month = month0;
  let tracks = tracks0.length ? tracks0 : await withSk((k) => lf.getTopTracks(name, "overall", k), []);

  // Last.fm's top charts lag behind for new or newly linked accounts. If they're thin,
  // count artists and tracks straight from the last ~1,000 scrobbles instead.
  let history = recent;
  const chartArtists = new Set([...year, ...month].map((a) => normKey(a.name))).size;
  if (chartArtists < MIN_ARTISTS) {
    history = await withSk((k) => lf.getRecentHistory(name, k, 5), recent);
    const all = rankFromScrobbles(history);
    const lastMonth = rankFromScrobbles(history, Math.floor(Date.now() / 1000) - 30 * 86400);
    year = mergeRanked(year, all.artists);
    month = mergeRanked(month, lastMonth.artists);
    tracks = mergeRanked(tracks, all.tracks);
  }
  const yearList = year;

  const artistSet = new Map<string, { name: string; key: string }>();
  for (const a of [...yearList, ...month]) artistSet.set(normKey(a.name), { name: a.name, key: normKey(a.name) });
  const tagsByArtist = await tagsFor([...artistSet.values()]);

  const taste = buildTaste({
    year: yearList,
    month,
    tracks,
    tagsByArtist,
    totalPlays: Math.max(info.playcount, history.length),
    registeredUnix: info.registered,
    recentUts: history.filter((t) => t.uts).slice(0, 500).map((t) => t.uts!),
    cityLng,
  });

  await supa.from("taste_profiles").upsert({
    user_id: userId,
    ...taste,
    sources: ["lastfm"],
    refreshed_at: new Date().toISOString(),
  });

  const latest = recent[0];
  if (latest) {
    await supa.from("now_playing").upsert({
      user_id: userId,
      track: latest.name,
      artist: latest.artist,
      artwork_url: latest.image,
      is_live: latest.nowPlaying,
      played_at: latest.uts ? new Date(latest.uts * 1000).toISOString() : new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }
  await supa
    .from("users")
    .update({ avatar_url: info.image, last_seen_at: new Date().toISOString() })
    .eq("id", userId);

  const m = await recomputeMatchesFor(userId);
  return { artistCount: taste.artist_count, scored: m.scored, twinId: m.twinId };
}
