import { NextRequest } from "next/server";
import { authed, error, json } from "@/lib/api";
import { db } from "@/lib/supabase";
import { removeFromMatching, recomputeMatchesFor } from "@/lib/match-runner";
import { SESSION_COOKIE } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Update city, privacy flags, display name, or finish onboarding. */
export async function PATCH(req: NextRequest) {
  const uid = await authed();
  if (typeof uid !== "string") return uid;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};

  if ("city_id" in body) {
    const id = Number(body.city_id);
    if (!Number.isInteger(id)) return error("Pick a city from the list.");
    const { data: c } = await db().from("cities").select("id").eq("id", id).maybeSingle();
    if (!c) return error("Unknown city.");
    patch.city_id = id;
  }
  if ("display_name" in body) {
    const name = String(body.display_name ?? "").replace(/[<>]/g, "").trim().slice(0, 40);
    if (!name) return error("Name can't be empty.");
    patch.display_name = name;
  }
  for (const k of ["hide_from_matching", "hide_live_listening"] as const) {
    if (k in body) patch[k] = Boolean(body[k]);
  }
  if ("private_mode" in body) {
    patch.private_until = body.private_mode ? new Date(Date.now() + 3600_000).toISOString() : null;
  }
  if (body.onboarded === true) patch.onboarded_at = new Date().toISOString();
  if (!Object.keys(patch).length) return error("Nothing to update.");

  const { data: before } = await db().from("users").select("hide_from_matching").eq("id", uid).single();
  const { error: e } = await db().from("users").update(patch).eq("id", uid);
  if (e) return error("Couldn't save your settings.", 500);

  if ("hide_from_matching" in patch && patch.hide_from_matching !== before?.hide_from_matching) {
    if (patch.hide_from_matching) await removeFromMatching(uid);
    else await recomputeMatchesFor(uid);
  }
  return json({ ok: true });
}

/** Delete the account and every row that belongs to it (cascades). */
export async function DELETE() {
  const uid = await authed();
  if (typeof uid !== "string") return uid;
  await removeFromMatching(uid);
  const { error: e } = await db().from("users").delete().eq("id", uid);
  if (e) return error("Couldn't delete your account. Please try again.", 500);
  const res = json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
