/**
 * Sticker-based Rubik's cube model.
 *
 * The cube lives in a right-handed frame: +x = Right, +y = Up, +z = Front
 * (the front face looks at the viewer). Every one of the 54 stickers sits in a
 * fixed "slot" described by the cubie position (each coordinate in -1..1) and
 * the outward normal of the sticker. A cube state is just the colour found in
 * each slot, so every move (face turn, slice, wide turn or whole-cube rotation)
 * is a permutation of slots.
 *
 * Slot order follows the common URFDLB facelet convention: 9 stickers per face,
 * row-major as seen when looking straight at that face (U is seen with F at the
 * bottom, D with F at the top, the side faces with U at the top).
 */

export type Vec3 = [number, number, number];

export const FACES = ["U", "R", "F", "D", "L", "B"] as const;
export type Face = (typeof FACES)[number];

/** Colour ids. Stored as small ints so states fit in a Uint8Array. */
export const WHITE = 0;
export const YELLOW = 1;
export const GREEN = 2;
export const BLUE = 3;
export const RED = 4;
export const ORANGE = 5;
export type ColorId = 0 | 1 | 2 | 3 | 4 | 5;
export const COLOR_IDS: ColorId[] = [0, 1, 2, 3, 4, 5];

export const COLOR_NAMES: Record<ColorId, string> = {
  0: "white",
  1: "yellow",
  2: "green",
  3: "blue",
  4: "red",
  5: "orange",
};

export const COLOR_HEX: Record<ColorId, string> = {
  0: "#f4f6fb",
  1: "#ffd60a",
  2: "#00a651",
  3: "#1d5fd1",
  4: "#d6213b",
  5: "#ff7a1a",
};

export type CubeState = Uint8Array; // length 54, values are ColorId

export const FACE_NORMAL: Record<Face, Vec3> = {
  U: [0, 1, 0],
  R: [1, 0, 0],
  F: [0, 0, 1],
  D: [0, -1, 0],
  L: [-1, 0, 0],
  B: [0, 0, -1],
};

function facePos(face: Face, r: number, c: number): Vec3 {
  switch (face) {
    case "U":
      return [c - 1, 1, r - 1];
    case "D":
      return [c - 1, -1, 1 - r];
    case "F":
      return [c - 1, 1 - r, 1];
    case "B":
      return [1 - c, 1 - r, -1];
    case "R":
      return [1, 1 - r, 1 - c];
    case "L":
      return [-1, 1 - r, c - 1];
  }
}

export interface Slot {
  index: number;
  face: Face;
  /** 0..8 within the face, row-major as seen from outside */
  cell: number;
  pos: Vec3;
  normal: Vec3;
}

const key = (pos: Vec3, normal: Vec3) => `${pos.join(",")}|${normal.join(",")}`;

export const SLOTS: Slot[] = [];
const SLOT_BY_KEY = new Map<string, number>();
FACES.forEach((face, f) => {
  for (let cell = 0; cell < 9; cell++) {
    const pos = facePos(face, Math.floor(cell / 3), cell % 3);
    const slot: Slot = { index: f * 9 + cell, face, cell, pos, normal: FACE_NORMAL[face] };
    SLOTS.push(slot);
    SLOT_BY_KEY.set(key(pos, slot.normal), slot.index);
  }
});

export function slotAt(pos: Vec3, normal: Vec3): number {
  const i = SLOT_BY_KEY.get(key(pos, normal));
  if (i === undefined) throw new Error(`No slot at ${key(pos, normal)}`);
  return i;
}

export const faceIndex = (face: Face) => FACES.indexOf(face);
export const centerSlot = (face: Face) => faceIndex(face) * 9 + 4;

/* ------------------------------------------------------------------------ */
/* Colour schemes and solved states                                         */
/* ------------------------------------------------------------------------ */

export type Scheme = Record<Face, ColorId>;

/**
 * Western (BOY) scheme held the way the solver teaches: yellow on top,
 * white on the bottom, green facing you. Orange ends up on the right.
 */
export const DEFAULT_SCHEME: Scheme = { U: YELLOW, D: WHITE, F: GREEN, B: BLUE, R: ORANGE, L: RED };
/** Same scheme with red/orange swapped, for the (rarer) mirrored cubes. */
export const MIRRORED_SCHEME: Scheme = { ...DEFAULT_SCHEME, R: RED, L: ORANGE };

export function solvedState(scheme: Scheme = DEFAULT_SCHEME): CubeState {
  const s = new Uint8Array(54);
  FACES.forEach((face, f) => s.fill(scheme[face], f * 9, f * 9 + 9));
  return s;
}

export function isSolved(state: CubeState): boolean {
  for (let f = 0; f < 6; f++) {
    const c = state[f * 9 + 4];
    for (let i = 0; i < 9; i++) if (state[f * 9 + i] !== c) return false;
  }
  return true;
}

export function statesEqual(a: CubeState, b: CubeState): boolean {
  for (let i = 0; i < 54; i++) if (a[i] !== b[i]) return false;
  return true;
}

export const stateToString = (s: CubeState) => Array.from(s).join("");
export function stateFromString(str: string): CubeState | null {
  if (!/^[0-5]{54}$/.test(str)) return null;
  return Uint8Array.from(str, (ch) => Number(ch));
}

/* ------------------------------------------------------------------------ */
/* Moves                                                                    */
/* ------------------------------------------------------------------------ */

export type Axis = 0 | 1 | 2;

export interface MoveSpec {
  axis: Axis;
  /** which layers (coordinate along axis) turn */
  layers: number[];
  /** quarter-turn sign of the base (un-primed) move about the +axis */
  sign: 1 | -1;
}

/** Base moves. A clockwise face turn (seen from that face) is -90° about its outward normal. */
export const BASE_MOVES: Record<string, MoveSpec> = {
  R: { axis: 0, layers: [1], sign: -1 },
  L: { axis: 0, layers: [-1], sign: 1 },
  U: { axis: 1, layers: [1], sign: -1 },
  D: { axis: 1, layers: [-1], sign: 1 },
  F: { axis: 2, layers: [1], sign: -1 },
  B: { axis: 2, layers: [-1], sign: 1 },
  M: { axis: 0, layers: [0], sign: 1 },
  E: { axis: 1, layers: [0], sign: 1 },
  S: { axis: 2, layers: [0], sign: -1 },
  r: { axis: 0, layers: [0, 1], sign: -1 },
  l: { axis: 0, layers: [-1, 0], sign: 1 },
  u: { axis: 1, layers: [0, 1], sign: -1 },
  d: { axis: 1, layers: [-1, 0], sign: 1 },
  f: { axis: 2, layers: [0, 1], sign: -1 },
  b: { axis: 2, layers: [-1, 0], sign: 1 },
  x: { axis: 0, layers: [-1, 0, 1], sign: -1 },
  y: { axis: 1, layers: [-1, 0, 1], sign: -1 },
  z: { axis: 2, layers: [-1, 0, 1], sign: -1 },
};

export interface ParsedMove {
  token: string; // normalised, e.g. "R'", "U2", "y"
  base: string;
  /** signed quarter turns about +axis: -2..2 (never 0) */
  quarters: number;
  spec: MoveSpec;
}

const MOVE_RE = /^([RLUDFBMESrludfbxyz])(w?)(2|'|2'|’|3)?$/;

export function parseMove(raw: string): ParsedMove {
  const m = MOVE_RE.exec(raw.trim());
  if (!m) throw new Error(`Unknown move "${raw}"`);
  let base = m[1];
  if (m[2]) {
    // Rw -> r
    if (!"RLUDFB".includes(base)) throw new Error(`Unknown move "${raw}"`);
    base = base.toLowerCase();
  }
  const spec = BASE_MOVES[base];
  const suf = m[3] ?? "";
  let turns = 1;
  if (suf === "2" || suf === "2'") turns = 2;
  else if (suf === "'" || suf === "’" || suf === "3") turns = -1;
  const token = base + (turns === 2 ? "2" : turns === -1 ? "'" : "");
  return { token, base, quarters: turns * spec.sign, spec };
}

export function parseAlg(alg: string): string[] {
  return alg
    .replace(/[()]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => parseMove(t).token);
}

export function invertMove(token: string): string {
  const p = parseMove(token);
  if (p.token.endsWith("2")) return p.token;
  return p.token.endsWith("'") ? p.base : p.base + "'";
}

export function invertAlg(tokens: string[]): string[] {
  return tokens.slice().reverse().map(invertMove);
}

/** Rotate an integer vector by q quarter turns (+90° each, right-handed) about an axis. */
export function rotateVec(v: Vec3, axis: Axis, q: number): Vec3 {
  q = ((q % 4) + 4) % 4;
  let [x, y, z] = v;
  for (let i = 0; i < q; i++) {
    if (axis === 0) [y, z] = [-z, y];
    else if (axis === 1) [x, z] = [z, -x];
    else [x, y] = [-y, x];
  }
  return [x, y, z];
}

const PERM_CACHE = new Map<string, Uint8Array>();

/** perm[i] = slot that the sticker in slot i moves to. */
export function movePerm(token: string): Uint8Array {
  let perm = PERM_CACHE.get(token);
  if (perm) return perm;
  const { spec, quarters } = parseMove(token);
  perm = new Uint8Array(54);
  for (const s of SLOTS) {
    if (spec.layers.includes(s.pos[spec.axis])) {
      perm[s.index] = slotAt(rotateVec(s.pos, spec.axis, quarters), rotateVec(s.normal, spec.axis, quarters));
    } else perm[s.index] = s.index;
  }
  PERM_CACHE.set(token, perm);
  return perm;
}

export function applyMove(state: CubeState, token: string): CubeState {
  const perm = movePerm(token);
  const out = new Uint8Array(54);
  for (let i = 0; i < 54; i++) out[perm[i]] = state[i];
  return out;
}

export function applyMoves(state: CubeState, tokens: string[] | string): CubeState {
  const list = typeof tokens === "string" ? parseAlg(tokens) : tokens;
  let s = state;
  for (const t of list) s = applyMove(s, t);
  return s;
}

/** Collapse consecutive turns of the same layer(s) ("U U" -> "U2", "R R'" -> nothing). */
export function simplifyMoves(tokens: string[]): string[] {
  const out: string[] = [];
  for (const t of tokens) {
    const p = parseMove(t);
    const last = out.length ? parseMove(out[out.length - 1]) : null;
    if (last && last.base === p.base) {
      out.pop();
      const q = (((last.quarters + p.quarters) * p.spec.sign) % 4 + 4) % 4; // in "base" units
      if (q === 1) out.push(p.base);
      else if (q === 2) out.push(p.base + "2");
      else if (q === 3) out.push(p.base + "'");
    } else out.push(t);
  }
  return out;
}

const FACE_MOVES = ["U", "D", "R", "L", "F", "B"];
export function randomScramble(length = 22, rand: () => number = Math.random): string[] {
  const out: string[] = [];
  const axisOf = (f: string) => "UDRLFB".indexOf(f) >> 1;
  while (out.length < length) {
    const face = FACE_MOVES[Math.floor(rand() * 6)];
    const prev = out[out.length - 1]?.[0];
    const prev2 = out[out.length - 2]?.[0];
    if (prev === face) continue;
    // avoid "R L R" style redundancy
    if (prev && prev2 === face && axisOf(prev) === axisOf(face)) continue;
    const suf = ["", "'", "2"][Math.floor(rand() * 3)];
    out.push(face + suf);
  }
  return out;
}

/* ------------------------------------------------------------------------ */
/* Pieces                                                                   */
/* ------------------------------------------------------------------------ */

export interface PiecePosition {
  pos: Vec3;
  /** slot indices of the stickers of this piece */
  slots: number[];
}

const allPositions: Vec3[] = [];
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) allPositions.push([x, y, z]);

function slotsOfPos(pos: Vec3): number[] {
  return SLOTS.filter((s) => s.pos[0] === pos[0] && s.pos[1] === pos[1] && s.pos[2] === pos[2]).map((s) => s.index);
}

const nonZero = (p: Vec3) => p.filter((c) => c !== 0).length;
export const CORNERS: PiecePosition[] = allPositions.filter((p) => nonZero(p) === 3).map((pos) => ({ pos, slots: slotsOfPos(pos) }));
export const EDGES: PiecePosition[] = allPositions.filter((p) => nonZero(p) === 2).map((pos) => ({ pos, slots: slotsOfPos(pos) }));
export const CENTERS: PiecePosition[] = allPositions.filter((p) => nonZero(p) === 1).map((pos) => ({ pos, slots: slotsOfPos(pos) }));

/** For every slot, the other slots on the same cubie. */
export const SIBLINGS: number[][] = SLOTS.map((s) => slotsOfPos(s.pos).filter((i) => i !== s.index));

/** The face whose center currently has colour c (centres move with x/y/z rotations). */
export function faceOfColor(state: CubeState, c: number): Face {
  for (const f of FACES) if (state[centerSlot(f)] === c) return f;
  throw new Error(`No centre with colour ${c}`);
}

export const centerColor = (state: CubeState, face: Face) => state[centerSlot(face)];

/**
 * Find the slot holding sticker `color` on the piece made of exactly `colors`.
 * Returns -1 when no such piece exists.
 */
export function locateSticker(state: CubeState, color: number, colors: number[]): number {
  for (let i = 0; i < 54; i++) {
    if (state[i] !== color) continue;
    const sib = SIBLINGS[i];
    if (sib.length !== colors.length - 1) continue;
    const have = sib.map((j) => state[j]);
    if (colors.every((c) => c === color || have.includes(c)) && have.every((c) => colors.includes(c))) return i;
  }
  return -1;
}

/** The slot where the given sticker belongs when the cube is solved (relative to current centres). */
export function homeSlot(state: CubeState, color: number, colors: number[]): number {
  const normalOf = (c: number) => FACE_NORMAL[faceOfColor(state, c)];
  const pos: Vec3 = [0, 0, 0];
  for (const c of colors) {
    const n = normalOf(c);
    pos[0] += n[0];
    pos[1] += n[1];
    pos[2] += n[2];
  }
  return slotAt(pos, normalOf(color));
}

export const posEq = (a: Vec3, b: Vec3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
