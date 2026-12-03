import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/supabase";
import { SettingsForm } from "./SettingsForm";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const user = await requireUser();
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
      />
    </div>
  );
}
