"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CityPicker, type CityOption } from "@/components/CityPicker";

type Check =
  | { state: "loading" }
  | { state: "linked"; track: { name: string; artist: string; image: string | null; nowPlaying: boolean; uts: number | null } }
  | { state: "none" }
  | { state: "error"; message: string };

export function OnboardingFlow({ name, username, initialCity }: { name: string; username: string; initialCity: CityOption | null }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [check, setCheck] = useState<Check>({ state: "loading" });
  const [city, setCity] = useState<CityOption | null>(initialCity);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    setCheck({ state: "loading" });
    try {
      const r = await fetch("/api/onboarding/check");
      const j = await r.json();
      if (!r.ok) return setCheck({ state: "error", message: j.error });
      setCheck(j.linked ? { state: "linked", track: j.track } : { state: "none" });
    } catch {
      setCheck({ state: "error", message: "Network error. Try again." });
    }
  }, []);

  useEffect(() => {
    runCheck();
  }, [runCheck]);

  async function finish() {
    setBusy(true);
    setErr(null);
    try {
      const save = await fetch("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ city_id: city!.id }) });
      if (!save.ok) throw new Error((await save.json()).error);
      setStep(3);
      const r = await fetch("/api/taste/refresh", { method: "POST" });
      if (!r.ok && r.status !== 429) throw new Error((await r.json()).error);
      await fetch("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ onboarded: true }) });
      router.replace("/home");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
      setStep(2);
    }
  }

  return (
    <div className="mt-8 flex flex-col slide-up">
      <div className="mb-6 flex gap-2" aria-label={`Step ${step} of 3`}>
        {[1, 2, 3].map((s) => (
          <span key={s} className={`h-1 flex-1 rounded-full ${s <= step ? "bg-lime" : "bg-line"}`} />
        ))}
      </div>

      {step === 1 && (
        <section>
          <p className="text-sm text-muted">Hi {name} 👋</p>
          <h1 className="mt-1 text-3xl font-bold">Is Spotify sending plays to Last.fm?</h1>
          <p className="mt-2 text-muted">SoundTwin learns your taste from the songs Last.fm records (scrobbles) for @{username}.</p>

          <div className="mt-6 rounded-2xl border border-line bg-card p-4">
            {check.state === "loading" && <p className="text-muted">Checking your latest scrobble…</p>}
            {check.state === "linked" && (
              <div className="flex items-center gap-3">
                {check.track.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={check.track.image} alt="" className="h-14 w-14 rounded-lg object-cover" />
                ) : (
                  <span className="h-14 w-14 rounded-lg bg-raised" />
                )}
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-live">
                    {check.track.nowPlaying && <span className="live-dot inline-block h-2 w-2" />}
                    {check.track.nowPlaying ? "Playing now" : "Last scrobble"}
                  </p>
                  <p className="truncate font-semibold">{check.track.name}</p>
                  <p className="truncate text-sm text-muted">{check.track.artist}</p>
                </div>
              </div>
            )}
            {check.state === "none" && (
              <div>
                <p className="font-semibold">We don&apos;t see any plays yet.</p>
                <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted">
                  <li>
                    On Last.fm, open{" "}
                    <a className="text-white underline" href="https://www.last.fm/settings/applications" target="_blank" rel="noreferrer">
                      Settings → Applications
                    </a>
                    .
                  </li>
                  <li>Find Spotify Scrobbling and tap Connect, then approve on Spotify.</li>
                  <li>Play a few songs on Spotify, wait a minute, then check again.</li>
                </ol>
              </div>
            )}
            {check.state === "error" && <p className="text-pink">{check.message}</p>}
          </div>

          <div className="mt-6 flex gap-3">
            {check.state !== "linked" && (
              <button onClick={runCheck} className="flex-1 rounded-full border border-line bg-raised px-5 py-3.5 font-semibold">
                Check again
              </button>
            )}
            <button
              onClick={() => setStep(2)}
              disabled={check.state === "loading"}
              className="flex-1 rounded-full bg-lime px-5 py-3.5 font-bold text-black disabled:opacity-40"
            >
              {check.state === "linked" ? "Looks good, continue" : "Continue anyway"}
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section>
          <h1 className="text-3xl font-bold">Where are you?</h1>
          <p className="mt-2 text-muted">
            City only, never your exact location. It&apos;s used for city filters and, later, the party map.
          </p>
          <div className="mt-6">
            <CityPicker value={city} onChange={setCity} />
          </div>
          {err && <p className="mt-4 text-sm text-pink">{err}</p>}
          <div className="mt-6 flex gap-3">
            <button onClick={() => setStep(1)} className="rounded-full border border-line bg-raised px-5 py-3.5 font-semibold">
              Back
            </button>
            <button onClick={finish} disabled={!city || busy} className="flex-1 rounded-full bg-lime px-5 py-3.5 font-bold text-black disabled:opacity-40">
              Find my twin
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="flex flex-col items-center py-10 text-center">
          <div className="relative h-24 w-24">
            <span className="absolute inset-0 animate-ping rounded-full bg-violet/30" />
            <span className="absolute inset-3 animate-pulse rounded-full bg-pink/40" />
            <span className="absolute inset-7 rounded-full bg-lime" />
          </div>
          <h1 className="mt-8 text-2xl font-bold">Reading your taste…</h1>
          <p className="mt-2 text-muted">Pulling your top artists, tracks and genres from Last.fm, then scoring you against everyone. This takes up to a minute.</p>
        </section>
      )}
    </div>
  );
}
