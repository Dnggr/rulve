/**
 * Kociemba's two-phase algorithm: finds ~20-move solutions in well under a
 * second. Phase 1 brings the cube into the subgroup <U, D, R2, L2, F2, B2>
 * (all pieces oriented, middle-layer edges in the middle layer); phase 2
 * solves it using only those moves.
 *
 * The cubie model is derived from the sticker model in ../cube/model, so both
 * always agree (checked in twophase.test.ts).
 */
import { CORNERS, EDGES, SLOTS, applyMove, centerColor, solvedState, type CubeState } from "../cube/model";
import { CORNER_CW, EDGE_ORDERED } from "../cube/validate";

/* ------------------------------------------------------------------------ */
/* Cubie model                                                              */
/* ------------------------------------------------------------------------ */

export interface Cubie {
  cp: number[]; // which corner piece sits at each corner position
  co: number[]; // its twist (0..2)
  ep: number[];
  eo: number[];
}

// Positions ordered so the U layer comes first, then D, and (for edges) the
// middle-layer edges last: indices 8..11 are the "slice" edges.
const cornerOrder = CORNERS.map((c, i) => ({ y: c.pos[1], i }))
  .sort((a, b) => b.y - a.y || a.i - b.i)
  .map((x) => x.i);
const edgeRank = (y: number) => (y === 1 ? 0 : y === -1 ? 1 : 2);
const edgeOrder = EDGES.map((e, i) => ({ r: edgeRank(e.pos[1]), i }))
  .sort((a, b) => a.r - b.r || a.i - b.i)
  .map((x) => x.i);

/** sticker slots of each position, clockwise from the U/D sticker */
const C_STICKERS = cornerOrder.map((i) => CORNER_CW[i]);
/** sticker slots of each edge position, primary (U/D, else F/B) sticker first */
const E_STICKERS = edgeOrder.map((i) => EDGE_ORDERED[i]);

export function toCubie(state: CubeState): Cubie {
  const home = (slots: number[]) => slots.map((i) => centerColor(state, SLOTS[i].face));
  const cHome = C_STICKERS.map(home);
  const eHome = E_STICKERS.map(home);
  const cp: number[] = [];
  const co: number[] = [];
  const ep: number[] = [];
  const eo: number[] = [];
  C_STICKERS.forEach((slots, i) => {
    const seq = slots.map((s) => state[s]);
    const j = cHome.findIndex((h) => h.every((c) => seq.includes(c)));
    cp[i] = j;
    co[i] = seq.indexOf(cHome[j][0]);
  });
  E_STICKERS.forEach((slots, i) => {
    const seq = slots.map((s) => state[s]);
    const j = eHome.findIndex((h) => h.every((c) => seq.includes(c)));
    ep[i] = j;
    eo[i] = seq[0] === eHome[j][0] ? 0 : 1;
  });
  return { cp, co, ep, eo };
}

/** Sticker state for a cubie cube, coloured like `reference`'s centres. */
export function toFacelets(c: Cubie, reference: CubeState = solvedState()): CubeState {
  const s = new Uint8Array(reference);
  const home = (slots: number[]) => slots.map((i) => centerColor(reference, SLOTS[i].face));
  C_STICKERS.forEach((slots, i) => {
    const h = home(C_STICKERS[c.cp[i]]);
    for (let k = 0; k < 3; k++) s[slots[(k + c.co[i]) % 3]] = h[k];
  });
  E_STICKERS.forEach((slots, i) => {
    const h = home(E_STICKERS[c.ep[i]]);
    for (let k = 0; k < 2; k++) s[slots[(k + c.eo[i]) % 2]] = h[k];
  });
  return s;
}

export function multiply(a: Cubie, b: Cubie): Cubie {
  return {
    cp: b.cp.map((p) => a.cp[p]),
    co: b.cp.map((p, i) => (a.co[p] + b.co[i]) % 3),
    ep: b.ep.map((p) => a.ep[p]),
    eo: b.ep.map((p, i) => (a.eo[p] + b.eo[i]) % 2),
  };
}

const FACE_NAMES = ["U", "R", "F", "D", "L", "B"];
export const MOVE_NAMES = FACE_NAMES.flatMap((f) => [f, f + "2", f + "'"]);
const SOLVED_CUBIE: Cubie = { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: Array(8).fill(0), ep: [...Array(12).keys()], eo: Array(12).fill(0) };
/** cubie effect of each of the 18 face turns */
export const MOVE_CUBES: Cubie[] = MOVE_NAMES.map((m) => toCubie(applyMove(solvedState(), m)));

/* ------------------------------------------------------------------------ */
/* Coordinates                                                              */
/* ------------------------------------------------------------------------ */

const binom = (n: number, k: number): number => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return Math.round(r);
};

const twistOf = (co: number[]) => co.slice(0, 7).reduce((a, x) => a * 3 + x, 0);
const flipOf = (eo: number[]) => eo.slice(0, 11).reduce((a, x) => a * 2 + x, 0);
function sliceOf(ep: number[]): number {
  let idx = 0;
  let k = 0;
  for (let p = 0; p < 12; p++)
    if (ep[p] >= 8) {
      k++;
      idx += binom(p, k);
    }
  return idx;
}
const SLICE_SOLVED = sliceOf(SOLVED_CUBIE.ep);

function permRank(p: number[]): number {
  let r = 0;
  for (let i = 0; i < p.length; i++) {
    let smaller = 0;
    for (let j = i + 1; j < p.length; j++) if (p[j] < p[i]) smaller++;
    r = r * (p.length - i) + smaller;
  }
  return r;
}
function permUnrank(r: number, n: number): number[] {
  const digits: number[] = [];
  for (let i = n - 1; i >= 0; i--) {
    digits[i] = r % (n - i);
    r = Math.floor(r / (n - i));
  }
  const pool = [...Array(n).keys()];
  return digits.map((d) => pool.splice(d, 1)[0]);
}

/* ------------------------------------------------------------------------ */
/* Tables (built once, ~1 s)                                                */
/* ------------------------------------------------------------------------ */

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 495;
const N_PERM8 = 40320;
const N_PERM4 = 24;
/** phase-2 moves: U, U2, U', D, D2, D', R2, F2, L2, B2 (indices into MOVE_NAMES) */
const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];

interface Tables {
  twist: Uint16Array;
  flip: Uint16Array;
  slice: Uint16Array;
  cp: Uint16Array;
  ud: Uint16Array;
  sp: Uint16Array;
  pTwistSlice: Int8Array;
  pFlipSlice: Int8Array;
  pCpSp: Int8Array;
  pUdSp: Int8Array;
}
let tables: Tables | null = null;

function moveTable(n: number, moves: number[], fn: (i: number, m: Cubie) => number): Uint16Array {
  const t = new Uint16Array(n * moves.length);
  for (let i = 0; i < n; i++) moves.forEach((m, k) => (t[i * moves.length + k] = fn(i, MOVE_CUBES[m])));
  return t;
}

function pruning(n1: number, n2: number, m1: Uint16Array, m2: Uint16Array, nMoves: number, start: number): Int8Array {
  const t = new Int8Array(n1 * n2).fill(-1);
  t[start] = 0;
  let frontier = new Int32Array([start]);
  for (let d = 0; frontier.length; d++) {
    const next: number[] = [];
    for (const idx of frontier) {
      const a = (idx / n2) | 0;
      const b = idx % n2;
      for (let k = 0; k < nMoves; k++) {
        const j = m1[a * nMoves + k] * n2 + m2[b * nMoves + k];
        if (t[j] < 0) {
          t[j] = d + 1;
          next.push(j);
        }
      }
    }
    frontier = Int32Array.from(next);
  }
  return t;
}

export function buildTables(): Tables {
  if (tables) return tables;
  const all = [...Array(18).keys()];

  const twist = moveTable(N_TWIST, all, (i, m) => {
    const co: number[] = [];
    let x = i;
    for (let k = 6; k >= 0; k--) {
      co[k] = x % 3;
      x = (x / 3) | 0;
    }
    co[7] = (3 - (co.reduce((a, b) => a + b, 0) % 3)) % 3;
    return twistOf(m.cp.map((p, j) => (co[p] + m.co[j]) % 3));
  });
  const flip = moveTable(N_FLIP, all, (i, m) => {
    const eo: number[] = [];
    let x = i;
    for (let k = 10; k >= 0; k--) {
      eo[k] = x % 2;
      x = x >> 1;
    }
    eo[11] = eo.reduce((a, b) => a + b, 0) % 2;
    return flipOf(m.ep.map((p, j) => (eo[p] + m.eo[j]) % 2));
  });
  const slice = moveTable(N_SLICE, all, (i, m) => {
    // decode the combination into "is a slice edge here" flags
    const ep = Array(12).fill(0);
    let idx = i;
    for (let k = 4; k >= 1; k--) {
      let c = k - 1;
      while (binom(c + 1, k) <= idx) c++;
      idx -= binom(c, k);
      ep[c] = 8;
    }
    return sliceOf(m.ep.map((p) => ep[p]));
  });
  const cp = moveTable(N_PERM8, P2_MOVES, (i, m) => {
    const c = permUnrank(i, 8);
    return permRank(m.cp.map((p) => c[p]));
  });
  const ud = moveTable(N_PERM8, P2_MOVES, (i, m) => {
    const ep = permUnrank(i, 8);
    return permRank(m.ep.slice(0, 8).map((p) => ep[p]));
  });
  const sp = moveTable(N_PERM4, P2_MOVES, (i, m) => {
    const ep = permUnrank(i, 4);
    return permRank(m.ep.slice(8).map((p) => ep[p - 8]));
  });

  tables = {
    twist,
    flip,
    slice,
    cp,
    ud,
    sp,
    pTwistSlice: pruning(N_TWIST, N_SLICE, twist, slice, 18, SLICE_SOLVED),
    pFlipSlice: pruning(N_FLIP, N_SLICE, flip, slice, 18, SLICE_SOLVED),
    pCpSp: pruning(N_PERM8, N_PERM4, cp, sp, 10, 0),
    pUdSp: pruning(N_PERM8, N_PERM4, ud, sp, 10, 0),
  };
  return tables;
}

/* ------------------------------------------------------------------------ */
/* Search                                                                   */
/* ------------------------------------------------------------------------ */

const faceOf = (m: number) => (m / 3) | 0;
/** skip a turn of the same face, and fix the order of opposite faces */
const redundant = (m: number, last: number) => {
  if (last < 0) return false;
  const f = faceOf(m);
  const l = faceOf(last);
  return f === l || (f % 3 === l % 3 && f < l);
};
const P2_SET = new Set(P2_MOVES);

export interface SolveOptions {
  /** stop as soon as a solution this short is found */
  target?: number;
  /** give up improving after this long (ms) and return the best so far */
  timeLimit?: number;
}

/** A short solution (face turns) for a valid cube. */
export function solveTwoPhase(state: CubeState, { target = 20, timeLimit = 1500 }: SolveOptions = {}): string[] {
  const T = buildTables();
  const start = toCubie(state);
  const t0 = Date.now();
  let best: number[] | null = null;

  const p1: number[] = [];
  const p2: number[] = [];

  const phase2 = (cpi: number, udi: number, spi: number, togo: number, last: number): boolean => {
    if (togo === 0) return cpi === 0 && udi === 0 && spi === 0;
    if (Math.max(T.pCpSp[cpi * 24 + spi], T.pUdSp[udi * 24 + spi]) > togo) return false;
    for (let k = 0; k < 10; k++) {
      const m = P2_MOVES[k];
      if (redundant(m, last)) continue;
      p2.push(m);
      if (phase2(T.cp[cpi * 10 + k], T.ud[udi * 10 + k], T.sp[spi * 10 + k], togo - 1, m)) return true;
      p2.pop();
    }
    return false;
  };

  let done = false;
  const phase1 = (tw: number, fl: number, sl: number, togo: number, last: number) => {
    if (done) return;
    if (togo === 0) {
      if (tw !== 0 || fl !== 0 || sl !== SLICE_SOLVED) return;
      // a phase-1 ending in a phase-2 move could have stopped one move earlier
      if (last >= 0 && P2_SET.has(last)) return;
      let c = start;
      for (const m of p1) c = multiply(c, MOVE_CUBES[m]);
      const cpi = permRank(c.cp);
      const udi = permRank(c.ep.slice(0, 8));
      const spi = permRank(c.ep.slice(8).map((x) => x - 8));
      const limit = (best ? best.length - 1 : 30) - p1.length;
      for (let d2 = 0; d2 <= limit; d2++) {
        p2.length = 0;
        if (phase2(cpi, udi, spi, d2, last)) {
          best = [...p1, ...p2];
          if (best.length <= target) done = true;
          break;
        }
      }
      if (Date.now() - t0 > timeLimit && best) done = true;
      return;
    }
    if (Math.max(T.pTwistSlice[tw * N_SLICE + sl], T.pFlipSlice[fl * N_SLICE + sl]) > togo) return;
    for (let m = 0; m < 18; m++) {
      if (redundant(m, last)) continue;
      p1.push(m);
      phase1(T.twist[tw * 18 + m], T.flip[fl * 18 + m], T.slice[sl * 18 + m], togo - 1, m);
      p1.pop();
      if (done) return;
    }
  };

  const tw = twistOf(start.co);
  const fl = flipOf(start.eo);
  const sl = sliceOf(start.ep);
  for (let d1 = 0; d1 <= 12 && !done; d1++) {
    if (best && d1 >= (best as number[]).length) break;
    phase1(tw, fl, sl, d1, -1);
  }
  if (!best) throw new Error("No solution found");
  return (best as number[]).map((m) => MOVE_NAMES[m]);
}

/* ------------------------------------------------------------------------ */
/* Random-state scrambles (how official competition scrambles are made)     */
/* ------------------------------------------------------------------------ */

function shuffle(n: number, rand: () => number): number[] {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const parity = (p: number[]) => {
  let s = 0;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[j] < p[i]) s ^= 1;
  return s;
};

/** A uniformly random solvable cube. */
export function randomCubie(rand: () => number = Math.random): Cubie {
  const cp = shuffle(8, rand);
  const ep = shuffle(12, rand);
  if (parity(cp) !== parity(ep)) [ep[0], ep[1]] = [ep[1], ep[0]];
  const co = Array.from({ length: 8 }, () => Math.floor(rand() * 3));
  co[7] = (3 - (co.slice(0, 7).reduce((a, b) => a + b, 0) % 3)) % 3;
  const eo = Array.from({ length: 12 }, () => Math.floor(rand() * 2));
  eo[11] = eo.slice(0, 11).reduce((a, b) => a + b, 0) % 2;
  return { cp, co, ep, eo };
}

const invert = (m: string) => (m.endsWith("2") ? m : m.endsWith("'") ? m[0] : m + "'");

/** Scramble that turns a solved cube into `state`. */
export function scrambleTo(state: CubeState, opts?: SolveOptions): string[] {
  return solveTwoPhase(state, opts).reverse().map(invert);
}

/**
 * How many moves of a two-phase solution belong to phase 1: after them every
 * piece is oriented, the middle edges are in the middle layer, and the rest
 * uses only U, D and half turns.
 */
export function phase1Length(state: CubeState, moves: string[]): number {
  const p2 = new Set(P2_MOVES.map((m) => MOVE_NAMES[m]));
  let c = toCubie(state);
  const inG1 = (x: Cubie) => x.co.every((o) => o === 0) && x.eo.every((o) => o === 0) && x.ep.slice(8).every((p) => p >= 8);
  for (let k = 0; k <= moves.length; k++) {
    if (inG1(c) && moves.slice(k).every((m) => p2.has(m))) return k;
    if (k < moves.length) c = multiply(c, MOVE_CUBES[MOVE_NAMES.indexOf(moves[k])]);
  }
  return moves.length;
}
