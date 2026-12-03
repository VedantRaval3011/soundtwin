import { requireUser } from "@/lib/session";
import { PlayerClient } from "@/components/player/PlayerClient";
import "./fonts.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Now playing — SoundTwin" };


export default async function PlayerPage({ searchParams }: { searchParams: Promise<{ demo?: string; tpl?: string }> }) {
  const { demo, tpl } = await searchParams;
  // The demo (placeholder song) works without logging in, so templates can be previewed.
  if (demo !== "1") await requireUser();
  return (
    <PlayerClient demo={demo === "1"} initialTemplate={tpl ?? null} />
  );
}
