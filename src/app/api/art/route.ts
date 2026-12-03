import { NextRequest } from "next/server";
import { error } from "@/lib/api";

export const dynamic = "force-dynamic";

const ALLOWED = [/^i\.scdn\.co$/, /^lastfm\.freetls\.fastly\.net$/, /^lastfm-img\d*\.akamaized\.net$/, /(^|\.)last\.fm$/];

/**
 * Same-origin copy of Last.fm album art, so the player can read its colours
 * from a <canvas> (cross-origin images can't be read). Only Last.fm and Spotify image hosts.
 */
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("u") ?? "";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return error("Bad url");
  }
  if (url.protocol !== "https:" || !ALLOWED.some((r) => r.test(url.hostname))) return error("Host not allowed", 403);

  const res = await fetch(url, { next: { revalidate: 7 * 86400 } });
  // A redirect must not take us off Last.fm.
  if (!ALLOWED.some((r) => r.test(new URL(res.url || url).hostname))) return error("Host not allowed", 403);
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) return error("Image not found", 404);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > 3_000_000) return error("Image too large", 413);
  return new Response(buf, {
    headers: { "content-type": type, "cache-control": "public, max-age=604800, immutable" },
  });
}
