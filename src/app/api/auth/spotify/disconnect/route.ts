import { json } from "@/lib/api";
import { SPOTIFY_COOKIE } from "@/lib/spotify";

export async function POST() {
  const res = json({ ok: true });
  res.cookies.delete(SPOTIFY_COOKIE);
  return res;
}
