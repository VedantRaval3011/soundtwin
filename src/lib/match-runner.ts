import "server-only";
import { db } from "./supabase";
import { MIN_ARTISTS, sharesAtLeast, twinScore, type ScoreInput } from "./matching";
import type { TasteProfile } from "./types";

const PREFILTER_ABOVE = 20_000; // past this many users, only score candidates sharing ≥3 top artists
const PAGE = 1000;

type Candidate = ScoreInput & { user_id: string; artist_count: number };

async function loadCandidates(excludeId: string): Promise<Candidate[]> {
  const out: Candidate[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db()
      .from("taste_profiles")
      .select(
        "user_id, top_artists, top_tracks, tag_vector, plays_per_month, hours_histogram, wrapped_tag, artist_count, users!inner(hide_from_matching, onboarded_at)",
      )
      .neq("user_id", excludeId)
      .gte("artist_count", MIN_ARTISTS)
      .eq("users.hide_from_matching", false)
      .not("users.onboarded_at", "is", null)
      .range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...((data ?? []) as unknown as Candidate[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

/**
 * Score one user against everyone, store both directions in `matches`,
 * update twin_id/twin_score on every affected user, and notify people whose twin changed.
 */
export async function recomputeMatchesFor(userId: string): Promise<{ scored: number; twinId: string | null }> {
  const supa = db();
  const { data: me } = await supa
    .from("taste_profiles")
    .select("*, users!inner(hide_from_matching)")
    .eq("user_id", userId)
    .single();
  if (!me) return { scored: 0, twinId: null };
  const profile = me as unknown as TasteProfile & { users: { hide_from_matching: boolean } };

  // Not eligible: remove this user from everyone's lists.
  if (profile.artist_count < MIN_ARTISTS || profile.users.hide_from_matching) {
    await removeFromMatching(userId);
    return { scored: 0, twinId: null };
  }

  let candidates = await loadCandidates(userId);
  if (candidates.length > PREFILTER_ABOVE) {
    candidates = candidates.filter((c) => sharesAtLeast(profile.top_artists, c.top_artists, 3));
  }

  const now = new Date().toISOString();
  const rows: Record<string, unknown>[] = [];
  const scores = new Map<string, number>();
  for (const c of candidates) {
    const r = twinScore(profile, c);
    scores.set(c.user_id, r.score);
    const base = {
      score: r.score,
      artist_score: r.artist_score,
      track_score: r.track_score,
      genre_score: r.genre_score,
      rhythm_score: r.rhythm_score,
      shared_artists: r.shared_artists.slice(0, 50),
      shared_tracks: r.shared_tracks.slice(0, 50),
      computed_at: now,
    };
    rows.push({ user_id: userId, other_id: c.user_id, ...base }, { user_id: c.user_id, other_id: userId, ...base });
  }
  for (let i = 0; i < rows.length; i += 1000) {
    const { error } = await supa.from("matches").upsert(rows.slice(i, i + 1000));
    if (error) throw error;
  }
  // Drop stale matches with users who are no longer candidates (hid themselves, left, pre-filtered out).
  const keep = new Set(candidates.map((c) => c.user_id));
  const { data: existing } = await supa.from("matches").select("other_id").eq("user_id", userId);
  const stale = (existing ?? []).map((r) => r.other_id as string).filter((id) => !keep.has(id));
  if (stale.length) {
    await supa.from("matches").delete().eq("user_id", userId).in("other_id", stale);
    await supa.from("matches").delete().eq("other_id", userId).in("user_id", stale);
  }

  // My twin.
  const myTwin = [...scores.entries()].sort((a, b) => b[1] - a[1])[0];
  await setTwin(userId, myTwin?.[0] ?? null, myTwin?.[1] ?? null);

  // Others: did I become their twin, or did I (their twin) drop?
  if (candidates.length) {
    const ids = candidates.map((c) => c.user_id);
    for (let i = 0; i < ids.length; i += 500) {
      const { data: others } = await supa.from("users").select("id, twin_id, twin_score").in("id", ids.slice(i, i + 500));
      for (const o of others ?? []) {
        const s = scores.get(o.id)!;
        if (o.twin_id !== userId && (o.twin_score == null || s > o.twin_score)) {
          await setTwin(o.id, userId, s);
        } else if (o.twin_id === userId && s !== o.twin_score) {
          await recomputeTopFor(o.id);
        }
      }
    }
  }
  return { scored: candidates.length, twinId: myTwin?.[0] ?? null };
}

async function recomputeTopFor(userId: string) {
  const { data } = await db()
    .from("matches")
    .select("other_id, score")
    .eq("user_id", userId)
    .order("score", { ascending: false })
    .limit(1)
    .maybeSingle();
  await setTwin(userId, data?.other_id ?? null, data?.score ?? null);
}

async function setTwin(userId: string, twinId: string | null, score: number | null) {
  const supa = db();
  const { data: cur } = await supa.from("users").select("twin_id").eq("id", userId).single();
  await supa.from("users").update({ twin_id: twinId, twin_score: score }).eq("id", userId);
  if (twinId && cur?.twin_id !== twinId) {
    await supa.from("notifications").insert({
      user_id: userId,
      kind: "new_twin",
      payload: { twin_id: twinId, score },
    });
  }
}

export async function removeFromMatching(userId: string) {
  const supa = db();
  const { data: affected } = await supa.from("users").select("id").eq("twin_id", userId);
  await supa.from("matches").delete().or(`user_id.eq.${userId},other_id.eq.${userId}`);
  await supa.from("users").update({ twin_id: null, twin_score: null }).eq("id", userId);
  for (const a of affected ?? []) await recomputeTopFor(a.id);
}
