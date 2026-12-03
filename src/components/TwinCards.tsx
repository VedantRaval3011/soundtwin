import Link from "next/link";
import type { TwinEntry } from "@/lib/twins";
import { Avatar, countryName, GradientCard, MatchRing } from "./ui";

export function TwinHero({ twin, sharedNames }: { twin: TwinEntry; sharedNames: string[] }) {
  const o = twin.other;
  return (
    <GradientCard className="slide-up">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/80">Your SoundTwin</p>
      <div className="mt-4 flex items-center gap-5">
        <MatchRing score={twin.score} size={112} />
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <Avatar name={o.display_name} src={o.avatar_url} size={44} />
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-bold">{o.display_name}</h2>
              <p className="truncate text-sm text-white/70">
                @{o.lastfm_username}
                {o.city ? ` · ${o.city.name}, ${countryName(o.city.country)}` : ""}
              </p>
            </div>
          </div>
          {sharedNames.length > 0 && (
            <p className="mt-3 line-clamp-2 text-sm text-white/85">
              You both love <span className="font-semibold text-white">{sharedNames.slice(0, 3).join(", ")}</span>
              {twin.shared_artists.length > 3 ? ` and ${twin.shared_artists.length - 3} more` : ""}
            </p>
          )}
        </div>
      </div>
      <div className="mt-5 flex gap-3">
        <Link href={`/twins/${o.id}`} className="rounded-full bg-lime px-5 py-2.5 text-sm font-bold text-black">
          Compare
        </Link>
      </div>
    </GradientCard>
  );
}

export function MatchRow({ entry, rank }: { entry: TwinEntry; rank: number }) {
  const o = entry.other;
  return (
    <Link href={`/twins/${o.id}`} className="flex items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-card">
      <span className="w-5 text-center font-display text-sm text-muted">{rank}</span>
      <Avatar name={o.display_name} src={o.avatar_url} size={44} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{o.display_name}</p>
        <p className="truncate text-xs text-muted">
          {entry.shared_artists.length} shared artists{o.city ? ` · ${o.city.name}` : ""}
        </p>
      </div>
      <MatchRing score={entry.score} size={44} stroke={4} label={false} />
      <span className="w-11 text-right font-display font-bold text-lime">{entry.score}%</span>
    </Link>
  );
}

export function MatchCard({ entry }: { entry: TwinEntry }) {
  const o = entry.other;
  return (
    <Link href={`/twins/${o.id}`} className="flex w-36 shrink-0 flex-col items-center rounded-2xl border border-line bg-card p-4 text-center transition hover:border-white/20">
      <Avatar name={o.display_name} src={o.avatar_url} size={64} />
      <p className="mt-3 w-full truncate text-sm font-semibold">{o.display_name}</p>
      <p className="font-display text-lg font-bold text-lime">{entry.score}%</p>
      <p className="w-full truncate text-xs text-muted">{o.city?.name ?? " "}</p>
    </Link>
  );
}
