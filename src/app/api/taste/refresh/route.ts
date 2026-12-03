import { authed, error, json, rateLimited } from "@/lib/api";
import { refreshTaste } from "@/lib/refresh";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  const uid = await authed();
  if (typeof uid !== "string") return uid;
  if (rateLimited(`refresh:${uid}`, 3, 10 * 60_000)) return error("You just refreshed. Try again in a few minutes.", 429);
  try {
    const r = await refreshTaste(uid);
    const { data: u } = await db().from("users").select("twin_id, twin_score").eq("id", uid).single();
    return json({ ok: true, ...r, twinScore: u?.twin_score ?? null });
  } catch (e) {
    console.error("taste refresh failed", e);
    return error("We couldn't read your Last.fm data right now. Please try again shortly.", 502);
  }
}
