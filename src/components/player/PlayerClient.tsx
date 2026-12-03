"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { activeIndex, inBreak, parseLRC, plainToLines, type LyricLine } from "@/lib/lyrics";
import { paletteFromHue, paletteFromImage, paletteFromText, type Palette } from "./palette";
import { TEMPLATES, templateById, templateForTrack, Grain } from "./templates";
import { TitleCard } from "./TitleCard";

type NP = {
  live: boolean;
  track: { name: string; artist: string; album: string | null; image: string | null } | null;
  startedAt: number | null;
  durationMs: number;
  startSource: "spotify" | "chain" | "detected" | null;
  paused?: boolean;
  progressMs?: number | null;
  source?: "spotify" | "lastfm";
  spotify?: "connected" | "available" | "off";
  spotifyError?: string;
  serverNow: number;
};
type Lyrics = { found: boolean; instrumental: boolean; synced: LyricLine[] | null; plain: string[] | null; duration: number | null };

const POLL_MS = 5000;
const LS_TPL = "st_player_template";
const LS_SHUFFLE = "st_player_shuffle";

const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* storage unavailable */
    }
  },
};

/* Demo song: fictional band, original placeholder lines (no real lyrics). */
const DEMO_LRC = `[00:04.00]City lights are humming in a minor key
[00:08.20]Every window glowing like it's calling me
[00:12.60]We were paper satellites in borrowed skies
[00:17.00]Falling slow and laughing with our open eyes
[00:21.50]
[00:26.00]Turn it up, the static feels like home
[00:30.20]Two hearts tuned to the same old radio
[00:34.60]Say my name across the midnight line
[00:39.00]I'll be your signal, you'll be mine`;
const DEMO_LOOP = 46;

export function PlayerClient({ demo, initialTemplate }: { demo: boolean; initialTemplate: string | null }) {
  const [np, setNp] = useState<NP | null>(null);
  const [npError, setNpError] = useState<string | null>(null);
  const [lyrics, setLyrics] = useState<Lyrics | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [palette, setPalette] = useState<Palette>(paletteFromHue(330));
  const [tplId, setTplId] = useState<string>(initialTemplate ?? "classic");
  const [shuffle, setShuffle] = useState(false);
  const [offset, setOffset] = useState(0);
  const [controls, setControls] = useState(true);
  const [picker, setPicker] = useState(false);
  const [, setTick] = useState(0);
  const skew = useRef(0);
  const demoStart = useRef(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Restore saved choices.
  useEffect(() => {
    if (!initialTemplate) {
      const saved = store.get(LS_TPL);
      if (saved && TEMPLATES.some((t) => t.id === saved)) setTplId(saved);
    }
    setShuffle(store.get(LS_SHUFFLE) === "1");
  }, [initialTemplate]);

  /* ── now playing ── */
  const poll = useCallback(async () => {
    if (demo) return;
    try {
      const r = await fetch("/api/now-playing", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Couldn't load");
      skew.current = j.serverNow - Date.now();
      // Ignore tiny start-time jitter between polls so lyrics don't twitch.
      setNp((prev) =>
        prev?.track && j.track && prev.track.name === j.track.name && prev.track.artist === j.track.artist && !j.paused && !prev.paused && prev.startedAt && j.startedAt && Math.abs(prev.startedAt - j.startedAt) < 700
          ? { ...j, startedAt: prev.startedAt }
          : j,
      );
      setNpError(null);
    } catch (e) {
      setNpError(e instanceof Error ? e.message : "Couldn't reach Last.fm");
    }
  }, [demo]);

  useEffect(() => {
    if (demo) {
      // ?t=12 starts the demo 12 s in (handy for previewing a template mid-line).
      const t = Number(new URLSearchParams(window.location.search).get("t")) || 0;
      demoStart.current = Date.now() - t * 1000;
      setNp({ live: true, track: { name: "Midnight Static", artist: "The Paper Satellites", album: null, image: null }, startedAt: Date.now(), durationMs: DEMO_LOOP * 1000, startSource: "chain", serverNow: Date.now() });
      setLyrics({ found: true, instrumental: false, synced: parseLRC(DEMO_LRC), plain: null, duration: DEMO_LOOP });
      setPalette(paletteFromHue(335, 0.6));
      return;
    }
    poll();
    const id = setInterval(() => document.visibilityState === "visible" && poll(), POLL_MS);
    const onVis = () => document.visibilityState === "visible" && poll();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [demo, poll]);

  const trackKey = np?.track ? `${np.track.artist}|${np.track.name}` : "";

  /* ── lyrics + colours when the track changes ── */
  useEffect(() => {
    if (demo || !np?.track) return;
    const t = np.track;
    setOffset(0);
    setLyrics(null);
    setLyricsLoading(true);
    const q = new URLSearchParams({ track: t.name, artist: t.artist });
    if (t.album) q.set("album", t.album);
    if (np.durationMs) q.set("duration", String(Math.round(np.durationMs / 1000)));
    let cancelled = false;
    fetch(`/api/lyrics?${q}`)
      .then((r) => r.json())
      .then((j) => !cancelled && setLyrics(j))
      .catch(() => !cancelled && setLyrics({ found: false, instrumental: false, synced: null, plain: null, duration: null }))
      .finally(() => !cancelled && setLyricsLoading(false));
    setPalette(paletteFromText(trackKey));
    if (t.image) paletteFromImage(t.image).then((p) => !cancelled && p && setPalette(p));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackKey, demo]);

  /* ── clock ── */
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (ts: number) => {
      if (ts - last > 33) {
        last = ts;
        setTick((x) => (x + 1) % 1e6);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  /* ── keep the screen on while live ── */
  useEffect(() => {
    if (!np?.live) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => {
      lock?.release().catch(() => {});
    };
  }, [np?.live]);

  /* ── controls auto-hide ── */
  const poke = useCallback(() => {
    setControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControls(false), 4000);
  }, []);
  useEffect(() => {
    poke();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [poke]);

  const durationSec = lyrics?.duration || (np?.durationMs ? np.durationMs / 1000 : 0) || 210;
  const lines: LyricLine[] = useMemo(() => {
    if (lyrics?.synced?.length) return lyrics.synced;
    if (lyrics?.plain?.length) return plainToLines(lyrics.plain, durationSec);
    return [];
  }, [lyrics, durationSec]);

  let pos = 0;
  if (demo) pos = ((Date.now() - demoStart.current) / 1000 + offset) % DEMO_LOOP;
  else if (np?.live && np.paused && np.progressMs != null) pos = np.progressMs / 1000 + offset;
  else if (np?.live && np.startedAt) pos = (Date.now() + skew.current - np.startedAt) / 1000 + offset;

  const idx = activeIndex(lines, pos);
  const tpl = shuffle && trackKey ? templateForTrack(trackKey) : templateById(tplId);
  const artSrc = np?.track?.image ? `/api/art?u=${encodeURIComponent(np.track.image)}` : null;
  const ended = np?.live && durationSec && pos > durationSec + 8;
  const showTitle = !np?.live || !lines.length || lyrics?.instrumental || ended || inBreak(lines, idx, pos);

  const subtitle = !np?.track
    ? null
    : !np.live
      ? "Not playing right now · this was your last song"
      : lyricsLoading
        ? "Finding lyrics…"
        : lyrics?.instrumental
          ? "Instrumental"
          : !lines.length
            ? "No lyrics found for this song"
            : null;

  const chooseTemplate = (id: string) => {
    setTplId(id);
    setShuffle(false);
    store.set(LS_TPL, id);
    store.set(LS_SHUFFLE, "0");
  };
  const toggleShuffle = () => {
    const v = !shuffle;
    setShuffle(v);
    store.set(LS_SHUFFLE, v ? "1" : "0");
  };
  const syncToLine = (i: number) => {
    if (!lines[i]) return;
    setOffset((o) => o + (lines[i].t - pos) + 0.15);
    poke();
  };

  const fullscreen = () => {
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen?.().catch(() => {});
  };

  return (
    <div className="fixed inset-0 select-none overflow-hidden text-white" style={tpl.stage(palette)} onMouseMove={poke}>
      {/* stage */}
      <div className="absolute inset-0">{tpl.overlay?.(palette)}</div>
      <div className="absolute inset-0" style={{ containerType: "inline-size" }} onClick={() => {
          if (picker) return;
          if (controls) setControls(false);
          else poke();
        }}>
        <div className="relative h-full w-full">
          {np?.track ? (
            <>
              {/* Title card and lyrics cross-fade into each other. */}
              <div className="st-layer absolute inset-0" data-on={showTitle ? "true" : "false"}>
                {tpl.fullBleed && artSrc && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={artSrc} alt="" className="st-kenburns absolute inset-0 h-full w-full object-cover opacity-50" style={{ filter: "blur(24px) saturate(1.3)" }} />
                )}
                <div className="relative mx-auto h-full max-w-[1100px]" style={{ containerType: "inline-size" }}>
                  <TitleCard
                    key={`${trackKey}-${tpl.id}`}
                    title={np.track.name}
                    artist={np.track.artist}
                    family={tpl.title.family}
                    color={tpl.title.color(palette)}
                    upper={tpl.title.upper ?? true}
                    blur={tpl.title.blur ?? 3}
                    align={tpl.title.align}
                    sub={subtitle}
                  />
                </div>
              </div>
              {lines.length > 0 && (
                <div className="st-layer absolute inset-0" data-on={showTitle ? "false" : "true"}>
                  <div className={`h-full ${tpl.fullBleed ? "w-full" : "mx-auto max-w-[1100px]"}`} style={{ containerType: "inline-size" }}>
                    {tpl.Render({ lines, idx, pos, track: np.track, palette, artSrc, onLineTap: controls && tpl.tapSync ? syncToLine : undefined })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
              {npError ? (
                <>
                  <p className="font-display text-xl font-bold">{npError}</p>
                  <button onClick={poll} className="rounded-full bg-white/15 px-5 py-2 text-sm font-semibold">
                    Try again
                  </button>
                </>
              ) : (
                <p className="text-white/60">Checking what you&apos;re playing…</p>
              )}
            </div>
          )}
        </div>
      </div>
      {tpl.fullBleed && <Grain opacity={0.08} />}

      {/* top bar */}
      <div className={`absolute inset-x-0 top-0 z-20 flex items-center gap-3 bg-gradient-to-b from-black/60 to-transparent px-4 pb-8 pt-[max(1rem,env(safe-area-inset-top))] transition-opacity duration-300 ${controls ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        <Link href="/home" aria-label="Back" className="flex h-10 w-10 items-center justify-center rounded-full bg-black/30 backdrop-blur">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <div className="min-w-0 flex-1 text-center">
          {np?.track && (
            <>
              <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-white/70">
                {np.live && <span className="live-dot inline-block h-1.5 w-1.5" />}
                {demo ? "Demo" : np.live ? (np.paused ? "Paused" : "Playing now") : "Last played"}
                {np.source === "spotify" && <span className="ml-1 rounded-full bg-[#2BE07A]/20 px-1.5 py-px text-[9px] text-[#2BE07A]">Spotify sync</span>}
              </p>
              <p className="truncate text-sm font-semibold">
                {np.track.name} · {np.track.artist}
              </p>
            </>
          )}
        </div>
        {np?.spotify === "available" && (
          <a href="/api/auth/spotify/start?next=/player" className="hidden h-10 items-center rounded-full bg-white px-3.5 text-xs font-bold text-black sm:flex">
            Connect Spotify
          </a>
        )}
        <button onClick={fullscreen} aria-label="Full screen" className="hidden h-10 w-10 items-center justify-center rounded-full bg-black/30 backdrop-blur sm:flex">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </button>
        <button onClick={() => setPicker(true)} aria-label="Lyric style" className="flex h-10 items-center gap-1.5 rounded-full bg-black/30 px-3.5 text-sm font-bold backdrop-blur">
          <span className="font-display">Aa</span>
          <span className="hidden sm:inline">Style</span>
        </button>
      </div>

      {/* bottom bar */}
      {np?.live && lines.length > 0 && !lyrics?.instrumental && (
        <div className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/70 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-10 transition-opacity duration-300 ${controls ? "opacity-100" : "pointer-events-none opacity-0"}`}>
          <div className="mx-auto flex max-w-md flex-col items-center gap-2.5">
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, (Math.max(0, pos) / durationSec) * 100)}%` }} />
            </div>
            <div className="flex w-full items-center justify-between text-[11px] text-white/60">
              <span>{fmt(pos)}</span>
              <span>{fmt(durationSec)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setOffset((o) => o - 0.5)} className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold backdrop-blur">
                − 0.5s
              </button>
              <span className="min-w-24 text-center text-xs text-white/80">
                {offset === 0 ? "Lyrics sync" : `${offset > 0 ? "+" : ""}${offset.toFixed(1)}s`}
              </span>
              <button onClick={() => setOffset((o) => o + 0.5)} className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold backdrop-blur">
                + 0.5s
              </button>
            </div>
            {np.spotify === "available" && np.source !== "spotify" && (
              <a href="/api/auth/spotify/start?next=/player" className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black">
                Connect Spotify for exact sync
              </a>
            )}
            {np.spotifyError && <p className="text-center text-[11px] text-pink">{np.spotifyError}</p>}
            <p className="text-center text-[11px] text-white/55">
              {np.source === "spotify" && lyrics?.synced ? "Synced with your Spotify playback." : !lyrics?.synced ? "These lyrics aren't timed, so they scroll at an estimated pace." : tpl.tapSync ? "Out of sync? Tap the line you're hearing." : "Out of sync? Nudge it with the buttons."}
            </p>
          </div>
        </div>
      )}

      {/* template picker */}
      {picker && (
        <div className="absolute inset-0 z-30 flex items-end bg-black/50 backdrop-blur-sm sm:items-center sm:justify-center" onClick={() => setPicker(false)}>
          <div className="slide-up max-h-[82dvh] w-full overflow-y-auto rounded-t-3xl border border-white/10 bg-[#111118] p-5 sm:max-w-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Lyric style</h2>
              <button onClick={() => setPicker(false)} className="rounded-full bg-white/10 px-3 py-1 text-sm">
                Done
              </button>
            </div>
            <button onClick={toggleShuffle} role="switch" aria-checked={shuffle} className="mb-5 flex w-full items-center justify-between rounded-2xl bg-white/5 px-4 py-3 text-left">
              <span>
                <span className="block font-semibold">Surprise me</span>
                <span className="block text-xs text-white/60">A different style for every song</span>
              </span>
              <span className={`relative h-7 w-12 rounded-full transition ${shuffle ? "bg-lime" : "bg-white/20"}`}>
                <span className={`absolute top-1 h-5 w-5 rounded-full transition-all ${shuffle ? "left-6 bg-black" : "left-1 bg-white"}`} />
              </span>
            </button>
            {(["yours", "originals"] as const).map((g) => (
              <section key={g} className="mb-5">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-white/50">{g === "yours" ? "From your references" : "SoundTwin originals"}</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {TEMPLATES.filter((t) => t.group === g).map((t) => {
                    const active = !shuffle && t.id === tpl.id;
                    return (
                      <button
                        key={t.id}
                        onClick={() => chooseTemplate(t.id)}
                        className={`overflow-hidden rounded-2xl border text-left transition ${active ? "border-lime ring-2 ring-lime" : "border-white/10"}`}
                      >
                        <div className="relative flex h-24 items-center justify-center overflow-hidden" style={t.id === "pop" || t.id === "cinema" ? { background: `linear-gradient(135deg, ${palette.vibrant}, #1b0b3a)` } : t.stage(palette)}>
                          <span className="relative z-10 px-2 text-center text-2xl leading-none" style={{ fontFamily: t.preview.family, color: t.preview.color(palette), ...t.preview.style }}>
                            {t.preview.text}
                          </span>
                        </div>
                        <div className="bg-white/[.04] px-3 py-2">
                          <p className="text-sm font-semibold">{t.name}</p>
                          <p className="line-clamp-2 text-[11px] leading-snug text-white/55">{t.blurb}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
            <p className="text-center text-[11px] text-white/40">Lyrics from LRCLIB · timing from {np?.source === "spotify" ? "Spotify" : "Last.fm (estimated)"}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function fmt(s: number) {
  const v = Math.max(0, Math.floor(s));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
}
