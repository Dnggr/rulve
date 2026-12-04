import {
  CORNERS,
  COLOR_IDS,
  COLOR_NAMES,
  CubeState,
  EDGES,
  FACES,
  Face,
  SLOTS,
  Vec3,
  centerSlot,
} from "./model";

export interface ValidationIssue {
  message: string;
  /** stickers to highlight in the editor */
  slots: number[];
}

export type ValidationResult = { ok: true } | { ok: false; issues: ValidationIssue[] };

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Corner slots ordered clockwise (seen from outside), starting at the U/D sticker. */
export const CORNER_CW: number[][] = CORNERS.map(({ pos, slots }) => {
  const first = slots.find((i) => SLOTS[i].normal[1] !== 0)!;
  const order = [first];
  while (order.length < 3) {
    const a = SLOTS[order[order.length - 1]].normal;
    const next = slots.find((i) => !order.includes(i) && dot(cross(a, SLOTS[i].normal), pos) < 0)!;
    order.push(next);
  }
  return order;
});

/** Edge slots ordered with the "primary" sticker (U/D, else F/B) first. */
export const EDGE_ORDERED: number[][] = EDGES.map(({ slots }) => {
  const rank = (i: number) => (SLOTS[i].normal[1] !== 0 ? 0 : SLOTS[i].normal[2] !== 0 ? 1 : 2);
  return slots.slice().sort((a, b) => rank(a) - rank(b));
});

const name = (c: number) => COLOR_NAMES[c as 0];
const listColors = (cs: number[]) => cs.map(name).join("-");

function parity(perm: number[]): number {
  const seen = new Array(perm.length).fill(false);
  let p = 0;
  for (let i = 0; i < perm.length; i++) {
    if (seen[i]) continue;
    let len = 0;
    for (let j = i; !seen[j]; j = perm[j]) {
      seen[j] = true;
      len++;
    }
    p += len - 1;
  }
  return p % 2;
}

/**
 * Check that a coloured cube is physically possible: right sticker counts, real
 * pieces, every piece exactly once, and the twist / flip / swap invariants.
 */
export function validateCube(state: CubeState): ValidationResult {
  const issues: ValidationIssue[] = [];

  // centres
  const centers = FACES.map((f) => state[centerSlot(f)]);
  if (new Set(centers).size !== 6) {
    return { ok: false, issues: [{ message: "Each centre must be a different colour.", slots: FACES.map(centerSlot) }] };
  }
  const faceOf = new Map<number, Face>();
  FACES.forEach((f) => faceOf.set(state[centerSlot(f)], f));

  // counts
  for (const c of COLOR_IDS) {
    const slots = SLOTS.filter((s) => state[s.index] === c).map((s) => s.index);
    if (slots.length !== 9) {
      issues.push({
        message: `There are ${slots.length} ${name(c)} stickers, but a cube has exactly 9.`,
        slots: slots.length > 9 ? slots.filter((i) => i % 9 !== 4) : [],
      });
    }
  }
  if (issues.length) return { ok: false, issues };

  // corners
  const homeCornerSeq = CORNER_CW.map((slots) => slots.map((i) => state[centerSlot(SLOTS[i].face)]));
  const cornerPerm: number[] = [];
  let twist = 0;
  const usedCorner = new Map<number, number>();
  CORNER_CW.forEach((slots, posIdx) => {
    const seq = slots.map((i) => state[i]);
    const home = homeCornerSeq.findIndex((h) => h.every((c) => seq.includes(c)));
    if (home < 0) {
      issues.push({ message: `The ${listColors(seq)} corner can't exist on a real cube.`, slots });
      return;
    }
    const h = homeCornerSeq[home];
    const t = seq.indexOf(h[0]);
    if (seq[(t + 1) % 3] !== h[1]) {
      issues.push({ message: `The ${listColors(seq)} corner has its colours in an impossible order.`, slots });
      return;
    }
    if (usedCorner.has(home)) {
      issues.push({
        message: `The ${listColors(seq)} corner appears twice.`,
        slots: [...slots, ...CORNER_CW[usedCorner.get(home)!]],
      });
      return;
    }
    usedCorner.set(home, posIdx);
    cornerPerm[posIdx] = home;
    twist += t;
  });

  // edges
  const homeEdgeSeq = EDGE_ORDERED.map((slots) => slots.map((i) => state[centerSlot(SLOTS[i].face)]));
  const edgePerm: number[] = [];
  let flip = 0;
  const usedEdge = new Map<number, number>();
  EDGE_ORDERED.forEach((slots, posIdx) => {
    const seq = slots.map((i) => state[i]);
    const home = homeEdgeSeq.findIndex((h) => h.every((c) => seq.includes(c)));
    if (home < 0) {
      issues.push({ message: `The ${listColors(seq)} edge can't exist on a real cube.`, slots });
      return;
    }
    if (usedEdge.has(home)) {
      issues.push({
        message: `The ${listColors(seq)} edge appears twice.`,
        slots: [...slots, ...EDGE_ORDERED[usedEdge.get(home)!]],
      });
      return;
    }
    usedEdge.set(home, posIdx);
    edgePerm[posIdx] = home;
    if (seq[0] !== homeEdgeSeq[home][0]) flip++;
  });

  if (issues.length) return { ok: false, issues };

  if (twist % 3 !== 0)
    issues.push({
      message: "One corner is twisted in place. Re-check the corner stickers (or your cube was reassembled wrong).",
      slots: [],
    });
  if (flip % 2 !== 0)
    issues.push({
      message: "One edge is flipped in place. Re-check the edge stickers (or your cube was reassembled wrong).",
      slots: [],
    });
  if (parity(cornerPerm) !== parity(edgePerm))
    issues.push({
      message: "Two pieces look swapped. Usually two stickers were entered in each other's place — re-check each face.",
      slots: [],
    });

  return issues.length ? { ok: false, issues } : { ok: true };
}

