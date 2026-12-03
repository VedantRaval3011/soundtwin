import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/supabase";
import { Logo } from "@/components/Logo";
import { OnboardingFlow } from "./OnboardingFlow";

export const dynamic = "force-dynamic";

export default async function Onboarding() {
  const user = await requireUser({ allowOnboarding: true });
  if (user.onboarded_at) redirect("/home");
  const { data: city } = user.city_id
    ? await db().from("cities").select("id, name, country").eq("id", user.city_id).maybeSingle()
    : { data: null };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-6">
      <Logo />
      <OnboardingFlow name={user.display_name} username={user.lastfm_username} initialCity={city} />
      <p className="mt-auto pt-8 text-center text-xs text-muted">Not affiliated with Spotify.</p>
    </main>
  );
}
