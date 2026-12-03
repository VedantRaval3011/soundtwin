import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getSessionUserId } from "@/lib/session";
import { exchangeCode, spotifyCookie } from "@/lib/spotify";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const uid = await getSessionUserId();
  if (!uid) return NextResponse.redirect(`${env.appUrl}/`);
  const sp = req.nextUrl.searchParams;
  const next = req.cookies.get("st_sp_next")?.value || "/player";
  const back = (msg: string) => NextResponse.redirect(`${env.appUrl}/settings?spotify=${encodeURIComponent(msg)}`);

  if (sp.get("error")) return back(sp.get("error") === "access_denied" ? "cancelled" : "error");
  const code = sp.get("code");
  const state = sp.get("state");
  if (!code || !state || state !== req.cookies.get("st_sp_state")?.value) return back("expired");

  try {
    const t = await exchangeCode(code);
    if (!t.refresh_token) return back("error");
    const res = NextResponse.redirect(`${env.appUrl}${next}`);
    res.cookies.set(spotifyCookie(uid, t.refresh_token));
    res.cookies.delete("st_sp_state");
    res.cookies.delete("st_sp_next");
    return res;
  } catch (e) {
    console.error("spotify callback failed", e);
    return back("error");
  }
}
