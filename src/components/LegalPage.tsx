import Link from "next/link";
import { Logo } from "./Logo";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-8">
      <Link href="/">
        <Logo />
      </Link>
      <h1 className="mt-10 text-4xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-muted">Last updated {updated} · Draft for owner review</p>
      <div className="mt-8 space-y-5 leading-relaxed text-white/85 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
        {children}
      </div>
      <p className="mt-12 text-xs text-muted">SoundTwin is not affiliated with Spotify or Last.fm.</p>
    </main>
  );
}
