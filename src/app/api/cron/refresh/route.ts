import { NextRequest } from "next/server";
import { error, json } from "@/lib/api";
import { env } from "@/lib/env";
import { db } from "@/lib/supabase";
import { refreshTaste } from "@/lib/refresh";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Nightly taste refresh (Vercel Cron, see vercel.json). Refreshes users active in
 * the last 14 days whose profile is older than 24 h, oldest first, until ~45 s pass.
 */
export async function GET(req: NextRequest) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return error("Unauthorized", 401);
  }
  const started = Date.now();
  const dayAgo = new Date(Date.now() - 24 * 3600_000).toISOString();
  const activeSince = new Date(Date.now() - 14 * 24 * 3600_000).toISOString();
  const { data } = await db()
    .from("taste_profiles")
    .select("user_id, refreshed_at, users!inner(last_seen_at)")
    .lt("refreshed_at", dayAgo)
    .gte("users.last_seen_at", activeSince)
    .order("refreshed_at", { ascending: true })
    .limit(50);

  let done = 0;
  const failed: string[] = [];
  for (const row of data ?? []) {
    if (Date.now() - started > 45_000) break;
    try {
      await refreshTaste(row.user_id);
      done++;
    } catch {
      failed.push(row.user_id);
    }
  }
  return json({ refreshed: done, failed: failed.length, pending: (data?.length ?? 0) - done - failed.length });
}
