import { BLUE, GREEN, ORANGE, RED, WHITE, YELLOW, type ColorId } from "../cube/model";

export type RGB = [number, number, number];
export type Lab = [number, number, number];

const toLinear = (c: number) => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};

export function rgbToLab([r, g, b]: RGB): Lab {
  const R = toLinear(r);
  const G = toLinear(g);
  const B = toLinear(b);
  // sRGB -> XYZ (D65), normalised by the reference white
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function rgbToHsv([r, g, b]: RGB): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

/** Hue angle in Lab space, degrees 0..360. Red ≈ 25-40°, orange ≈ 50-70°. */
export const labHue = ([, a, b]: Lab) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;

/**
 * Quick single-sticker guess, used only for live feedback while aiming the
 * camera. The real classification looks at all 54 stickers together.
 */
export function guessColor(rgb: RGB): ColorId {
  const [h, s, v] = rgbToHsv(rgb);
  if (s < 0.28 && v > 0.35) return WHITE;
  if (h < 14 || h >= 320) return RED;
  if (h < 42) return ORANGE;
  if (h < 80) return YELLOW;
  if (h < 175) return GREEN;
  if (h < 265) return BLUE;
  return s < 0.35 ? WHITE : RED;
}

/** Red and orange are easy to confuse live, so treat them as one family for warnings. */
export const sameFamily = (a: ColorId, b: ColorId) => a === b || ((a === RED || a === ORANGE) && (b === RED || b === ORANGE));

/**
 * Sample the 9 sticker colours from a square RGBA image of the face.
 * Uses the per-channel median of each cell's inner area, which ignores
 * glare spots and the black plastic between stickers.
 */
export function sampleCells(data: Uint8ClampedArray, size: number): RGB[] {
  const cell = size / 3;
  const inset = cell * 0.3;
  const out: RGB[] = [];
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++) {
      rs.length = gs.length = bs.length = 0;
      const x0 = Math.round(col * cell + inset);
      const x1 = Math.round((col + 1) * cell - inset);
      const y0 = Math.round(row * cell + inset);
      const y1 = Math.round((row + 1) * cell - inset);
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * size + x) * 4;
          rs.push(data[i]);
          gs.push(data[i + 1]);
          bs.push(data[i + 2]);
        }
      out.push([median(rs), median(gs), median(bs)]);
    }
  return out;
}

function median(a: number[]): number {
  if (!a.length) return 0;
  a.sort((x, y) => x - y);
  return a[a.length >> 1];
}

/** Largest per-channel change between two samplings (for "hold still" detection). */
export function maxDelta(a: RGB[], b: RGB[]): number {
  let m = 0;
  for (let i = 0; i < a.length; i++)
    for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(a[i][k] - b[i][k]));
  return m;
}
