import { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { error, json } from "@/lib/api";
import { env } from "@/lib/env";
import { db } from "@/lib/supabase";
import cities from "@/data/cities.json";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Row = [number, string, string, number, number, number];

/**
 * One-time city seed (same data as supabase/migrations/*_seed_cities_*.sql).
 * Open /api/admin/seed-cities?key=<CRON_SECRET> once. Safe to re-run: it upserts.
 */
export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("key") ?? "";
  const secret = env.cronSecret;
  const ok = !!secret && key.length === secret.length && timingSafeEqual(Buffer.from(key), Buffer.from(secret));
  if (!ok) return error("Unauthorized: add ?key=<your CRON_SECRET> to the link.", 401);

  const supa = db();
  const probe = await supa.from("cities").select("id", { count: "exact", head: true });
  if (probe.error) {
    return error(`The cities table isn't there yet. Run supabase/migrations/20261203000001_init.sql first. (${probe.error.message})`, 500);
  }

  const rows = (cities as Row[]).map(([id, name, country, lat, lng, population]) => ({ id, name, country, lat, lng, population }));
  const started = Date.now();
  for (let i = 0; i < rows.length; i += 1000) {
    const { error: e } = await supa.from("cities").upsert(rows.slice(i, i + 1000), { onConflict: "id", ignoreDuplicates: true });
    if (e) return error(`Stopped at row ${i}: ${e.message}. Open the link again to continue.`, 500);
  }
  const { count } = await supa.from("cities").select("id", { count: "exact", head: true });
  return json({ ok: true, cities_in_database: count, seconds: Math.round((Date.now() - started) / 100) / 10 });
}
