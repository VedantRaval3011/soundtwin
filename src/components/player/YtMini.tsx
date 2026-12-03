"use client";
import { useEffect, useRef, useState } from "react";

/* Minimal typing for the YouTube IFrame Player API. */
type YTPlayer = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(s: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  loadVideoById(id: string): void;
  destroy(): void;
};
type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      width: number;
      height: number;
      videoId: string;
      playerVars: Record<string, string | number>;
      events: { onReady?: () => void; onStateChange?: (e: { data: number }) => void; onError?: (e: { data: number }) => void };
    },
  ) => YTPlayer;
};
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(window.YT!);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

/** Shared clock the lyrics read from: last reported time + when it was read. */
export type YtClock = { t: number; at: number; playing: boolean };
export type YtStatus = "loading" | "playing" | "paused" | "ended" | "error";
export type YtControls = { seek: (s: number) => void; play: () => void; pause: () => void };

const CORNERS = ["tr", "tl", "br", "bl"] as const;
type Corner = (typeof CORNERS)[number];
const SIZE = 200; // YouTube's minimum embedded player size is 200 × 200 px

/**
 * The song playing on YouTube in a small corner tile (exactly YouTube's 200 × 200 minimum).
 * Minimizing pauses the video and hides the tile, leaving only the lyrics; YouTube's rules
 * don't allow audio to keep playing from a hidden player.
 */
export function YtMini({
  videoId,
  title,
  minimized,
  clock,
  controlsRef,
  onStatus,
  onMinimize,
  onClose,
}: {
  videoId: string;
  title: string;
  minimized: boolean;
  clock: React.MutableRefObject<YtClock>;
  controlsRef: React.MutableRefObject<YtControls | null>;
  onStatus: (s: YtStatus, code?: number) => void;
  onMinimize: (m: boolean) => void;
  onClose: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const [corner, setCorner] = useState<Corner>("tr");
  const [status, setStatus] = useState<YtStatus>("loading");
  const statusCb = useRef(onStatus);
  statusCb.current = onStatus;

  const report = (s: YtStatus, code?: number) => {
    setStatus(s);
    statusCb.current(s, code);
  };

  // Create the player once, then swap videos on the same player.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    loadApi().then((YT) => {
      if (cancelled || !host.current) return;
      const mount = document.createElement("div");
      host.current.appendChild(mount);
      player.current = new YT.Player(mount, {
        width: SIZE,
        height: SIZE,
        videoId,
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, iv_load_policy: 3, controls: 1, origin: window.location.origin },
        events: {
          onReady: () => player.current?.playVideo(),
          onStateChange: (e) => {
            // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
            const p = player.current;
            if (p) clock.current = { t: p.getCurrentTime(), at: performance.now(), playing: e.data === 1 };
            if (e.data === 1) report("playing");
            else if (e.data === 2) report("paused");
            else if (e.data === 0) report("ended");
          },
          onError: (e) => report("error", e.data),
        },
      });
      controlsRef.current = {
        seek: (s) => player.current?.seekTo(Math.max(0, s), true),
        play: () => player.current?.playVideo(),
        pause: () => player.current?.pauseVideo(),
      };
      // Keep the shared clock fresh (the API updates its time a few times a second).
      timer = setInterval(() => {
        const p = player.current;
        if (!p?.getCurrentTime) return;
        const t = p.getCurrentTime();
        const playing = p.getPlayerState?.() === 1;
        if (t !== clock.current.t || playing !== clock.current.playing) clock.current = { t, at: performance.now(), playing };
      }, 200);
    });
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      controlsRef.current = null;
      player.current?.destroy();
      player.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // New song → load it into the existing player.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    clock.current = { t: 0, at: performance.now(), playing: false };
    report("loading");
    player.current?.loadVideoById(videoId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  // Minimize = pause first, then hide. Restore = show, then play.
  useEffect(() => {
    if (minimized) player.current?.pauseVideo();
  }, [minimized]);

  const pos: Record<Corner, string> = {
    tr: "right-3 top-[76px]",
    tl: "left-3 top-[76px]",
    br: "right-3 bottom-[max(1rem,env(safe-area-inset-bottom))]",
    bl: "left-3 bottom-[max(1rem,env(safe-area-inset-bottom))]",
  };

  return (
    <>
      <div
        className={`fixed z-40 flex flex-col gap-1.5 ${pos[corner]} ${minimized ? "invisible pointer-events-none" : ""}`}
        style={{ width: SIZE }}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between rounded-full bg-black/70 px-1.5 py-1 backdrop-blur">
          <span className="truncate px-2 text-[10px] font-semibold text-white/80">{status === "loading" ? "Loading…" : title}</span>
          <div className="flex shrink-0 items-center">
            <IconBtn label="Move to another corner" onClick={() => setCorner(CORNERS[(CORNERS.indexOf(corner) + 1) % 4])}>
              <path d="M7 17L17 7M17 7H9M17 7v8" />
            </IconBtn>
            <IconBtn label="Minimize (pauses video)" onClick={() => onMinimize(true)}>
              <path d="M5 12h14" />
            </IconBtn>
            <IconBtn label="Stop and close" onClick={onClose}>
              <path d="M6 6l12 12M18 6L6 18" />
            </IconBtn>
          </div>
        </div>
        <div ref={host} className="overflow-hidden rounded-xl bg-black shadow-2xl ring-1 ring-white/15" style={{ width: SIZE, height: SIZE }} />
      </div>
      {minimized && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onMinimize(false);
            setTimeout(() => player.current?.playVideo(), 50);
          }}
          className={`fixed z-40 flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-black shadow-2xl ${corner.startsWith("t") ? "top-[76px]" : "bottom-[max(1rem,env(safe-area-inset-bottom))]"} ${corner.endsWith("r") ? "right-3" : "left-3"}`}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
          Resume video
        </button>
      )}
    </>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} className="flex h-7 w-7 items-center justify-center rounded-full text-white/85 hover:bg-white/15">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </button>
  );
}
