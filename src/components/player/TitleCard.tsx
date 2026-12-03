import type { CSSProperties } from "react";

/** Intro / instrumental card: small heavy artist name, huge blurred song title. */
export function TitleCard({
  title,
  artist,
  family,
  color,
  sub,
  upper = true,
  blur = 3,
  align = "center",
}: {
  title: string;
  artist: string;
  family: string;
  color: string;
  sub?: string | null;
  upper?: boolean;
  blur?: number;
  align?: "left" | "center";
}) {
  const t = upper ? title.toUpperCase() : title;
  const len = Math.max(...t.split(/\s+/).map((w) => w.length), 4);
  const style: CSSProperties = {
    fontFamily: family,
    color,
    fontSize: `min(${Math.min(20, 86 / (len * 0.74)).toFixed(1)}cqw, 150px)`,
    overflowWrap: len > 14 ? "anywhere" : "normal",
    filter: `blur(${blur}px)`,
    lineHeight: 0.95,
  };
  return (
    <div className={`st-title-card flex h-full w-full flex-col justify-center px-[7cqw] ${align === "center" ? "items-center text-center" : "items-start text-left"}`}>
      <div className="w-full max-w-[900px]">
        <p className="mb-[2cqw] text-left font-black tracking-wide" style={{ fontFamily: family, color, fontSize: "min(7cqw, 42px)" }}>
          {upper ? artist.toUpperCase() : artist}
        </p>
        <h1 className="st-title-blur font-black" style={style}>
          {t}
        </h1>
        {sub && (
          <p className="mt-[5cqw] text-sm font-medium opacity-70" style={{ color, fontFamily: "Inter, sans-serif" }}>
            {sub}
          </p>
        )}
      </div>
    </div>
  );
}
