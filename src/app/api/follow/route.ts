import { NextRequest } from "next/server";
import { authed, error, json, rateLimited } from "@/lib/api";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(req: NextRequest) {
  const uid = await authed();
  if (typeof uid !== "string") return uid;
  const { userId, follow } = (await req.json().catch(() => ({}))) as { userId?: string; follow?: boolean };
  if (!userId || !UUID.test(userId) || userId === uid) return error("Invalid user.");
  if (rateLimited(`follow:${uid}`, 60, 60_000)) return error("Slow down a little.", 429);

  const supa = db();
  if (follow === false) {
    await supa.from("follows").delete().eq("follower_id", uid).eq("followee_id", userId);
  } else {
    const { data: blocked } = await supa
      .from("blocks")
      .select("blocker_id")
      .or(`and(blocker_id.eq.${userId},blocked_id.eq.${uid}),and(blocker_id.eq.${uid},blocked_id.eq.${userId})`)
      .limit(1);
    if (blocked?.length) return error("You can't follow this person.", 403);
    await supa.from("follows").upsert({ follower_id: uid, followee_id: userId });
  }
  const { data: back } = await supa
    .from("follows")
    .select("follower_id")
    .eq("follower_id", userId)
    .eq("followee_id", uid)
    .maybeSingle();
  return json({ following: follow !== false, mutual: follow !== false && !!back });
}
