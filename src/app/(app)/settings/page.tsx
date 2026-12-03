import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/supabase";
import { SettingsForm } from "./SettingsForm";
import { env } from "@/lib/env";
import { readSpotifyCookie } from "@/lib/spotify";

export const dynamic = "force-dynamic";

export default async function Settings({ searchParams }: { searchParams: Promise<{ spotify?: string }> }) {
  const user = await requireUser();
  const { spotify: spotifyMsg } = await searchParams;
  const spotify = !env.spotifyEnabled ? "off" : (await readSpotifyCookie(user.id)) ? "connected" : "available";
  const { data: city } = user.city_id
    ? await db().from("cities").select("id, name, country").eq("id", user.city_id).maybeSingle()
    : { data: null };
  return (
    <div className="space-y-6">
      <Link href="/profile" className="text-sm text-muted hover:text-white">
        ← Profile
      </Link>
      <h1 className="text-3xl font-bold">Settings</h1>
      <SettingsForm
        initial={{
          display_name: user.display_name,
          hide_from_matching: user.hide_from_matching,
          hide_live_listening: user.hide_live_listening,
          private_mode: !!user.private_until && new Date(user.private_until) > new Date(),
          city,
          lastfm_username: user.lastfm_username,
        }}
        spotify={spotify}
        spotifyMsg={spotifyMsg ?? null}
      />
    </div>
  );
}
