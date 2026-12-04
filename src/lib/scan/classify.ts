import {
  DEFAULT_SCHEME,
  FACES,
  MIRRORED_SCHEME,
  centerSlot,
  type CubeState,
} from "../cube/model";
import { validateCube } from "../cube/validate";
import { labHue, rgbToLab, type Lab, type RGB } from "./color";

export interface ScanResult {
  state: CubeState;
  /** 0..1 per slot; centres are 1 */
  confidence: number[];
  /** slots the user should double-check */
  uncertain: number[];
  valid: boolean;
  /** whether red sits on the right (detected from the centres) */
  mirrored: boolean;
  /** stickers that were changed to make the cube valid */
  repaired: number[];
}

const UNCERTAIN_BELOW = 0.18;

/**
 * Colour distance in lightness / chroma / hue terms. Uneven lighting mostly
 * changes lightness and chroma (how vivid a colour looks), while the hue of a
 * sticker stays put — and hue is exactly what separates red from orange — so
 * hue differences count most.
 */
function dist(p: Lab, q: Lab): number {
  const dL = p[0] - q[0];
  const da = p[1] - q[1];
  const db = p[2] - q[2];
  const dC = Math.hypot(p[1], p[2]) - Math.hypot(q[1], q[2]);
  const dH2 = Math.max(0, da * da + db * db - dC * dC);
  return Math.sqrt(0.09 * dL * dL + 0.25 * dC * dC + 2.6 * dH2);
}

/** Minimum-cost perfect matching on a square matrix (Hungarian algorithm, O(n³)). */
export function hungarian(cost: number[][]): number[] {
  const n = cost.length;
  const INF = Number.POSITIVE_INFINITY;
  const u = new Array(n + 1).fill(0);
  const v = new Array(n + 1).fill(0);
  const p = new Array(n + 1).fill(0);
  const way = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(n + 1).fill(INF);
    const used = new Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = INF;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const rowToCol = new Array(n).fill(-1);
  for (let j = 1; j <= n; j++) if (p[j]) rowToCol[p[j] - 1] = j - 1;
  return rowToCol;
}

/**
 * Turn 54 raw camera samples (in slot order) into a cube state.
 *
 * Every colour must appear exactly 9 times, so instead of judging stickers one
 * by one we solve a balanced assignment against the six centres, refine the
 * reference colours from the result, and repeat. If the cube still comes out
 * impossible, we try swapping the least certain stickers until it's valid.
 */
export function classifyCube(samples: RGB[], mirroredHint = false): ScanResult {
  const labs = samples.map(rgbToLab);

  // Red vs orange on the side centres tells us the colour scheme.
  let mirrored = mirroredHint;
  const hR = labHue(labs[centerSlot("R")]);
  const hL = labHue(labs[centerSlot("L")]);
  if (Math.abs(hR - hL) > 6 && hR < 120 && hL < 120) mirrored = hR < hL;
  const scheme = mirrored ? MIRRORED_SCHEME : DEFAULT_SCHEME;

  const centerSlots = FACES.map(centerSlot);
  const others = Array.from({ length: 54 }, (_, i) => i).filter((i) => !centerSlots.includes(i));
  const protos: Lab[] = [];
  for (const f of FACES) protos[scheme[f]] = labs[centerSlot(f)];

  const state = new Uint8Array(54);
  for (const f of FACES) state[centerSlot(f)] = scheme[f];

  for (let iter = 0; iter < 4; iter++) {
    // columns: 8 copies of each colour
    const cost = others.map((i) => Array.from({ length: 48 }, (_, col) => dist(labs[i], protos[(col / 8) | 0])));
    const assign = hungarian(cost);
    others.forEach((slot, k) => (state[slot] = (assign[k] / 8) | 0));
    // refine each reference colour as the mean of its stickers (centre weighted double)
    for (let c = 0; c < 6; c++) {
      const members = others.filter((i) => state[i] === c);
      const center = centerSlots.find((s) => scheme[FACES[centerSlots.indexOf(s)]] === c)!;
      const acc: Lab = [labs[center][0] * 2, labs[center][1] * 2, labs[center][2] * 2];
      for (const m of members) for (let k = 0; k < 3; k++) acc[k] += labs[m][k];
      protos[c] = acc.map((x) => x / (members.length + 2)) as Lab;
    }
  }

  const margin = (slot: number, color: number) => {
    const d1 = dist(labs[slot], protos[color]);
    let d2 = Infinity;
    for (let c = 0; c < 6; c++) if (c !== color) d2 = Math.min(d2, dist(labs[slot], protos[c]));
    return (d2 - d1) / (d2 + d1 + 1e-6);
  };

  let valid = validateCube(state).ok;
  const repaired: number[] = [];
  if (!valid) {
    // Try swapping the colours of two (or two pairs of) uncertain stickers.
    const suspects = others
      .map((s) => ({ s, m: margin(s, state[s]) }))
      .sort((a, b) => a.m - b.m)
      .slice(0, 14)
      .map((x) => x.s);
    const swapCost = (a: number, b: number) =>
      dist(labs[a], protos[state[b]]) + dist(labs[b], protos[state[a]]) - dist(labs[a], protos[state[a]]) - dist(labs[b], protos[state[b]]);
    const pairs: { a: number; b: number; cost: number }[] = [];
    for (let i = 0; i < suspects.length; i++)
      for (let j = i + 1; j < suspects.length; j++) {
        const a = suspects[i];
        const b = suspects[j];
        if (state[a] !== state[b]) pairs.push({ a, b, cost: swapCost(a, b) });
      }
    pairs.sort((x, y) => x.cost - y.cost);
    const trySwaps = (sw: { a: number; b: number }[]) => {
      const t = state.slice();
      for (const { a, b } of sw) [t[a], t[b]] = [t[b], t[a]];
      return validateCube(t).ok ? t : null;
    };
    let best: { t: CubeState; cost: number; slots: number[] } | null = null;
    for (const p of pairs) {
      const t = trySwaps([p]);
      if (t) {
        best = { t, cost: p.cost, slots: [p.a, p.b] };
        break;
      }
    }
    if (!best) {
      const top = pairs.slice(0, 40);
      for (let i = 0; i < top.length; i++)
        for (let j = i + 1; j < top.length; j++) {
          const p = top[i];
          const q = top[j];
          if (new Set([p.a, p.b, q.a, q.b]).size < 4) continue;
          const c = p.cost + q.cost;
          if (best && c >= best.cost) continue;
          const t = trySwaps([p, q]);
          if (t) best = { t, cost: c, slots: [p.a, p.b, q.a, q.b] };
        }
    }
    if (best) {
      state.set(best.t);
      repaired.push(...best.slots);
      valid = true;
    }
  }

  const confidence = Array.from({ length: 54 }, (_, i) =>
    centerSlots.includes(i) ? 1 : Math.max(0, Math.min(1, margin(i, state[i]) / 0.5)),
  );
  const uncertain = others.filter((i) => repaired.includes(i) || margin(i, state[i]) < UNCERTAIN_BELOW);

  return { state, confidence, uncertain, valid, mirrored, repaired };
}

