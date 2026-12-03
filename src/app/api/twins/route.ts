import { NextRequest } from "next/server";
import { authed, error, json } from "@/lib/api";
import { getTwins } from "@/lib/twins";

export const dynamic = "force-dynamic";

/** Your SoundTwin + top 10 close matches. ?city=<id> filters to one city. */
export async function GET(req: NextRequest) {
  const uid = await authed();
  if (typeof uid !== "string") return uid;
  const city = Number(req.nextUrl.searchParams.get("city")) || null;
  try {
    const list = await getTwins(uid, { cityId: city });
    return json({ twin: list[0] ?? null, close: list.slice(1) });
  } catch {
    return error("Couldn't load your matches.", 500);
  }
}
