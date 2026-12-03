import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getNowPlaying, getProfile, getTwins, getUnreadNotifications, getPublicUser, markNotificationsRead } from "@/lib/twins";
import { MIN_ARTISTS } from "@/lib/matching";
import { MatchCard, TwinHero } from "@/components/TwinCards";
import { LearningState, NoMatchesState } from "@/components/States";
import { ArtistTile, Avatar, Card, SectionTitle, spotifySearch, timeAgo } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await requireUser();
  const [profile, twins, np, notes] = await Promise.all([
    getProfile(user.id),
    user.hide_from_matching ? Promise.resolve([]) : getTwins(user.id),
    getNowPlaying(user.id),
    getUnreadNotifications(user.id),
  ]);
  const names = new Map((profile?.top_artists ?? []).map((a) => [a.key, a.name]));
  const twin = twins[0];
  const newTwin = notes.find((n) => n.kind === "new_twin");
  const newTwinUser = newTwin ? await getPublicUser(newTwin.payload.twin_id) : null;
  if (newTwin) await markNotificationsRead(user.id, "new_twin");
  const learning = !profile || profile.artist_count < MIN_ARTISTS;

  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted">Good to see you</p>
          <h1 className="text-3xl font-bold">{user.display_name}</h1>
        </div>
        <Link href="/profile">
          <Avatar name={user.display_name} src={user.avatar_url} size={44} />
        </Link>
      </header>

      {newTwinUser && newTwinUser.id === twin?.other.id && (
        <div role="status" className="slide-up rounded-2xl border border-lime/40 bg-lime/10 px-4 py-3 text-sm">
          <span className="font-semibold text-lime">New SoundTwin!</span> You and {newTwinUser.display_name} are a {twin.score}% match.
        </div>
      )}

      {learning ? (
        <LearningState artistCount={profile?.artist_count ?? 0} />
      ) : twin ? (
        <TwinHero twin={twin} sharedNames={twin.shared_artists.map((k) => names.get(k) ?? k)} />
      ) : (
        <NoMatchesState hidden={user.hide_from_matching} />
      )}

      {twins.length > 1 && (
        <section>
          <SectionTitle
            action={
              <Link href="/twins" className="text-sm font-semibold text-muted hover:text-white">
                See all
              </Link>
            }
          >
            Close matches
          </SectionTitle>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
            {twins.slice(1).map((t) => (
              <MatchCard key={t.other_id} entry={t} />
            ))}
          </div>
        </section>
      )}

      {np && (
        <section>
          <SectionTitle>{np.is_live ? "You're listening to" : "Your last play"}</SectionTitle>
          <Card className="flex items-center gap-4 p-3">
            {np.artwork_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={np.artwork_url} alt="" className="h-16 w-16 rounded-xl object-cover" />
            ) : (
              <ArtistTile name={np.artist ?? "?"} size={64} />
            )}
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-xs text-muted">
                {np.is_live ? (
                  <>
                    <span className="live-dot inline-block h-2 w-2" /> Live
                  </>
                ) : (
                  `played ${timeAgo(np.played_at)}`
                )}
              </p>
              <p className="truncate font-semibold">{np.track}</p>
              <p className="truncate text-sm text-muted">{np.artist}</p>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <Link href="/player" className="rounded-full bg-lime px-3.5 py-1.5 text-xs font-bold text-black">
                Lyrics
              </Link>
              <a href={spotifySearch(`${np.track} ${np.artist}`)} target="_blank" rel="noreferrer" className="text-xs text-muted underline-offset-4 hover:text-white hover:underline">
                Open in Spotify
              </a>
            </div>
          </Card>
        </section>
      )}

      {profile && profile.top_artists.length > 0 && (
        <section>
          <SectionTitle>Your top artists</SectionTitle>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
            {profile.top_artists.slice(0, 15).map((a) => (
              <div key={a.key} className="w-28 shrink-0">
                <ArtistTile name={a.name} size={112} />
                <p className="mt-2 truncate text-sm font-medium">{a.name}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <Card className="p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Coming soon</p>
        <p className="mt-2 text-sm text-muted">
          <Link href="/player?demo=1" className="text-white underline">Preview the lyric styles</Link>. Live &ldquo;Listening now&rdquo; from your twin and friends, listening parties and the live party map are on the way.
        </p>
      </Card>
    </div>
  );
}
