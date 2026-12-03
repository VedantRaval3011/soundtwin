import { MIN_ARTISTS } from "@/lib/matching";
import { Card } from "./ui";
import { RefreshButton } from "./Buttons";

export function LearningState({ artistCount }: { artistCount: number }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet">Still learning your taste</p>
      <h2 className="mt-2 text-xl font-bold">
        We&apos;ve seen {artistCount} of the {MIN_ARTISTS} artists we need
      </h2>
      <p className="mt-2 text-sm text-muted">
        Keep listening on Spotify with Last.fm connected. Once you&apos;ve played {MIN_ARTISTS} different artists, we&apos;ll find your twin.
      </p>
      <div className="mt-4">
        <RefreshButton label="Check again" />
      </div>
    </Card>
  );
}

export function NoMatchesState({ hidden }: { hidden?: boolean }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime">{hidden ? "Hidden from matching" : "You're early"}</p>
      <h2 className="mt-2 text-xl font-bold">{hidden ? "Matching is off" : "No one to match with yet"}</h2>
      <p className="mt-2 text-sm text-muted">
        {hidden
          ? "You've hidden yourself from matching in Settings, so you won't see or appear in twin lists."
          : "Your taste profile is ready. Invite friends to log in with Last.fm, and your twin appears here as soon as they join."}
      </p>
    </Card>
  );
}
