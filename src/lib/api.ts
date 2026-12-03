import "server-only";
import { NextResponse } from "next/server";
import { getSessionUserId } from "./session";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Returns the user id or a 401 response. */
export async function authed(): Promise<string | NextResponse> {
  const uid = await getSessionUserId();
  return uid ?? error("Please log in.", 401);
}

/** Very small in-memory rate limiter (per serverless instance). Good enough for Phase 1. */
const hits = new Map<string, number[]>();
export function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  return list.length > max;
}
