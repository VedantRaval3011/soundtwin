import "server-only";
import { db } from "./supabase";
import type { MatchRow, TasteProfile } from "./types";

export type PublicUser = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  lastfm_username: string;
  city: { id: number; name: string; country: string } | null;
};

export type TwinEntry = MatchRow & { other: PublicUser };

const USER_FIELDS = "id, display_name, avatar_url, lastfm_username, city:cities(id, name, country)";

/** Twin + top 10 close matches (11 rows), optionally only people in one city. */
export async function getTwins(userId: string, opts: { cityId?: number | null; limit?: number } = {}): Promise<TwinEntry[]> {
  let q = db()
    .from("matches")
    .select(`*, other:users!matches_other_id_fkey!inner(${USER_FIELDS}, hide_from_matching)`)
    .eq("user_id", userId)
    .eq("other.hide_from_matching", false)
    .order("score", { ascending: false })
    .order("artist_score", { ascending: false })
    .limit(opts.limit ?? 11);
  if (opts.cityId) q = q.eq("other.city_id", opts.cityId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as unknown as TwinEntry[];
}

export async function getProfile(userId: string): Promise<TasteProfile | null> {
  const { data } = await db().from("taste_profiles").select("*").eq("user_id", userId).maybeSingle();
  return (data as TasteProfile) ?? null;
}

export async function getPublicUser(userId: string): Promise<(PublicUser & { hide_from_matching: boolean }) | null> {
  const { data } = await db().from("users").select(`${USER_FIELDS}, hide_from_matching`).eq("id", userId).maybeSingle();
  return (data as unknown as PublicUser & { hide_from_matching: boolean }) ?? null;
}

export async function getMatch(userId: string, otherId: string): Promise<MatchRow | null> {
  const { data } = await db().from("matches").select("*").eq("user_id", userId).eq("other_id", otherId).maybeSingle();
  return (data as MatchRow) ?? null;
}

export async function getFollowState(userId: string, otherId: string) {
  const { data } = await db()
    .from("follows")
    .select("follower_id, followee_id")
    .or(`and(follower_id.eq.${userId},followee_id.eq.${otherId}),and(follower_id.eq.${otherId},followee_id.eq.${userId})`);
  const following = !!data?.some((r) => r.follower_id === userId);
  const followsYou = !!data?.some((r) => r.follower_id === otherId);
  return { following, followsYou, mutual: following && followsYou };
}

export async function getNowPlaying(userId: string) {
  const { data } = await db().from("now_playing").select("*").eq("user_id", userId).maybeSingle();
  return data as { track: string; artist: string; artwork_url: string | null; is_live: boolean; played_at: string } | null;
}

export async function getUnreadNotifications(userId: string) {
  const { data } = await db()
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(5);
  return data ?? [];
}

export async function markNotificationsRead(userId: string, kind: string) {
  await db().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).eq("kind", kind).is("read_at", null);
}
