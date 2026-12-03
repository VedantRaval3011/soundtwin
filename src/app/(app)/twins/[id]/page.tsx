import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getFollowState, getMatch, getProfile, getPublicUser } from "@/lib/twins";
import { twinScore, WEIGHTS } from "@/lib/matching";
import { topTags } from "@/lib/taste";
import { FollowButton } from "@/components/Buttons";
import { ArtistTile, Avatar, Card, countryName, MatchRing, SectionTitle, spotifySearch } from "@/components/ui";
import type { RankedArtist, RankedTrack } from "@/lib/types";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

export default async function Compare({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  if (id === me.id) redirect("/profile");

  const [other, mine, theirs, stored, follow] = await Promise.all([
    getPublicUser(id),
    getProfile(me.id),
    getProfile(id),
    getMatch(me.id, id),
    getFollowState(me.id, id),
  ]);
  if (!other || !mine || !theirs) notFound();
  // People who hid themselves from matching can only be compared by mutual friends.
  if (other.hide_from_matching && !follow.mutual) notFound();

  // Prefer the stored score; compute live if this pair hasn't been scored (e.g. one side is still learning).
  const live = stored ? null : twinScore(mine, theirs);
  const m = stored ?? { ...live!, shared_artists: live!.shared_artists, shared_tracks: live!.shared_tracks };
  const sharedA = new Set(m.shared_artists);
  const sharedT = new Set(m.shared_tracks);

  const myRecent = new Set(mine.recent_artists.map((a) => a.key));
  const bothThisMonth = theirs.recent_artists.filter((a) => myRecent.has(a.key)).slice(0, 5);

  const myTags = topTags(mine.tag_vector, 12);
  const theirTags = topTags(theirs.tag_vector, 12);
  const tagUnion = [...new Set([...myTags.slice(0, 6), ...theirTags.slice(0, 6)].map((t) => t.tag))];
  const tv = (list: { tag: string; value: number }[], t: string) => list.find((x) => x.tag === t)?.value ?? 0;
  const genres = tagUnion
    .map((t) => ({ tag: t, me: tv(myTags, t), them: tv(theirTags, t) }))
    .sort((a, b) => Math.min(b.me, b.them) - Math.min(a.me, a.them) || b.me + b.them - (a.me + a.them))
    .slice(0, 8);

  const breakdown = [
    { label: "Artists", value: m.artist_score, weight: WEIGHTS.artists },
    { label: "Genres", value: m.genre_score, weight: WEIGHTS.genres },
    { label: "Tracks", value: m.track_score, weight: WEIGHTS.tracks },
    { label: "Rhythm", value: m.rhythm_score, weight: WEIGHTS.rhythm },
  ];

  return (
    <div className="space-y-8">
      <Link href="/twins" className="text-sm text-muted hover:text-white">
        ← Twins
      </Link>

      <section className="flex flex-col items-center text-center slide-up">
        <div className="flex items-center gap-4">
          <Avatar name={me.display_name} src={me.avatar_url} size={64} />
          <MatchRing score={m.score} size={128} />
          <Avatar name={other.display_name} src={other.avatar_url} size={64} />
        </div>
        <h1 className="mt-4 text-2xl font-bold">
          You &amp; {other.display_name}
        </h1>
        <p className="text-sm text-muted">
          <a href={`https://www.last.fm/user/${encodeURIComponent(other.lastfm_username)}`} target="_blank" rel="noreferrer" className="hover:text-white">
            @{other.lastfm_username}
          </a>
          {other.city ? ` · ${other.city.name}, ${countryName(other.city.country)}` : ""}
        </p>
        <div className="mt-4">
          <FollowButton userId={other.id} initial={follow.following} followsYou={follow.followsYou} />
        </div>
        {bothThisMonth.length > 0 && (
          <p className="mt-5 rounded-full border border-violet/40 bg-violet/10 px-4 py-2 text-sm">
            🔁 You both have <span className="font-semibold">{bothThisMonth.map((a) => a.name).join(", ")}</span> on repeat this month
          </p>
        )}
      </section>

      <section>
        <SectionTitle>Score breakdown</SectionTitle>
        <Card className="space-y-3 p-4">
          {breakdown.map((b) => (
            <div key={b.label}>
              <div className="mb-1 flex justify-between text-sm">
                <span>
                  {b.label} <span className="text-muted">· {Math.round(b.weight * 100)}% of score</span>
                </span>
                <span className="font-display font-semibold">{Math.round(b.value * 100)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-raised">
                <div className="h-full rounded-full bg-lime" style={{ width: `${Math.round(b.value * 100)}%` }} />
              </div>
            </div>
          ))}
          {"bonus" in m && (m as { bonus: number }).bonus > 0 && <p className="text-sm text-lime">+5 bonus: same Wrapped personality</p>}
        </Card>
      </section>

      {genres.length > 0 && (
        <section>
          <SectionTitle
            action={
              <span className="flex items-center gap-3 text-xs text-muted">
                <span className="flex items-center gap-1">
                  <i className="inline-block h-2 w-2 rounded-full bg-violet" /> You
                </span>
                <span className="flex items-center gap-1">
                  <i className="inline-block h-2 w-2 rounded-full bg-pink" /> {other.display_name}
                </span>
              </span>
            }
          >
            Genre overlap
          </SectionTitle>
          <Card className="space-y-3 p-4">
            {genres.map((g) => (
              <div key={g.tag} className="grid grid-cols-[1fr_7rem_1fr] items-center gap-2 text-sm">
                <div className="flex h-2 justify-end overflow-hidden rounded-full bg-raised">
                  <div className="h-full rounded-full bg-violet" style={{ width: `${g.me * 100}%` }} />
                </div>
                <span className="truncate text-center capitalize">{g.tag}</span>
                <div className="h-2 overflow-hidden rounded-full bg-raised">
                  <div className="h-full rounded-full bg-pink" style={{ width: `${g.them * 100}%` }} />
                </div>
              </div>
            ))}
          </Card>
        </section>
      )}

      <section>
        <SectionTitle>
          Top artists <span className="text-sm font-normal text-muted">· {sharedA.size} shared</span>
        </SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <ArtistColumn title="You" list={mine.top_artists.slice(0, 15)} shared={sharedA} />
          <ArtistColumn title={other.display_name} list={theirs.top_artists.slice(0, 15)} shared={sharedA} />
        </div>
      </section>

      <section>
        <SectionTitle>
          Top tracks <span className="text-sm font-normal text-muted">· {sharedT.size} shared</span>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-2">
          <TrackColumn title="You" list={mine.top_tracks.slice(0, 10)} shared={sharedT} />
          <TrackColumn title={other.display_name} list={theirs.top_tracks.slice(0, 10)} shared={sharedT} />
        </div>
      </section>
    </div>
  );
}

function ArtistColumn({ title, list, shared }: { title: string; list: RankedArtist[]; shared: Set<string> }) {
  return (
    <Card className="p-3">
      <p className="mb-2 truncate px-1 text-xs font-semibold uppercase tracking-wider text-muted">{title}</p>
      <ol className="space-y-1">
        {list.map((a, i) => {
          const s = shared.has(a.key);
          return (
            <li key={a.key} className={`flex items-center gap-2 rounded-lg px-1 py-1 ${s ? "bg-lime/10" : ""}`}>
              <span className="w-4 text-right text-xs text-muted">{i + 1}</span>
              <ArtistTile name={a.name} size={28} highlight={s} />
              <span className={`truncate text-sm ${s ? "font-semibold text-lime" : ""}`}>{a.name}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function TrackColumn({ title, list, shared }: { title: string; list: RankedTrack[]; shared: Set<string> }) {
  return (
    <Card className="p-3">
      <p className="mb-2 truncate px-1 text-xs font-semibold uppercase tracking-wider text-muted">{title}</p>
      {list.length === 0 && <p className="px-1 text-sm text-muted">No top tracks yet.</p>}
      <ol className="space-y-1">
        {list.map((t, i) => {
          const s = shared.has(t.key);
          return (
            <li key={t.key} className={`flex items-center gap-2 rounded-lg px-1 py-1.5 ${s ? "bg-lime/10" : ""}`}>
              <span className="w-4 text-right text-xs text-muted">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className={`truncate text-sm ${s ? "font-semibold text-lime" : ""}`}>{t.name}</p>
                <p className="truncate text-xs text-muted">{t.artist}</p>
              </div>
              <a href={spotifySearch(`${t.name} ${t.artist}`)} target="_blank" rel="noreferrer" className="shrink-0 text-xs text-muted underline-offset-2 hover:text-white hover:underline">
                Open in Spotify
              </a>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
