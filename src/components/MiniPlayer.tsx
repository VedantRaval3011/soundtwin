"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type NP = { live: boolean; track: { name: string; artist: string; image: string | null } | null };

/** Small "now playing" pill above the tab bar; opens the lyrics player. */
export function MiniPlayer() {
  const [np, setNp] = useState<NP | null>(null);
  useEffect(() => {
    let stop = false;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/now-playing", { cache: "no-store" });
        if (r.ok && !stop) setNp(await r.json());
      } catch {
        /* offline: keep last state */
      }
    };
    load();
    const id = setInterval(load, 20_000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);
  if (!np?.live || !np.track) return null;
  return (
    <Link
      href="/player"
      className="slide-up fixed inset-x-3 bottom-[76px] z-30 mx-auto flex max-w-md items-center gap-3 rounded-full border border-white/10 bg-raised/95 p-2 pr-4 shadow-2xl backdrop-blur md:bottom-6 md:left-auto md:right-6 md:mx-0 md:w-96"
    >
      {np.track.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={np.track.image} alt="" className="h-11 w-11 rounded-full object-cover" />
      ) : (
        <span className="h-11 w-11 rounded-full bg-violet" />
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-live">
          <span className="live-dot inline-block h-1.5 w-1.5" /> Playing now
        </p>
        <p className="truncate text-sm font-semibold">
          {np.track.name} <span className="text-muted">· {np.track.artist}</span>
        </p>
      </div>
      <span className="rounded-full bg-lime px-3 py-1.5 text-xs font-bold text-black">Lyrics</span>
    </Link>
  );
}
