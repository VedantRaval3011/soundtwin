import { authed, error, json } from "@/lib/api";
import { getRecentTracks, getUserInfo, LastfmError } from "@/lib/lastfm";
import { decrypt } from "@/lib/crypto";
import { env } from "@/lib/env";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * Is Spotify → Last.fm scrobbling working? Returns the user's latest scrobble as proof.
 * Reads with the user's own session key, so a private "recent listening" setting doesn't hide it.
 */
export async function GET() {
  const uid = await authed();
  if (typeof uid !== "string") return uid;
  const { data: u } = await db().from("users").select("lastfm_username, lastfm_session_key").eq("id", uid).single();
  if (!u) return error("User not found", 404);

  let sk: string | undefined;
  try {
    sk = decrypt(u.lastfm_session_key, env.encryptionKey);
  } catch {
    sk = undefined; // fall back to a public read
  }

  try {
    let recent;
    try {
      recent = await getRecentTracks(u.lastfm_username, 5, sk);
    } catch (e) {
      // Session key revoked or invalid → retry as a public read.
      if (sk && e instanceof LastfmError && [4, 9, 13, 14, 26].includes(e.code)) recent = await getRecentTracks(u.lastfm_username, 5);
      else throw e;
    }
    const t = recent[0];
    if (t) {
      return json({
        linked: true,
        username: u.lastfm_username,
        track: { name: t.name, artist: t.artist, image: t.image, nowPlaying: t.nowPlaying, uts: t.uts },
      });
    }
    const info = await getUserInfo(u.lastfm_username).catch(() => null);
    return json({ linked: false, username: u.lastfm_username, playcount: info?.playcount ?? 0 });
  } catch (e) {
    console.error("onboarding check failed", e);
    if (e instanceof LastfmError && e.code === 17) {
      return json({ linked: false, username: u.lastfm_username, privateListening: true });
    }
    return error(`Couldn't reach Last.fm${e instanceof LastfmError ? ` (error ${e.code}: ${e.message})` : ""}. Try again in a moment.`, 502);
  }
}
