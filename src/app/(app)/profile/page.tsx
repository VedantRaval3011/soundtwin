import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/supabase";
import { getProfile, getPublicUser } from "@/lib/twins";
import { topTags } from "@/lib/taste";
import { RefreshButton } from "@/components/Buttons";
import { ArtistTile, Avatar, Card, countryName, SectionTitle, timeAgo } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Profile() {
  const user = await requireUser();
  const supa = db();
  const [profile, twin, followers, following, city] = await Promise.all([
    getProfile(user.id),
    user.twin_id ? getPublicUser(user.twin_id) : Promise.resolve(null),
    supa.from("follows").select("*", { count: "exact", head: true }).eq("followee_id", user.id),
    supa.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", user.id),
    user.city_id ? supa.from("cities").select("name, country").eq("id", user.city_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const tags = profile ? topTags(profile.tag_vector, 10) : [];

  return (
    <div className="space-y-8">
      <section className="flex flex-col items-center text-center">
        <Avatar name={user.display_name} src={user.avatar_url} size={96} />
        <h1 className="mt-4 text-3xl font-bold">{user.display_name}</h1>
        <p className="text-sm text-muted">
          <a href={`https://www.last.fm/user/${encodeURIComponent(user.lastfm_username)}`} target="_blank" rel="noreferrer" className="hover:text-white">
            @{user.lastfm_username}
          </a>
          {city.data ? ` · ${city.data.name}, ${countryName(city.data.country)}` : ""}
        </p>
        <div className="mt-4 flex gap-6 text-sm">
          <span>
            <b className="font-display text-lg">{followers.count ?? 0}</b> <span className="text-muted">followers</span>
          </span>
          <span>
            <b className="font-display text-lg">{following.count ?? 0}</b> <span className="text-muted">following</span>
          </span>
          {profile && (
            <span>
              <b className="font-display text-lg">{profile.plays_per_month.toLocaleString()}</b> <span className="text-muted">plays / mo</span>
            </span>
          )}
        </div>
        <div className="mt-5 flex gap-3">
          <Link href="/settings" className="rounded-full border border-line bg-raised px-5 py-2.5 text-sm font-semibold">
            Settings
          </Link>
        </div>
      </section>

      {twin && user.twin_score != null && (
        <Link href={`/twins/${twin.id}`}>
          <Card className="flex items-center gap-4 p-4 transition hover:border-white/20">
            <Avatar name={twin.display_name} src={twin.avatar_url} size={48} ring />
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-widest text-muted">Your SoundTwin</p>
              <p className="truncate font-semibold">{twin.display_name}</p>
            </div>
            <span className="font-display text-2xl font-bold text-lime">{user.twin_score}%</span>
          </Card>
        </Link>
      )}

      {tags.length > 0 && (
        <section>
          <SectionTitle>Your genres</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {tags.map((t) => (
              <span
                key={t.tag}
                className="rounded-full border border-line px-3 py-1.5 text-sm capitalize"
                style={{ background: `rgba(198,255,61,${0.05 + t.value * 0.2})` }}
              >
                {t.tag}
              </span>
            ))}
          </div>
        </section>
      )}

      {profile && (
        <section>
          <SectionTitle>Top artists</SectionTitle>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {profile.top_artists.slice(0, 10).map((a) => (
              <div key={a.key}>
                <ArtistTile name={a.name} size={120} />
                <p className="mt-1.5 truncate text-sm">{a.name}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div>
          <p className="font-semibold">Taste data</p>
          <p className="text-sm text-muted">
            {profile ? `Last updated ${timeAgo(profile.refreshed_at)} · refreshes daily` : "Not imported yet"}
          </p>
        </div>
        <RefreshButton />
      </Card>
    </div>
  );
}
