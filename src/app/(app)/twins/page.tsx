import { requireUser } from "@/lib/session";
import { getProfile, getTwins } from "@/lib/twins";
import { db } from "@/lib/supabase";
import { MIN_ARTISTS } from "@/lib/matching";
import { MatchRow, TwinHero } from "@/components/TwinCards";
import { LearningState, NoMatchesState } from "@/components/States";
import { Card, PillLink, SectionTitle } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Twins({ searchParams }: { searchParams: Promise<{ city?: string }> }) {
  const user = await requireUser();
  const { city } = await searchParams;
  const byCity = city === "mine" && !!user.city_id;
  const [profile, list, cityRow] = await Promise.all([
    getProfile(user.id),
    user.hide_from_matching ? Promise.resolve([]) : getTwins(user.id, { cityId: byCity ? user.city_id : null }),
    user.city_id ? db().from("cities").select("name").eq("id", user.city_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const names = new Map((profile?.top_artists ?? []).map((a) => [a.key, a.name]));
  const learning = !profile || profile.artist_count < MIN_ARTISTS;
  const [twin, ...close] = list;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold">Twins</h1>
        <p className="mt-1 text-sm text-muted">Scored on artists (45%), genres (25%), tracks (20%) and listening rhythm (10%).</p>
      </header>

      {user.city_id && (
        <div className="flex gap-2">
          <PillLink href="/twins" active={!byCity}>
            Everywhere
          </PillLink>
          <PillLink href="/twins?city=mine" active={byCity}>
            In {cityRow.data?.name ?? "my city"}
          </PillLink>
        </div>
      )}

      {learning ? (
        <LearningState artistCount={profile?.artist_count ?? 0} />
      ) : !twin ? (
        byCity ? (
          <Card className="p-5 text-sm text-muted">No matches in {cityRow.data?.name ?? "your city"} yet. Try Everywhere.</Card>
        ) : (
          <NoMatchesState hidden={user.hide_from_matching} />
        )
      ) : (
        <>
          <TwinHero twin={twin} sharedNames={twin.shared_artists.map((k) => names.get(k) ?? k)} />
          {close.length > 0 && (
            <section>
              <SectionTitle>Close matches</SectionTitle>
              <Card className="p-2">
                {close.map((e, i) => (
                  <MatchRow key={e.other_id} entry={e} rank={i + 2} />
                ))}
              </Card>
            </section>
          )}
        </>
      )}
    </div>
  );
}
