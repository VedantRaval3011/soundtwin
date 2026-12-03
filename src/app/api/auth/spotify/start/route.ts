import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { env } from "@/lib/env";
import { getSessionUserId } from "@/lib/session";
import { SPOTIFY_SCOPES, spotifyRedirectUri } from "@/lib/spotify";

export const dynamic = "force-dynamic";

/** Connect Spotify (optional, for exact lyric sync). Requires a SoundTwin login first. */
export async function GET(req: NextRequest) {
  if (!(await getSessionUserId())) return NextResponse.redirect(`${env.appUrl}/`);
  if (!env.spotifyEnabled) return NextResponse.redirect(`${env.appUrl}/settings?spotify=not_configured`);
  const next = req.nextUrl.searchParams.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/player";
  const state = randomBytes(16).toString("hex");
  const url = `https://accounts.spotify.com/authorize?${new URLSearchParams({
    client_id: env.spotifyClientId,
    response_type: "code",
    redirect_uri: spotifyRedirectUri(),
    scope: SPOTIFY_SCOPES,
    state,
  })}`;
  const res = NextResponse.redirect(url);
  const opts = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: 600 };
  res.cookies.set("st_sp_state", state, opts);
  res.cookies.set("st_sp_next", safeNext, opts);
  return res;
}
