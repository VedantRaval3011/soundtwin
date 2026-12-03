import { NextRequest, NextResponse } from "next/server";
import { getSession, getUserInfo } from "@/lib/lastfm";
import { encrypt } from "@/lib/crypto";
import { env } from "@/lib/env";
import { db } from "@/lib/supabase";
import { makeSessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  const state = req.nextUrl.searchParams.get("state");
  const expected = req.cookies.get("st_oauth_state")?.value;
  const fail = (reason: string) => NextResponse.redirect(`${env.appUrl}/?error=${encodeURIComponent(reason)}`);

  if (!token) return fail("Last.fm didn't send a login token. Please try again.");
  if (!state || !expected || state !== expected) return fail("Your login expired. Please try again.");

  try {
    const session = await getSession(token);
    const info = await getUserInfo(session.name).catch(() => null);
    const supa = db();
    const encKey = encrypt(session.key, env.encryptionKey);

    const { data: existing } = await supa.from("users").select("id").eq("lastfm_username", session.name).maybeSingle();
    let userId = existing?.id as string | undefined;
    if (userId) {
      await supa
        .from("users")
        .update({ lastfm_session_key: encKey, avatar_url: info?.image ?? null, last_seen_at: new Date().toISOString() })
        .eq("id", userId);
    } else {
      const { data, error } = await supa
        .from("users")
        .insert({
          lastfm_username: session.name,
          lastfm_session_key: encKey,
          display_name: info?.realname?.trim() || session.name,
          avatar_url: info?.image ?? null,
        })
        .select("id, onboarded_at")
        .single();
      if (error) throw error;
      userId = data.id;
    }

    const { data: u } = await supa.from("users").select("onboarded_at").eq("id", userId).single();
    const res = NextResponse.redirect(`${env.appUrl}${u?.onboarded_at ? "/home" : "/onboarding"}`);
    res.cookies.set(makeSessionCookie(userId!));
    res.cookies.delete("st_oauth_state");
    return res;
  } catch (e) {
    console.error("lastfm callback failed", e);
    return fail("We couldn't finish logging you in with Last.fm. Please try again.");
  }
}
