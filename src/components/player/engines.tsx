"use client";
/**
 * Lyric layout engines. Each template in templates.tsx is one of these with its own
 * fonts, colours and effects.
 */
import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { lineDuration, lineProgress, wordTimes, type LyricLine, type LyricWord } from "@/lib/lyrics";
import type { Palette } from "./palette";

export type TrackInfo = { name: string; artist: string; image: string | null };
export type EngineProps = {
  lines: LyricLine[];
  idx: number;
  pos: number;
  track: TrackInfo;
  palette: Palette;
  artSrc: string | null;
  onLineTap?: (i: number) => void;
};

const nextT = (lines: LyricLine[], i: number) => lines[i + 1]?.t;

/* ───────────────────────── Word sweep ───────────────────────── */

/** Active line with words lighting up as they're sung (Spotify-style). */
export function SweepText({ line, next, pos, on, off, partial = true }: { line: LyricLine; next?: number; pos: number; on: string; off: string; partial?: boolean }) {
  const words = wordTimes(line, next);
  const end = line.t + lineDuration(line, next);
  return (
    <>
      {words.map((w, i) => {
        const wEnd = words[i + 1]?.t ?? end;
        const p = Math.max(0, Math.min(1, (pos - w.t) / Math.max(0.05, wEnd - w.t)));
        const style: CSSProperties =
          p >= 1 || !partial
            ? { color: p > 0 ? on : off }
            : p <= 0
              ? { color: off }
              : {
                  backgroundImage: `linear-gradient(90deg, ${on} ${p * 100}%, ${off} ${p * 100}%)`,
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  color: "transparent",
                };
        return (
          <span key={i} style={{ ...style, transition: "color .15s" }}>
            {w.text}
            {i < words.length - 1 ? " " : ""}
          </span>
        );
      })}
    </>
  );
}

/* ───────────────────────── Focus list ───────────────────────── */

export type FocusCfg = {
  align: "left" | "center" | "right";
  family: string;
  weight?: number;
  upper?: boolean;
  italic?: boolean;
  size: string; // font-size of the active line
  lineHeight?: number;
  letterSpacing?: string;
  gap?: string;
  /** zoom for lines before / after the active one (1 = same size). */
  prevZoom?: number;
  nextZoom?: number;
  before?: number;
  after?: number;
  blurStep?: number;
  dim?: number;
  /** Where the active line sits, as a fraction of the height. */
  anchor?: number;
  sweep?: boolean;
  on: (p: Palette) => string;
  off: (p: Palette) => string;
  activeStyle?: (p: Palette) => CSSProperties;
  otherStyle?: (p: Palette) => CSSProperties;
  className?: string;
  pad?: string;
  /** Animation class played on the line that just became active. */
  enter?: string;
  /** Animation class played on the line that just finished. Hiding exits (ending at opacity 0) keep it hidden. */
  exit?: string;
  /** Reveal the active line from behind a mask (slides up). */
  mask?: boolean;
};

export function FocusList({ cfg, lines, idx, pos, palette, onLineTap }: EngineProps & { cfg: FocusCfg }) {
  const wrap = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const idxRef = useRef(idx);
  idxRef.current = idx;

  // Smoothly keep the active line at the anchor point (works while sizes animate, too).
  useEffect(() => {
    let raf = 0;
    let y = 0;
    let first = true;
    const loop = () => {
      const w = wrap.current;
      const el = inner.current?.querySelector<HTMLElement>(`[data-i="${Math.max(0, idxRef.current)}"]`);
      if (w && el && inner.current) {
        const target = w.clientHeight * (cfg.anchor ?? 0.46) - (el.offsetTop + el.offsetHeight / 2);
        y = first ? target : y + (target - y) * 0.14;
        first = false;
        inner.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [cfg.anchor]);

  const on = cfg.on(palette);
  const off = cfg.off(palette);
  const before = cfg.before ?? 3;
  const after = cfg.after ?? 5;
  const a = Math.max(0, idx);

  return (
    <div ref={wrap} className={`relative h-full w-full overflow-hidden ${cfg.className ?? ""}`} style={{ containerType: "inline-size" }}>
      <div
        ref={inner}
        className="absolute inset-x-0 top-0 will-change-transform"
        style={{
          padding: cfg.pad ?? "0 7cqw",
          textAlign: cfg.align,
          fontFamily: cfg.family,
          fontWeight: cfg.weight ?? 700,
          fontStyle: cfg.italic ? "italic" : undefined,
          textTransform: cfg.upper ? "uppercase" : undefined,
          letterSpacing: cfg.letterSpacing,
          lineHeight: cfg.lineHeight ?? 1.12,
        }}
      >
        {lines.map((line, i) => {
          const d = i - a;
          const dist = Math.abs(d);
          const exiting = d === -1 && !!cfg.exit && idx >= 0;
          const visible = exiting || (d < 0 ? -d <= before : d <= after);
          const isActive = i === idx;
          const zoom = isActive ? 1 : d < 0 ? (cfg.prevZoom ?? 1) : (cfg.nextZoom ?? 1);
          const blur = isActive ? 0 : Math.min(9, Math.max(0, dist - 1) * (cfg.blurStep ?? 1.4) + (dist >= 1 ? (cfg.blurStep ?? 1.4) * 0.35 : 0));
          const opacity = !visible ? 0 : isActive ? 1 : Math.max(0.12, (cfg.dim ?? 0.45) * (1 - (dist - 1) * 0.16));
          return (
            <div
              key={i}
              data-i={i}
              onClick={onLineTap ? () => onLineTap(i) : undefined}
              className={onLineTap ? "cursor-pointer" : undefined}
              style={{
                fontSize: cfg.size,
                zoom,
                margin: `0 0 ${cfg.gap ?? "0.42em"}`,
                opacity,
                filter: blur ? `blur(${blur.toFixed(1)}px)` : undefined,
                color: isActive && !cfg.sweep ? on : off,
                transition: "zoom .45s cubic-bezier(.2,.8,.2,1), opacity .45s, filter .45s, color .3s",
                minHeight: line.text ? undefined : "0.6em",
                ...(isActive ? cfg.activeStyle?.(palette) : cfg.otherStyle?.(palette)),
              }}
            >
              {isActive ? (
                <ActiveLine key={`a${i}`} cfg={cfg} line={line} next={nextT(lines, i)} pos={pos} on={on} off={off} />
              ) : exiting ? (
                <span key={`x${idx}`} className={`block ${cfg.exit}`}>
                  {line.text || "♪"}
                </span>
              ) : (
                line.text || "♪"
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ActiveLine({ cfg, line, next, pos, on, off }: { cfg: FocusCfg; line: LyricLine; next?: number; pos: number; on: string; off: string }) {
  const body = cfg.sweep && line.text ? <SweepText line={line} next={next} pos={pos} on={on} off={off} /> : line.text || "♪";
  if (cfg.mask)
    return (
      <span className="block overflow-hidden pb-[0.06em]">
        <span className="fx-mask">{body}</span>
      </span>
    );
  return <span className={`block ${cfg.enter ?? ""}`}>{body}</span>;
}

/* ───────────────────────── Stacked words ───────────────────────── */

export type StackCfg = {
  family: string;
  upper?: boolean;
  /** Max characters per row (0 = one word per row). */
  rowChars: number;
  align: "center" | "left" | "right" | "alternate" | "drift";
  color: (p: Palette) => string;
  charW?: number; // average glyph width in em, for auto-fit
  maxSize?: string;
  lineHeight?: number;
  style?: (p: Palette) => CSSProperties;
  /** Opacity of words not sung yet (0 = they appear as they're sung). */
  pending?: number;
  /** Animation for each word as it's sung. */
  wordIn?: string;
  /** Animation for the outgoing line; can depend on its alignment. */
  exit?: (mode: "left" | "right" | "center") => string;
  /** Tilt rows slightly, alternating. */
  tilt?: number;
};

function rows(words: LyricWord[], max: number): LyricWord[][] {
  if (max <= 0) return words.map((w) => [w]);
  const out: LyricWord[][] = [];
  let cur: LyricWord[] = [];
  let len = 0;
  for (const w of words) {
    if (cur.length && len + 1 + w.text.length > max) {
      out.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(w);
    len += (cur.length > 1 ? 1 : 0) + w.text.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

const EXIT_MS = 650;

export function StackWords({ cfg, lines, idx, pos, palette }: EngineProps & { cfg: StackCfg }) {
  // Remember the previous line for a moment so it can animate out.
  const memo = useRef({ idx, prev: -1, at: 0 });
  if (memo.current.idx !== idx) memo.current = { idx, prev: memo.current.idx, at: Date.now() };
  const { prev, at } = memo.current;
  const outgoing = prev >= 0 && prev !== idx && lines[prev]?.text && Date.now() - at < EXIT_MS ? prev : -1;

  const modeFor = (i: number): "left" | "right" | "center" =>
    cfg.align === "alternate" ? (["left", "right", "center"] as const)[i % 3] : cfg.align === "drift" ? (["center", "left"] as const)[i % 2] : cfg.align;

  const block = (i: number, leaving: boolean) => {
    const line = lines[i];
    if (!line?.text) return null;
    const words = wordTimes(line, nextT(lines, i));
    const rs = rows(words, cfg.rowChars);
    const longest = Math.max(...rs.map((r) => r.map((w) => w.text).join(" ").length), 3);
    const fontSize = `min(${(86 / (longest * (cfg.charW ?? 0.62))).toFixed(1)}cqw, ${cfg.maxSize ?? "30cqw"})`;
    const mode = modeFor(i);
    const justify = mode === "left" ? "flex-start" : mode === "right" ? "flex-end" : "center";
    return (
      <div
        key={`${leaving ? "out" : "in"}-${i}`}
        className={`absolute inset-0 flex items-center px-[7cqw] ${leaving ? "" : ""}`}
        style={{ pointerEvents: "none" }}
      >
        <div className={`flex w-full flex-col ${leaving ? (cfg.exit?.(mode) ?? "fx-out-fade") : ""}`} style={{ alignItems: justify, textAlign: mode }}>
          {rs.map((r, ri) => (
            <div
              key={ri}
              style={{
                fontFamily: cfg.family,
                fontSize,
                lineHeight: cfg.lineHeight ?? 1,
                color: cfg.color(palette),
                textTransform: cfg.upper ? "uppercase" : undefined,
                transform: cfg.tilt ? `rotate(${(ri + i) % 2 ? cfg.tilt : -cfg.tilt}deg)` : undefined,
                ...cfg.style?.(palette),
              }}
            >
              {r.map((w, wi) => {
                const sung = leaving || pos >= w.t;
                return (
                  <span key={wi} className={sung ? (leaving ? "inline-block" : (cfg.wordIn ?? "inline-block")) : "inline-block"} style={sung ? undefined : { opacity: cfg.pending ?? 0 }}>
                    {w.text}
                    {wi < r.length - 1 ? "\u00a0" : ""}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="relative h-full w-full" style={{ containerType: "inline-size" }}>
      {outgoing >= 0 && block(outgoing, true)}
      {idx >= 0 && block(idx, false)}
    </div>
  );
}

/* ───────────────────────── Word pop (over artwork) ───────────────────────── */

export function WordPop({ lines, pos, artSrc, palette }: EngineProps) {
  const all = useMemo(() => {
    const out: (LyricWord & { line: number; end: number })[] = [];
    lines.forEach((l, i) => {
      if (!l.text) return;
      const ws = wordTimes(l, nextT(lines, i));
      const end = l.t + lineDuration(l, nextT(lines, i));
      ws.forEach((w, wi) => out.push({ ...w, line: i, end: ws[wi + 1]?.t ?? end + 0.8 }));
    });
    return out;
  }, [lines]);

  let cur = -1;
  for (let i = 0; i < all.length && all[i].t <= pos; i++) cur = i;
  const live = cur >= 0 && pos < all[cur].end + 1.5;
  const fx: CSSProperties = {
    fontFamily: "Montserrat, Inter, sans-serif",
    fontWeight: 900,
    color: "#fff",
    textShadow: "-0.035em 0 rgba(255,40,190,.85), 0.035em 0 rgba(30,220,255,.85), 0 0 0.35em rgba(255,255,255,.45)",
    letterSpacing: "-0.03em",
    lineHeight: 1,
    whiteSpace: "nowrap",
  };
  // Slot 0 = word being sung (huge), 1–2 = previous words drifting up, 3 = leaving.
  const slots = [
    { x: 0, y: 10, size: (w: string) => Math.min(26, 76 / Math.max(2.4, w.length * 0.7)), o: 1 },
    { x: 8, y: -15, size: () => 10, o: 0.85 },
    { x: -6, y: -30, size: () => 6, o: 0.45 },
    { x: -10, y: -40, size: () => 4.5, o: 0 },
  ];
  const shown = live ? [0, 1, 2, 3].map((k) => ({ k, w: all[cur - k] })).filter((x) => x.w && x.w.line >= all[cur].line - 1) : [];

  return (
    <div className="relative h-full w-full overflow-hidden" style={{ containerType: "inline-size" }}>
      {artSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={artSrc} alt="" className="st-kenburns absolute inset-0 h-full w-full object-cover" style={{ filter: "saturate(1.8) contrast(1.15) blur(1px)" }} />
      ) : (
        <div className="absolute inset-0" style={{ background: `radial-gradient(circle at 30% 30%, ${palette.vibrant}, ${palette.dark})` }} />
      )}
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${palette.vibrant}66, transparent 45%, #3a0cff55)`, mixBlendMode: "screen" }} />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,.65))]" />
      <div className="absolute inset-0">
        {shown.map(({ k, w }) => {
          const s = slots[k];
          return (
            <div
              key={cur - k}
              className="absolute left-1/2 top-1/2"
              style={{
                transform: `translate(-50%, -50%) translate(${s.x}cqw, ${s.y}cqw)`,
                opacity: s.o,
                transition: "transform .45s cubic-bezier(.2,.8,.2,1), opacity .45s, font-size .45s cubic-bezier(.2,.8,.2,1), filter .45s",
                fontSize: `${s.size(w.text)}cqw`,
                filter: k >= 2 ? "blur(1px)" : undefined,
                ...fx,
              }}
            >
              <span className={k === 0 ? "st-pop inline-block" : "inline-block"}>{w.text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ───────────────────────── Typewriter (original) ───────────────────────── */

export function Typewriter({ lines, idx, pos, palette }: EngineProps) {
  const line = lines[idx];
  const prog = line ? lineProgress(line, nextT(lines, idx), pos) : 0;
  const shown = line ? line.text.slice(0, Math.ceil(line.text.length * Math.min(1, prog * 1.15))) : "";
  const past = lines.slice(Math.max(0, idx - 4), Math.max(0, idx)).filter((l) => l.text);
  const ink = `hsl(${palette.hue} 70% 78%)`;
  return (
    <div className="flex h-full w-full flex-col justify-center px-[8cqw] font-[Space_Mono]" style={{ fontFamily: "'Space Mono', monospace", containerType: "inline-size" }}>
      {past.map((l, i) => (
        <p key={`${idx}-${i}`} className="mb-[2.5cqw]" style={{ color: ink, opacity: 0.18 + (i / Math.max(1, past.length)) * 0.3, fontSize: "min(4.2cqw, 22px)" }}>
          <span className="opacity-60">&gt; </span>
          {l.text}
        </p>
      ))}
      <p className="mt-[2cqw] font-bold" style={{ color: ink, fontSize: "min(8.5cqw, 56px)", lineHeight: 1.25, textShadow: `0 0 18px hsl(${palette.hue} 90% 60% / .55)` }}>
        <span className="opacity-60">&gt; </span>
        {shown}
        <span className="st-caret">▌</span>
      </p>
    </div>
  );
}

/* ───────────────────────── Vinyl (original) ───────────────────────── */

export function Vinyl({ lines, idx, pos, palette, artSrc }: EngineProps) {
  const line = lines[idx];
  const next = lines.slice(idx + 1).find((l) => l.text);
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-[7cqw] px-[7cqw] text-center" style={{ containerType: "inline-size" }}>
      <div className="relative aspect-square w-[min(62cqw,360px)]">
        <div
          className="st-spin absolute inset-0 rounded-full shadow-[0_30px_80px_rgba(0,0,0,.6)]"
          style={{
            background: "repeating-radial-gradient(circle at center, #111 0 2px, #1b1b1b 2px 4px), radial-gradient(circle, #222, #000)",
          }}
        >
          <div className="absolute inset-0 rounded-full" style={{ background: "conic-gradient(from 30deg, transparent 0 10%, rgba(255,255,255,.08) 14%, transparent 20% 60%, rgba(255,255,255,.06) 64%, transparent 70%)" }} />
          <div className="absolute inset-[31%] overflow-hidden rounded-full border-4 border-black/60" style={{ background: palette.vibrant }}>
            {artSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={artSrc} alt="" className="h-full w-full object-cover" />
            )}
          </div>
          <div className="absolute left-1/2 top-1/2 h-[3%] w-[3%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-black" />
        </div>
      </div>
      <div className="min-h-[30cqw]">
        <p key={idx} className="st-stack-in font-bold text-white" style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "min(7.5cqw, 46px)", lineHeight: 1.15 }}>
          {line?.text ? <SweepText line={line} next={nextT(lines, idx)} pos={pos} on="#fff" off="rgba(255,255,255,.35)" /> : "♪"}
        </p>
        {next && (
          <p className="mt-[3cqw] text-white/35" style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "min(4.6cqw, 26px)" }}>
            {next.text}
          </p>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Cinema subtitles (original) ───────────────────────── */

export function Cinema({ lines, idx, track, artSrc, palette }: EngineProps) {
  const line = lines[idx];
  const prev = idx > 0 ? lines[idx - 1] : null;
  const outline = "0 0 2px #000, 0 0 2px #000, 0 2px 4px rgba(0,0,0,.9), 0 0 18px rgba(0,0,0,.6)";
  return (
    <div className="relative flex h-full w-full flex-col" style={{ containerType: "inline-size" }}>
      <div className="relative z-10 flex h-[13%] items-end justify-center bg-black pb-3">
        <p className="text-[10px] tracking-[0.5em] text-white/50" style={{ fontFamily: "'Space Mono', monospace" }}>
          NOW SHOWING · {track.name.toUpperCase()}
        </p>
      </div>
      <div className="relative flex-1 overflow-hidden">
        {artSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={artSrc} alt="" className="st-kenburns absolute inset-0 h-full w-full object-cover" style={{ filter: "blur(18px) saturate(1.2) brightness(.55)" }} />
        ) : (
          <div className="absolute inset-0" style={{ background: `linear-gradient(${palette.base}, ${palette.dark})` }} />
        )}
        <div className="absolute inset-x-0 bottom-[8%] flex flex-col items-center px-[8cqw] text-center">
          {prev?.text && (
            <p key={`p${idx}`} className="st-fade-out mb-2 text-white/60" style={{ fontFamily: "Inter, sans-serif", fontWeight: 600, fontSize: "min(4.4cqw, 24px)", textShadow: outline }}>
              {prev.text}
            </p>
          )}
          <p key={idx} className="st-stack-in" style={{ fontFamily: "Inter, sans-serif", fontWeight: 600, fontSize: "min(6.4cqw, 40px)", color: "#fff6c8", textShadow: outline, lineHeight: 1.25 }}>
            {line?.text || "♪ ♪ ♪"}
          </p>
        </div>
      </div>
      <div className="relative z-10 flex h-[13%] items-start justify-center bg-black pt-3">
        <p className="text-[10px] tracking-[0.5em] text-white/40" style={{ fontFamily: "'Space Mono', monospace" }}>
          {track.artist.toUpperCase()}
        </p>
      </div>
    </div>
  );
}

export function Layer({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  return (
    <div className="pointer-events-none absolute inset-0" style={style}>
      {children}
    </div>
  );
}
