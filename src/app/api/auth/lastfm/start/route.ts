import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { authUrl } from "@/lib/lastfm";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Redirect to Last.fm. A one-time state value in the callback URL + cookie guards against login CSRF. */
export async function GET() {
  const state = randomBytes(16).toString("hex");
  const cb = `${env.appUrl}/api/auth/lastfm/callback?state=${state}`;
  const res = NextResponse.redirect(authUrl(cb));
  res.cookies.set("st_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
