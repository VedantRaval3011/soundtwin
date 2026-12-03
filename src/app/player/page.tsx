import { requireUser } from "@/lib/session";
import { PlayerClient } from "@/components/player/PlayerClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Now playing — SoundTwin" };

const FONTS =
  "https://fonts.googleapis.com/css2?family=Anton&family=Archivo+Black&family=Bungee&family=Kalam:wght@400;700&family=Montserrat:wght@800;900&family=Oswald:wght@500;700&family=Permanent+Marker&family=Playfair+Display:ital,wght@1,600;1,800&family=Space+Mono:wght@400;700&display=swap";

export default async function PlayerPage({ searchParams }: { searchParams: Promise<{ demo?: string; tpl?: string }> }) {
  const { demo, tpl } = await searchParams;
  // The demo (placeholder song) works without logging in, so templates can be previewed.
  if (demo !== "1") await requireUser();
  return (
    <>
      <link rel="stylesheet" href={FONTS} />
      <PlayerClient demo={demo === "1"} initialTemplate={tpl ?? null} />
    </>
  );
}
