import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sign, verify } from "./crypto";
import { env } from "./env";
import { db } from "./supabase";
import type { UserRow } from "./types";

export const SESSION_COOKIE = "st_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

type SessionPayload = { uid: string; exp: number };

export function makeSessionCookie(uid: string) {
  const token = sign<SessionPayload>({ uid, exp: Date.now() + MAX_AGE * 1000 }, env.sessionSecret);
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: MAX_AGE,
  };
}

export async function getSessionUserId(): Promise<string | null> {
  const store = await cookies();
  const p = verify<SessionPayload>(store.get(SESSION_COOKIE)?.value, env.sessionSecret);
  if (!p || p.exp < Date.now()) return null;
  return p.uid;
}

export async function getCurrentUser(): Promise<UserRow | null> {
  const uid = await getSessionUserId();
  if (!uid) return null;
  const { data } = await db().from("users").select("*").eq("id", uid).maybeSingle();
  return (data as UserRow) ?? null;
}

/** For pages: send logged-out visitors to the landing page, unfinished users to onboarding. */
export async function requireUser(opts: { allowOnboarding?: boolean } = {}): Promise<UserRow> {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  if (!opts.allowOnboarding && !user.onboarded_at) redirect("/onboarding");
  return user;
}
