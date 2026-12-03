import { authed, error, json } from "@/lib/api";
import { getRecentTracks } from "@/lib/lastfm";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** Is Spotify → Last.fm scrobbling working? Returns the user's latest scrobble as proof. */
export async function GET() {
  const uid = await authed();
  if (typeof uid !== "string") return uid;
  const { data: u } = await db().from("users").select("lastfm_username").eq("id", uid).single();
  if (!u) return error("User not found", 404);
  try {
    const recent = await getRecentTracks(u.lastfm_username, 5);
    const t = recent[0];
    if (!t) return json({ linked: false });
    return json({
      linked: true,
      track: { name: t.name, artist: t.artist, image: t.image, nowPlaying: t.nowPlaying, uts: t.uts },
    });
  } catch {
    return error("Couldn't reach Last.fm. Try again in a moment.", 502);
  }
}
