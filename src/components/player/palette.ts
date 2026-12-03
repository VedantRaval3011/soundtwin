"use client";

export type Palette = {
  /** Most common colour of the artwork. */
  base: string;
  /** Most saturated colour. */
  vibrant: string;
  /** Deep background version of the base. */
  dark: string;
  /** Pale pastel version of the base. */
  light: string;
  /** Text colour that reads on `light`. */
  ink: string;
  hue: number;
};

type HSL = [number, number, number];

function rgbToHsl(r: number, g: number, b: number): HSL {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return [h, s, l];
}

const hsl = (h: number, s: number, l: number) => `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;

export function paletteFromHue(h: number, s = 0.55): Palette {
  return {
    base: hsl(h, s, 0.45),
    vibrant: hsl(h, Math.min(1, s + 0.3), 0.55),
    dark: hsl(h, Math.min(0.7, s), 0.1),
    light: hsl(h, Math.min(0.55, s), 0.78),
    ink: hsl(h, 0.5, 0.12),
    hue: h,
  };
}

/** Deterministic fallback from text (when there's no artwork). */
export function paletteFromText(text: string): Palette {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
  return paletteFromHue(h);
}

/** Read the artwork through our same-origin proxy and pick its colours. */
export async function paletteFromImage(url: string): Promise<Palette | null> {
  const src = url.startsWith("/") ? url : `/api/art?u=${encodeURIComponent(url)}`;
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const size = 32;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, size, size);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, size, size).data;
  } catch {
    return null;
  }
  // Bucket hues (12 × 30°) weighted by saturation, and track the overall average.
  const buckets = Array.from({ length: 12 }, () => ({ w: 0, s: 0, l: 0, n: 0 }));
  let vib: HSL = [0, 0, 0];
  let vibScore = -1;
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    if (l < 0.06 || l > 0.96) continue;
    const b = buckets[Math.floor(h / 30) % 12];
    const w = 0.15 + s;
    b.w += w;
    b.s += s;
    b.l += l;
    b.n++;
    const score = s * (1 - Math.abs(l - 0.5) * 1.6);
    if (score > vibScore) {
      vibScore = score;
      vib = [h, s, l];
    }
  }
  const top = buckets.map((b, i) => ({ ...b, i })).sort((a, b) => b.w - a.w)[0];
  if (!top || top.n === 0) return null;
  const h = top.i * 30 + 15;
  const s = top.s / top.n;
  const p = paletteFromHue(s < 0.12 ? vib[0] : h, Math.max(0.2, Math.min(0.85, s)));
  p.vibrant = hsl(vib[0], Math.max(0.55, vib[1]), Math.min(0.6, Math.max(0.45, vib[2])));
  // Greyscale art → neutral warm greys instead of a random hue.
  if (s < 0.08 && vib[1] < 0.15) Object.assign(p, paletteFromHue(30, 0.08), { vibrant: hsl(0, 0.75, 0.5) });
  return p;
}
