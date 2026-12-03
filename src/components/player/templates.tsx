"use client";
import type { CSSProperties, ReactNode } from "react";
import { Cinema, FocusList, Layer, StackWords, Typewriter, Vinyl, WordPop, type EngineProps, type FocusCfg, type StackCfg } from "./engines";
import type { Palette } from "./palette";

export type Template = {
  id: string;
  name: string;
  group: "yours" | "originals";
  blurb: string;
  /** Background of the stage. */
  stage: (p: Palette) => CSSProperties;
  overlay?: (p: Palette) => ReactNode;
  /** Title card (intro / instrumental) styling. */
  title: { family: string; color: (p: Palette) => string; upper?: boolean; blur?: number; align?: "left" | "center" };
  /** Supports tapping a line to fix the sync. */
  tapSync?: boolean;
  /** Draws its own background (e.g. full-bleed artwork). */
  fullBleed?: boolean;
  Render: (props: EngineProps) => ReactNode;
  /** Font + colour shown on the picker card. */
  preview: { family: string; color: (p: Palette) => string; text: string; style?: CSSProperties };
};

/* ───────────── overlays ───────────── */

const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

export const Grain = ({ opacity = 0.12 }: { opacity?: number }) => <Layer style={{ backgroundImage: GRAIN, opacity, mixBlendMode: "overlay" }} />;
const Scanlines = ({ opacity = 0.35 }: { opacity?: number }) => (
  <Layer style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,.55) 0 1px, transparent 1px 3px)", opacity }} />
);
const Vignette = ({ strength = 0.55 }: { strength?: number }) => <Layer style={{ background: `radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,${strength}))` }} />;
const Bokeh = ({ p }: { p: Palette }) => (
  <Layer>
    {[
      [12, 18, 34],
      [78, 12, 26],
      [85, 55, 38],
      [8, 70, 30],
      [55, 85, 22],
      [40, 35, 18],
    ].map(([x, y, s], i) => (
      <span
        key={i}
        className="st-float absolute rounded-full"
        style={{ left: `${x}%`, top: `${y}%`, width: `${s}vmin`, height: `${s}vmin`, background: `hsl(${p.hue + i * 12} 45% 55% / .22)`, filter: "blur(18px)", animationDelay: `${i * -3}s` }}
      />
    ))}
  </Layer>
);
const Stars = () => (
  <Layer
    style={{
      backgroundImage:
        "radial-gradient(1.5px 1.5px at 20% 30%, #fff8, transparent), radial-gradient(1px 1px at 70% 20%, #fff9, transparent), radial-gradient(2px 2px at 40% 80%, #fff6, transparent), radial-gradient(1px 1px at 85% 65%, #fffa, transparent), radial-gradient(1.5px 1.5px at 10% 85%, #fff7, transparent), radial-gradient(1px 1px at 55% 50%, #fff8, transparent)",
      backgroundSize: "260px 260px",
    }}
  />
);
const Aurora = ({ p }: { p: Palette }) => (
  <Layer>
    <span className="st-blob absolute -left-1/4 -top-1/4 h-[80vmax] w-[80vmax] rounded-full" style={{ background: p.vibrant, opacity: 0.55, filter: "blur(90px)" }} />
    <span className="st-blob absolute -bottom-1/3 -right-1/4 h-[70vmax] w-[70vmax] rounded-full" style={{ background: `hsl(${p.hue + 60} 80% 50%)`, opacity: 0.4, filter: "blur(100px)", animationDelay: "-7s" }} />
    <span className="st-blob absolute left-1/4 top-1/3 h-[50vmax] w-[50vmax] rounded-full" style={{ background: `hsl(${p.hue - 50} 80% 45%)`, opacity: 0.35, filter: "blur(110px)", animationDelay: "-13s" }} />
  </Layer>
);

const focus = (cfg: FocusCfg) =>
  function FocusTemplate(props: EngineProps) {
    return <FocusList {...props} cfg={cfg} />;
  };
const stack = (cfg: StackCfg) =>
  function StackTemplate(props: EngineProps) {
    return <StackWords {...props} cfg={cfg} />;
  };

const hsla = (p: Palette, s: number, l: number, a = 1) => `hsl(${p.hue} ${s}% ${l}% / ${a})`;

/* ───────────── templates ───────────── */

export const TEMPLATES: Template[] = [
  // ── Inspired by your references ──
  {
    id: "classic",
    name: "Spotlight",
    group: "yours",
    blurb: "Big clean lines, words light up as they're sung",
    stage: (p) => ({ background: `linear-gradient(180deg, ${hsla(p, 45, 16)}, ${hsla(p, 50, 7)})` }),
    overlay: () => (
      <>
        <Grain />
        <Vignette strength={0.4} />
      </>
    ),
    title: { family: "Archivo Black, sans-serif", color: () => "#f4eeee" },
    tapSync: true,
    Render: focus({
      align: "left",
      family: "'Plus Jakarta Sans', Inter, sans-serif",
      weight: 800,
      size: "min(8.2cqw, 56px)",
      lineHeight: 1.12,
      letterSpacing: "-0.025em",
      before: 2,
      after: 4,
      blurStep: 1.7,
      dim: 0.42,
      sweep: true,
      enter: "fx-lift",
      on: () => "#ffffff",
      off: () => "rgba(255,255,255,.38)",
    }),
    preview: { family: "'Plus Jakarta Sans', sans-serif", color: () => "#fff", text: "words light up", style: { fontWeight: 800, letterSpacing: "-0.02em" } },
  },
  {
    id: "marker",
    name: "Marker",
    group: "yours",
    blurb: "Hand-scrawled words stacked on a pastel wall",
    stage: (p) => ({ background: `radial-gradient(ellipse at 50% 40%, ${hsla(p, 55, 80)}, ${hsla(p, 40, 68)})` }),
    overlay: () => (
      <>
        <Grain opacity={0.22} />
        <Vignette strength={0.18} />
      </>
    ),
    title: { family: "'Permanent Marker', cursive", color: (p) => hsla(p, 60, 12), blur: 2 },
    Render: stack({
      family: "'Permanent Marker', cursive",
      upper: true,
      rowChars: 0,
      align: "drift",
      color: (p) => hsla(p, 60, 10),
      charW: 0.86,
      maxSize: "19cqw",
      lineHeight: 1.0,
      pending: 0,
      tilt: 1.6,
      wordIn: "fx-write",
      exit: () => "fx-out-smudge",
      style: (p) => ({ textShadow: `0 0 1px ${hsla(p, 60, 10, 0.6)}, 0.02em 0.03em 0 ${hsla(p, 50, 40, 0.18)}` }),
    }),
    preview: { family: "'Permanent Marker', cursive", color: (p) => hsla(p, 60, 12), text: "SCRAWL" },
  },
  {
    id: "poster",
    name: "Gold Poster",
    group: "yours",
    blurb: "Condensed 3D gold type that jumps side to side",
    stage: (p) => ({ background: `radial-gradient(ellipse at 50% 30%, hsl(${p.hue} 60% 22%), hsl(${p.hue} 70% 7%))` }),
    overlay: () => (
      <>
        <Stars />
        <Grain opacity={0.1} />
      </>
    ),
    title: { family: "Anton, sans-serif", color: () => "#f5d35b", blur: 2 },
    Render: stack({
      family: "Anton, sans-serif",
      upper: true,
      rowChars: 13,
      align: "alternate",
      color: () => "#f5d35b",
      charW: 0.44,
      maxSize: "26cqw",
      lineHeight: 0.96,
      pending: 0,
      wordIn: "fx-slam",
      exit: (m) => (m === "right" ? "fx-out-right" : m === "left" ? "fx-out-left" : "fx-out-up"),
      style: () => ({ textShadow: "0.02em 0.02em 0 #c99a2e, 0.04em 0.04em 0 #a87a1c, 0.06em 0.06em 0 #7a5410, 0.08em 0.1em 0.12em rgba(0,0,0,.5)" }),
    }),
    preview: { family: "Anton, sans-serif", color: () => "#f5d35b", text: "GOLD", style: { textShadow: "2px 2px 0 #a87a1c" } },
  },
  {
    id: "glitch",
    name: "Arcade Glitch",
    group: "yours",
    blurb: "Chunky arcade caps with RGB split and scanlines",
    stage: (p) => ({ background: `linear-gradient(180deg, hsl(${p.hue} 20% 12%), hsl(${p.hue} 25% 6%))` }),
    overlay: () => (
      <>
        <Scanlines opacity={0.3} />
        <Vignette />
      </>
    ),
    title: { family: "Bungee, sans-serif", color: () => "#f2f2f7" },
    tapSync: true,
    Render: focus({
      align: "left",
      family: "Bungee, sans-serif",
      weight: 400,
      upper: true,
      size: "min(8.4cqw, 60px)",
      lineHeight: 1.02,
      prevZoom: 0.42,
      nextZoom: 0.75,
      before: 2,
      after: 4,
      blurStep: 2.4,
      dim: 0.75,
      gap: "0.5em",
      anchor: 0.42,
      enter: "fx-glitch",
      on: () => "#fbfbff",
      off: () => "rgba(240,240,255,.8)",
      activeStyle: () => ({ textShadow: "-0.05em 0 #ff2f7e, 0.05em 0 #23e5ff" }),
      otherStyle: () => ({ textShadow: "-0.03em 0 #ff2f7e88, 0.03em 0 #23e5ff88" }),
    }),
    preview: { family: "Bungee, sans-serif", color: () => "#fff", text: "GLITCH", style: { textShadow: "-2px 0 #ff2f7e, 2px 0 #23e5ff" } },
  },
  {
    id: "script",
    name: "Diary",
    group: "yours",
    blurb: "Soft handwriting on paper, great for Hindi too",
    stage: (p) => ({ background: `radial-gradient(ellipse at 50% 40%, hsl(${p.hue} 30% 92%), hsl(${p.hue} 18% 78%))` }),
    overlay: () => (
      <>
        <Grain opacity={0.18} />
        <Vignette strength={0.22} />
      </>
    ),
    title: { family: "'Caveat Brush', Kalam, cursive", color: () => "#2a1a12", upper: false, blur: 1.5 },
    tapSync: true,
    Render: focus({
      align: "center",
      family: "'Caveat Brush', Kalam, cursive",
      weight: 400,
      size: "min(10cqw, 66px)",
      lineHeight: 1.1,
      enter: "fx-rise",
      prevZoom: 0.55,
      nextZoom: 0.55,
      before: 1,
      after: 1,
      blurStep: 2.2,
      dim: 0.55,
      on: () => "#22140d",
      off: () => "rgba(40,25,18,.45)",
    }),
    preview: { family: "'Caveat Brush', Kalam, cursive", color: () => "#22140d", text: "dear diary" },
  },
  {
    id: "condensed",
    name: "Headline",
    group: "yours",
    blurb: "Tall condensed caps, right-aligned like a magazine",
    stage: (p) => ({ background: `radial-gradient(ellipse at 50% 40%, hsl(${p.hue} 8% 88%), hsl(${p.hue} 6% 72%))` }),
    overlay: () => (
      <>
        <Grain opacity={0.2} />
        <Vignette strength={0.25} />
      </>
    ),
    title: { family: "'Bebas Neue', sans-serif", color: () => "#151515" },
    tapSync: true,
    Render: focus({
      align: "right",
      family: "'Bebas Neue', Oswald, sans-serif",
      weight: 400,
      upper: true,
      size: "min(13cqw, 88px)",
      lineHeight: 0.9,
      letterSpacing: "0.005em",
      mask: true,
      prevZoom: 0.5,
      nextZoom: 0.55,
      before: 1,
      after: 3,
      blurStep: 3,
      dim: 0.5,
      gap: "0.28em",
      anchor: 0.38,
      sweep: true,
      on: () => "#121212",
      off: () => "rgba(20,20,20,.38)",
    }),
    preview: { family: "'Bebas Neue', sans-serif", color: () => "#121212", text: "HEADLINE", style: { fontSize: "2rem" } },
  },
  {
    id: "bokeh",
    name: "Velvet",
    group: "yours",
    blurb: "Italic serif glowing through soft bokeh lights",
    stage: (p) => ({ background: `radial-gradient(ellipse at 50% 50%, hsl(${p.hue} 45% 20%), hsl(${p.hue} 55% 7%))` }),
    overlay: (p) => (
      <>
        <Bokeh p={p} />
        <Grain opacity={0.12} />
      </>
    ),
    title: { family: "'Playfair Display', serif", color: () => "#ffe1d6", upper: false },
    tapSync: true,
    Render: focus({
      align: "center",
      family: "'Playfair Display', serif",
      weight: 800,
      italic: true,
      size: "min(8cqw, 54px)",
      lineHeight: 1.1,
      before: 3,
      after: 4,
      blurStep: 1.8,
      dim: 0.4,
      enter: "fx-bloom",
      on: () => "#ffe6dc",
      off: (p) => hsla(p, 35, 72, 0.7),
      activeStyle: () => ({ textShadow: "0 0 18px rgba(255,190,170,.65), 0 0 2px rgba(255,255,255,.6)" }),
    }),
    preview: { family: "'Playfair Display', serif", color: () => "#ffe6dc", text: "velvet", style: { fontStyle: "italic", fontWeight: 800 } },
  },
  {
    id: "neon",
    name: "Neon Sign",
    group: "yours",
    blurb: "Outlined red neon tubes on a dark wall",
    stage: () => ({ background: "radial-gradient(ellipse at 50% 45%, #2a0a0c, #0b0506)" }),
    overlay: () => (
      <>
        <Scanlines opacity={0.25} />
        <Vignette strength={0.7} />
      </>
    ),
    title: { family: "'Rubik Mono One', sans-serif", color: () => "#ff4b4b" },
    tapSync: true,
    Render: focus({
      align: "center",
      family: "'Rubik Mono One', 'Archivo Black', sans-serif",
      weight: 400,
      upper: true,
      size: "min(6.2cqw, 44px)",
      lineHeight: 1.18,
      letterSpacing: "-0.035em",
      gap: "0.7em",
      enter: "fx-flicker",
      before: 1,
      after: 1,
      blurStep: 2.6,
      dim: 0.5,
      on: () => "rgba(255,70,70,.12)",
      off: () => "rgba(255,70,70,.05)",
      activeStyle: () => ({ WebkitTextStroke: "0.035em #ff4f4f", textShadow: "0 0 10px #ff2a2a, 0 0 28px #ff1a1a99" }),
      otherStyle: () => ({ WebkitTextStroke: "0.03em #b52b2b", textShadow: "0 0 8px #ff2a2a55" }),
    }),
    preview: { family: "'Rubik Mono One', sans-serif", color: () => "transparent", text: "NEON", style: { WebkitTextStroke: "1.5px #ff4f4f", textShadow: "0 0 10px #ff2a2a" } },
  },
  {
    id: "block",
    name: "Red Block",
    group: "yours",
    blurb: "Heavy black caps on bold colour, next lines blurred",
    stage: (p) => ({ background: `radial-gradient(ellipse at 50% 40%, hsl(${p.hue} 85% 48%), hsl(${p.hue} 90% 36%))` }),
    overlay: () => (
      <>
        <Grain opacity={0.28} />
        <Vignette strength={0.25} />
      </>
    ),
    title: { family: "'Archivo Black', sans-serif", color: () => "#120606" },
    tapSync: true,
    Render: focus({
      align: "left",
      family: "'Archivo Black', sans-serif",
      weight: 400,
      upper: true,
      size: "min(7.8cqw, 54px)",
      lineHeight: 0.98,
      letterSpacing: "-0.01em",
      before: 0,
      after: 4,
      blurStep: 3.2,
      dim: 0.7,
      anchor: 0.3,
      sweep: true,
      enter: "fx-rise",
      exit: "fx-out-up",
      on: () => "#0d0505",
      off: () => "rgba(20,5,5,.55)",
    }),
    preview: { family: "'Archivo Black', sans-serif", color: () => "#0d0505", text: "BLOCK" },
  },
  {
    id: "pop",
    name: "Word Pop",
    group: "yours",
    blurb: "One word at a time, huge, over the album art",
    stage: () => ({ background: "#000" }),
    fullBleed: true,
    title: { family: "Montserrat, sans-serif", color: () => "#fff" },
    Render: (props) => <WordPop {...props} />,
    preview: { family: "Montserrat, sans-serif", color: () => "#fff", text: "pop", style: { fontWeight: 900, textShadow: "-2px 0 #ff28be, 2px 0 #1edcff" } },
  },

  // ── SoundTwin originals ──
  {
    id: "aurora",
    name: "Aurora",
    group: "originals",
    blurb: "Album colours drifting behind centred lyrics",
    stage: (p) => ({ background: hsla(p, 40, 8) }),
    overlay: (p) => (
      <>
        <Aurora p={p} />
        <Grain opacity={0.1} />
      </>
    ),
    title: { family: "'Plus Jakarta Sans', sans-serif", color: () => "#fff" },
    tapSync: true,
    Render: focus({
      align: "center",
      family: "'Plus Jakarta Sans', sans-serif",
      weight: 800,
      size: "min(7.8cqw, 52px)",
      letterSpacing: "-0.025em",
      before: 2,
      after: 3,
      blurStep: 1.4,
      dim: 0.45,
      sweep: true,
      enter: "fx-zoom",
      on: () => "#fff",
      off: () => "rgba(255,255,255,.35)",
    }),
    preview: { family: "'Plus Jakarta Sans', sans-serif", color: () => "#fff", text: "aurora", style: { fontWeight: 800 } },
  },
  {
    id: "typewriter",
    name: "Terminal",
    group: "originals",
    blurb: "Each line types itself out on a glowing terminal",
    stage: (p) => ({ background: `radial-gradient(ellipse at 50% 50%, hsl(${p.hue} 30% 9%), #030303)` }),
    overlay: () => (
      <>
        <Scanlines opacity={0.4} />
        <Vignette strength={0.7} />
      </>
    ),
    title: { family: "'Space Mono', monospace", color: (p) => `hsl(${p.hue} 70% 78%)`, upper: false, align: "left" },
    Render: (props) => <Typewriter {...props} />,
    preview: { family: "'Space Mono', monospace", color: (p) => `hsl(${p.hue} 70% 78%)`, text: "> type_", style: { fontWeight: 700 } },
  },
  {
    id: "vinyl",
    name: "Vinyl",
    group: "originals",
    blurb: "A spinning record with the line below",
    stage: (p) => ({ background: `linear-gradient(180deg, hsl(${p.hue} 35% 20%), hsl(${p.hue} 40% 6%))` }),
    overlay: () => <Grain opacity={0.1} />,
    title: { family: "'Space Grotesk', sans-serif", color: () => "#fff" },
    Render: (props) => <Vinyl {...props} />,
    preview: { family: "'Space Grotesk', sans-serif", color: () => "#fff", text: "◉ vinyl", style: { fontWeight: 700 } },
  },
  {
    id: "cinema",
    name: "Cinema",
    group: "originals",
    blurb: "Letterboxed film subtitles over blurred artwork",
    stage: () => ({ background: "#000" }),
    fullBleed: true,
    title: { family: "'Playfair Display', serif", color: () => "#fff6c8", upper: false },
    Render: (props) => <Cinema {...props} />,
    preview: { family: "Inter, sans-serif", color: () => "#fff6c8", text: "subtitles", style: { fontWeight: 600, textShadow: "0 0 2px #000, 0 2px 4px #000" } },
  },
];

export const templateById = (id: string | null | undefined) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];

/** Pick a template per song (stable for the same track). */
export function templateForTrack(key: string): Template {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 33 + key.charCodeAt(i)) >>> 0;
  return TEMPLATES[h % TEMPLATES.length];
}
