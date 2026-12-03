import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo, LogoMark } from "@/components/Logo";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Landing({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getSessionUserId()) redirect("/home");
  const { error } = await searchParams;

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden px-6">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[520px] -translate-x-1/2 rounded-full opacity-40 blur-3xl"
        style={{ background: "radial-gradient(circle, #8B5CFF 0%, #FF4FA3 45%, transparent 70%)" }}
      />
      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between py-6">
        <Logo />
      </header>

      <section className="relative mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center py-10 text-center slide-up">
        <LogoMark size={96} />
        <h1 className="mt-6 text-5xl font-bold leading-[1.05] md:text-6xl">
          Find your <span className="text-lime">music twin</span>
        </h1>
        <p className="mt-4 text-lg text-muted">
          SoundTwin reads what you really listen to and finds the person whose taste is closest to yours.
        </p>

        {error && (
          <p role="alert" className="mt-6 w-full rounded-xl border border-pink/40 bg-pink/10 px-4 py-3 text-sm text-pink">
            {error}
          </p>
        )}

        <a
          href="/api/auth/lastfm/start"
          className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full bg-lime px-6 py-4 text-base font-bold text-black transition hover:brightness-110 active:scale-[0.98]"
        >
          Log in with Last.fm
        </a>
        <p className="mt-3 text-sm text-muted">
          No Last.fm yet? It&apos;s free. Create an account at{" "}
          <a className="underline hover:text-white" href="https://www.last.fm/join" target="_blank" rel="noreferrer">
            last.fm
          </a>{" "}
          and connect Spotify in its settings, so your plays flow in.
        </p>

        <ul className="mt-10 grid w-full grid-cols-3 gap-3 text-left text-sm">
          {[
            ["Twin match", "Scored on artists, tracks, genres and rhythm"],
            ["Compare", "See exactly what you share"],
            ["Follow", "Keep up with your closest matches"],
          ].map(([t, d]) => (
            <li key={t} className="rounded-2xl border border-line bg-card p-3">
              <p className="font-display font-bold text-white">{t}</p>
              <p className="mt-1 text-xs text-muted">{d}</p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="relative mx-auto flex w-full max-w-5xl flex-wrap items-center justify-center gap-x-4 gap-y-1 py-6 text-xs text-muted">
        <span>Not affiliated with Spotify or Last.fm.</span>
        <Link href="/privacy" className="hover:text-white">
          Privacy
        </Link>
        <Link href="/terms" className="hover:text-white">
          Terms
        </Link>
      </footer>
    </main>
  );
}
