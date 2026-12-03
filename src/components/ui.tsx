import Link from "next/link";
import type { ReactNode } from "react";

function hue(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
}

export function Avatar({ name, src, size = 48, ring = false }: { name: string; src?: string | null; size?: number; ring?: boolean }) {
  const h = hue(name);
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-display font-bold text-black ${ring ? "ring-2 ring-lime ring-offset-2 ring-offset-bg" : ""}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: `linear-gradient(135deg, hsl(${h} 90% 70%), hsl(${(h + 60) % 360} 90% 60%))`,
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

/** Square tile for an artist (Last.fm no longer serves artist photos, so we draw one). */
export function ArtistTile({ name, size = 56, highlight = false }: { name: string; size?: number; highlight?: boolean }) {
  const h = hue(name);
  return (
    <span
      className={`inline-flex shrink-0 items-end justify-start overflow-hidden rounded-xl p-1.5 font-display font-bold leading-none text-white/95 ${highlight ? "ring-2 ring-lime" : ""}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, size * 0.18),
        background: `radial-gradient(circle at 30% 20%, hsl(${h} 80% 60%), hsl(${(h + 40) % 360} 70% 25%))`,
      }}
      aria-hidden="true"
    >
      {name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
    </span>
  );
}

export function MatchRing({ score, size = 120, stroke = 10, label = true }: { score: number; size?: number; stroke?: number; label?: boolean }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(99, score)) / 100;
  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#2A2A38" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="#C6FF3D"
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="ring-anim"
          style={{ ["--ring-full" as string]: c }}
        />
      </svg>
      {label && (
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display font-bold text-lime" style={{ fontSize: size * 0.27 }}>
            {score}%
          </span>
          {size >= 100 && <span className="text-[10px] uppercase tracking-widest text-muted">match</span>}
        </span>
      )}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[16px] border border-line bg-card ${className}`}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <h2 className="text-lg font-bold">{children}</h2>
      {action}
    </div>
  );
}

export function PillLink({ href, children, active }: { href: string; children: ReactNode; active?: boolean }) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${active ? "border-lime bg-lime text-black" : "border-line bg-raised text-white/80 hover:border-white/30"}`}
    >
      {children}
    </Link>
  );
}

export function spotifySearch(q: string) {
  return `https://open.spotify.com/search/${encodeURIComponent(q)}`;
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
export function countryName(code: string) {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

export function timeAgo(iso: string | null | undefined) {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function GradientCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`relative overflow-hidden rounded-[16px] border border-white/10 p-5 ${className}`}
      style={{ background: "linear-gradient(135deg, rgba(139,92,255,0.45), rgba(255,79,163,0.35) 60%, rgba(21,21,29,0.9))" }}
    >
      {children}
    </div>
  );
}
