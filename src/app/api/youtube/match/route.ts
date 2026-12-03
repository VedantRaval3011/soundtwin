import { NextRequest } from "next/server";
import { authed, error, json, rateLimited } from "@/lib/api";
import { env } from "@/lib/env";
import { cleanTitle, primaryArtist } from "@/lib/lyrics";
import { isoDuration, pickBest, type YtCandidate } from "@/lib/youtube";

export const dynamic = "force-dynamic";

const API = "https://www.googleapis.com/youtube/v3";
const DAY = 86400;

/**
 * Find a playable YouTube video for a track. Search costs 100 of the 10,000 daily
 * quota units, so results are cached for a day (Next.js data cache, shared by all users).
 */
export async function GET(req: NextRequest) {
  const uid = await authed();
  if (typeof uid !== "string") return uid;
  if (!env.youtubeKey) return error("YouTube isn't set up yet (YOUTUBE_API_KEY).", 503);
  if (rateLimited(`yt:${uid}`, 20, 60_000)) return error("Too many lookups. Wait a moment.", 429);

  const sp = req.nextUrl.searchParams;
  const track = (sp.get("track") ?? "").slice(0, 200);
  const artist = (sp.get("artist") ?? "").slice(0, 200);
  const duration = Number(sp.get("duration")) || null;
  if (!track || !artist) return error("track and artist are required");

  const q = `${primaryArtist(artist)} ${cleanTitle(track)} audio`;
  try {
    const search = await fetch(
      `${API}/search?${new URLSearchParams({ part: "snippet", type: "video", videoEmbeddable: "true", videoSyndicated: "true", maxResults: "6", q, key: env.youtubeKey })}`,
      { next: { revalidate: DAY } },
    );
    const sj = await search.json();
    if (!search.ok) {
      const reason = sj?.error?.errors?.[0]?.reason;
      return error(reason === "quotaExceeded" ? "Today's YouTube search limit is used up. Try again tomorrow." : "YouTube search failed.", 502);
    }
    const items = (sj.items ?? []) as { id: { videoId: string }; snippet: { title: string; channelTitle: string } }[];
    if (!items.length) return json({ video: null });

    const ids = items.map((i) => i.id.videoId).join(",");
    const det = await fetch(`${API}/videos?${new URLSearchParams({ part: "contentDetails,status", id: ids, key: env.youtubeKey })}`, {
      next: { revalidate: DAY },
    });
    const dj = await det.json();
    const info = new Map<string, { dur: number; embeddable: boolean }>(
      (dj.items ?? []).map((v: { id: string; contentDetails: { duration: string }; status: { embeddable: boolean } }) => [
        v.id,
        { dur: isoDuration(v.contentDetails.duration), embeddable: v.status?.embeddable !== false },
      ]),
    );
    const cands: YtCandidate[] = items
      .filter((i) => info.get(i.id.videoId)?.embeddable !== false)
      .map((i) => ({
        id: i.id.videoId,
        title: decode(i.snippet.title),
        channel: decode(i.snippet.channelTitle),
        durationSec: info.get(i.id.videoId)?.dur ?? 0,
      }));
    const best = pickBest(cands, track, artist, duration);
    return json({ video: best });
  } catch (e) {
    console.error("youtube match failed", e);
    return error("YouTube search failed.", 502);
  }
}

function decode(s: string) {
  return s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}
