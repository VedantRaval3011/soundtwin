import { NextRequest } from "next/server";
import { error, json } from "@/lib/api";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2) return json({ cities: [] });
  if (q.length > 60) return error("Query too long");
  const pattern = q.replace(/[%_\\]/g, (m) => `\\${m}`) + "%";
  const { data, error: e } = await db()
    .from("cities")
    .select("id, name, country, lat, lng, population")
    .ilike("name", pattern)
    .order("population", { ascending: false })
    .limit(12);
  if (e) return error("City search failed", 500);
  return json({ cities: data });
}
