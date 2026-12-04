/**
 * The algorithm library, grouped by the method level that teaches it.
 * Every last-layer algorithm keeps the first two layers intact (checked in tests).
 */

import { describeF2L, describeOLL, describePLLEffect, describePLLSignals, F2L_FAMILIES } from "./cases";
import { F2L_TABLE } from "./f2l-table";
import { applyMoves, invertAlg, movePerm, parseAlg, solvedState } from "./model";

export type AlgGroup = "beginner" | "oll-edges" | "oll-corners" | "pll-corners" | "pll-edges" | "f2l" | "oll" | "pll";
export type Level = "Beginner" | "Intermediate" | "Advanced";

export interface Algorithm {
  id: string;
  name: string;
  moves: string;
  group: AlgGroup;
  /** how to spot the case on the top layer */
  recognize: string;
  /** a short memory / finger-trick hint */
  tip?: string;
  /** sub-group inside a big set (OLL shape, F2L family, PLL type) */
  family?: string;
}

export const GROUPS: { id: AlgGroup; title: string; level: Level; about: string }[] = [
  { id: "beginner", title: "Beginner method", level: "Beginner", about: "The seven algorithms of the layer-by-layer method." },
  {
    id: "oll-edges",
    title: "OLL, step 1: yellow cross",
    level: "Intermediate",
    about: "Orient the top edges. A dot is solved by doing both algorithms.",
  },
  {
    id: "oll-corners",
    title: "OLL, step 2: yellow face",
    level: "Intermediate",
    about: "With the cross done, one algorithm makes the whole top yellow.",
  },
  {
    id: "pll-corners",
    title: "PLL, step 1: corners",
    level: "Intermediate",
    about: "Swap corners until every side has matching 'headlights'.",
  },
  {
    id: "pll-edges",
    title: "PLL, step 2: edges",
    level: "Intermediate",
    about: "Cycle or swap the edges to finish the cube.",
  },
  {
    id: "f2l",
    title: "F2L: corner + edge pairs",
    level: "Advanced",
    about:
      "All 41 ways a corner and its edge can sit, each with the shortest fix. Don't learn these like a list: watch how the two pieces meet on top and slide home together. Once you get the idea, you can work them out yourself.",
  },
  {
    id: "oll",
    title: "Full OLL: the whole top yellow in one go",
    level: "Advanced",
    about: "57 cases, sorted by the yellow shape you see on top. Learn one family at a time. Most people start with the cross shapes.",
  },
  {
    id: "pll",
    title: "Full PLL: finish in one go",
    level: "Advanced",
    about: "21 cases. Tell them apart by looking at the sides of the top layer for headlights and bars.",
  },
];

export const ALGORITHMS: Algorithm[] = [
  // Beginner
  { id: "trigger", name: "Right trigger", moves: "R U R' U'", group: "beginner", recognize: "Inserts a bottom corner from the top-front-right spot. Repeat until it's solved.", tip: "Also called the “sexy move” — you'll use it everywhere." },
  { id: "middle-right", name: "Middle edge → right", moves: "U R U' R' U' F' U F", group: "beginner", recognize: "Top edge's front colour matches the front centre, top colour matches the right centre." },
  { id: "middle-left", name: "Middle edge → left", moves: "U' L' U L U F U' F'", group: "beginner", recognize: "Top edge's front colour matches the front centre, top colour matches the left centre." },
  { id: "yellow-cross", name: "Yellow cross", moves: "F R U R' U' F'", group: "beginner", recognize: "Dot, L-shape (held at back-left) or line (held left-to-right) on top." },
  { id: "yellow-edges", name: "Edge swap (Sune + U)", moves: "R U R' U R U2 R' U", group: "beginner", recognize: "Swaps the front and left top edges." },
  { id: "corner-cycle", name: "Corner cycle", moves: "U R U' L' U R' U' L", group: "beginner", recognize: "Cycles three top corners, keeping the front-right one in place." },
  { id: "corner-twist", name: "Corner twist", moves: "R' D' R D", group: "beginner", recognize: "Twists the front-right top corner. Repeat until yellow is on top." },

  // 2-look OLL: edges
  { id: "oll-line", name: "Line", moves: "F R U R' U' F'", group: "oll-edges", recognize: "Two opposite yellow edges on top. Hold the line horizontally (left-to-right).", tip: "The trigger R U R' U' wrapped in F … F'." },
  { id: "oll-l", name: "L-shape", moves: "f R U R' U' f'", group: "oll-edges", recognize: "Two neighbouring yellow edges on top. Hold the L at the back-left.", tip: "Same as Line, but with a wide f (front two layers)." },

  // 2-look OLL: corners (cross already done)
  { id: "sune", name: "Sune", moves: "R U R' U R U2 R'", group: "oll-corners", recognize: "One corner up — hold it at the front-left. The front-right corner shows yellow on its front.", tip: "Right hand only: R U R' U, then R U2 R'." },
  { id: "antisune", name: "Anti-Sune", moves: "R U2 R' U' R U' R'", group: "oll-corners", recognize: "One corner up — hold it at the back-right. The front-left corner shows yellow on its front.", tip: "Sune backwards." },
  { id: "oll-h", name: "H (double headlights)", moves: "F R U R' U' R U R' U' R U R' U' F'", group: "oll-corners", recognize: "No corners up. The yellow side stickers come in pairs: two on the front, two on the back.", tip: "F, three triggers, F'." },
  { id: "oll-pi", name: "Pi", moves: "R U2 R2 U' R2 U' R2 U2 R", group: "oll-corners", recognize: "No corners up. Both left corners show yellow on the left side; the right corners show yellow on the front and back." },
  { id: "oll-u", name: "Headlights (U)", moves: "R2 D R' U2 R D' R' U2 R'", group: "oll-corners", recognize: "Two corners up, both at the back. The front corners show yellow on the front, like headlights facing you.", tip: "Starts with R2 D — the D turn keeps the bottom safe." },
  { id: "oll-t", name: "T (chameleon)", moves: "r U R' U' r' F R F'", group: "oll-corners", recognize: "Two corners up, both on the right. The left corners show yellow on the front and back.", tip: "Wide r trigger, then F R F' (sledge-like)." },
  { id: "oll-l-corners", name: "L (bowtie)", moves: "F' r U R' U' r' F R", group: "oll-corners", recognize: "Two diagonal corners up: back-right and front-left. The others show yellow on the left (back-left corner) and right (front-right corner)." },

  // 2-look PLL: corners
  { id: "t-perm", name: "T-perm", moves: "R U R' U' R' F R2 U' R' U' R U R' F'", group: "pll-corners", recognize: "One side has headlights (two matching corner colours). Put the headlights on the left.", tip: "Swaps the two right corners (and two edges). Very common — worth mastering." },
  { id: "y-perm", name: "Y-perm", moves: "F R U' R' U' R U R' F' R U R' U' R' F R F'", group: "pll-corners", recognize: "No headlights anywhere: two corners need swapping diagonally. Any angle works.", tip: "Two halves: F R U' R' U' R U R' F', then R U R' U' R' F R F'." },

  // 2-look PLL: edges
  { id: "ua-perm", name: "Ua-perm", moves: "R U' R U R U R U' R' U' R2", group: "pll-edges", recognize: "One side fully solved. Put it at the back; the other three edges cycle counter-clockwise (seen from above).", tip: "R U' then R U ×3, then R U' R' U' R2." },
  { id: "ub-perm", name: "Ub-perm", moves: "R2 U R U R' U' R' U' R' U R'", group: "pll-edges", recognize: "One side fully solved. Put it at the back; the other three edges cycle clockwise (seen from above).", tip: "The inverse of Ua." },
  { id: "h-perm", name: "H-perm", moves: "M2 U M2 U2 M2 U M2", group: "pll-edges", recognize: "No side solved; opposite edges swap (each side's edge matches the opposite side).", tip: "M2 = middle slice twice. Just M2 and U turns." },
  { id: "z-perm", name: "Z-perm", moves: "M' U M2 U M2 U M' U2 M2 U'", group: "pll-edges", recognize: "No side solved; edges swap in two neighbouring pairs. Hold it so the swaps are front↔left and back↔right.", tip: "Like H-perm, with M' at the start and middle." },
];

/* ------------------------------------------------------------------------ */
/* Advanced: full OLL, full PLL and the 41 F2L cases                       */
/* ------------------------------------------------------------------------ */

const SOLVED = solvedState();
const caseState = (moves: string) => applyMoves(SOLVED, invertAlg(parseAlg(moves)));

// Standard numbering. Verified in tests: each keeps F2L, and together they
// solve every top pattern with exactly one algorithm.
const OLL_ALGS: string[] = [
  "R U2 R2 F R F' U2 R' F R F'", "F R U R' U' F' f R U R' U' f'", "f R U R' U' f' U' F R U R' U' F'", "f R U R' U' f' U F R U R' U' F'",
  "r' U2 R U R' U r", "r U2 R' U' R U' r'", "r U R' U R U2 r'", "l' U' L U' L' U2 l", "R U R' U' R' F R2 U R' U' F'",
  "R U R' U R' F R F' R U2 R'", "r U R' U R' F R F' R U2 r'", "M' R' U' R U' R' U2 R U' R r'", "F U R U' R2 F' R U R U' R'",
  "R' F R U R' F' R F U' F'", "r' U' r R' U' R U r' U r", "r U r' R U R' U' r U' r'", "R U R' U R' F R F' U2 R' F R F'",
  "r U R' U R U2 r2 U' R U' R' U2 r", "M U R U R' U' M' R' F R F'", "r U R' U' M2 U R U' R' U' M'", "R U2 R' U' R U R' U' R U' R'",
  "R U2 R2 U' R2 U' R2 U2 R", "R2 D' R U2 R' D R U2 R", "r U R' U' r' F R F'", "F' r U R' U' r' F R", "R U2 R' U' R U' R'",
  "R U R' U R U2 R'", "r U R' U' r' R U R U' R'", "R U R' U' R U' R' F' U' F R U R'", "F R' F R2 U' R' U' R U R' F2",
  "R' U' F U R U' R' F' R", "L U F' U' L' U L F L'", "R U R' U' R' F R F'", "R U R2 U' R' F R U R U' F'", "R U2 R2 F R F' R U2 R'",
  "L' U' L U' L' U L U L F' L' F", "F R' F' R U R U' R'", "R U R' U R U' R' U' R' F R F'", "L F' L' U' L U F U' L'",
  "R' F R U R' U' F' U R", "R U R' U R U2 R' F R U R' U' F'", "R' U' R U' R' U2 R F R U R' U' F'", "F' U' L' U L F",
  "F U R U' R' F'", "F R U R' U' F'", "R' U' R' F R F' U R", "R' U' R' F R F' R' F R F' U R", "F R U R' U' R U R' U' F'",
  "r U' r2 U r2 U r2 U' r", "r' U r2 U' r2 U' r2 U r'", "F U R U' R' U R U' R' F'", "R U R' U R U' B U' B' R'",
  "l' U2 L U L' U' L U L' U l", "r U2 R' U' R U R' U' R U' r'", "R' F R U R U' R2 F' R2 U' R' U R U R'",
  "r' U' r U' R' U R U' R' U R r' U r", "R U R' U' M' U R U' r'",
];
const OLL_FAMILY: [string, number[], string?][] = [
  ["Cross shapes", [21, 22, 23, 24, 25, 26, 27]],
  ["Corners done", [28, 57]],
  ["Lines", [51, 52, 55, 56]],
  ["T shapes", [33, 45]],
  ["P shapes", [31, 32, 43, 44]],
  ["C shapes", [34, 46]],
  ["L shapes", [47, 48, 49, 50, 53, 54]],
  ["W shapes", [36, 38]],
  ["Fish", [9, 10, 35, 37]],
  ["Squares", [5, 6]],
  ["Small lightning bolts", [7, 8, 11, 12]],
  ["Big lightning bolts", [39, 40]],
  ["Knight moves", [13, 14, 15, 16]],
  ["Awkward shapes", [29, 30, 41, 42]],
  ["Dots", [1, 2, 3, 4, 17, 18, 19, 20]],
];
const OLL_NICKNAME: Record<number, string> = { 21: "H", 22: "Pi", 23: "Headlights", 24: "Chameleon", 25: "Bowtie", 26: "Anti-Sune", 27: "Sune", 33: "Shoelace", 45: "T", 44: "P" };
for (const [family, nums] of OLL_FAMILY)
  for (const n of nums) {
    const moves = OLL_ALGS[n - 1];
    ALGORITHMS.push({
      id: `oll-${n}`,
      name: `OLL ${n}${OLL_NICKNAME[n] ? ` · ${OLL_NICKNAME[n]}` : ""}`,
      moves,
      group: "oll",
      family,
      recognize: describeOLL(caseState(moves)),
    });
  }

const PLL_ALGS: [string, string, string][] = [
  ["Ua", "R U' R U R U R U' R' U' R2", "Edges only"],
  ["Ub", "R2 U R U R' U' R' U' R' U R'", "Edges only"],
  ["H", "M2 U M2 U2 M2 U M2", "Edges only"],
  ["Z", "M' U M2 U M2 U M' U2 M2 U'", "Edges only"],
  ["Aa", "x R' U R' D2 R U' R' D2 R2 x'", "Corners only"],
  ["Ab", "x R2 D2 R U R' D2 R U' R x'", "Corners only"],
  ["E", "x' R U' R' D R U R' D' R U R' D R U' R' D' x", "Corners only"],
  ["T", "R U R' U' R' F R2 U' R' U' R U R' F'", "Swap two neighbouring corners"],
  ["F", "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R", "Swap two neighbouring corners"],
  ["Ja", "x R2 F R F' R U2 r' U r U2 x'", "Swap two neighbouring corners"],
  ["Jb", "R U R' F' R U R' U' R' F R2 U' R'", "Swap two neighbouring corners"],
  ["Ra", "R U' R' U' R U R D R' U' R D' R' U2 R'", "Swap two neighbouring corners"],
  ["Rb", "R2 F R U R U' R' F' R U2 R' U2 R", "Swap two neighbouring corners"],
  ["Y", "F R U' R' U' R U R' F' R U R' U' R' F R F'", "Swap two corners across"],
  ["V", "R U' R U R' D R D' R U' D R2 U R2 D' R2", "Swap two corners across"],
  ["Na", "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'", "Swap two corners across"],
  ["Nb", "R' U R U' R' F' U' F R U R' F R' F' R U' R", "Swap two corners across"],
  ["Ga", "R2 U R' U R' U' R U' R2 U' D R' U R D'", "G perms (everything moves in circles)"],
  ["Gb", "R' U' R U D' R2 U R' U R U' R U' R2 D", "G perms (everything moves in circles)"],
  ["Gc", "R2 U' R U' R U R' U R2 U D' R U' R' D", "G perms (everything moves in circles)"],
  ["Gd", "R U R' U' D R2 U' R U' R' U R' U R2 D'", "G perms (everything moves in circles)"],
];
for (const [n, moves, family] of PLL_ALGS) {
  const c = caseState(moves);
  ALGORITHMS.push({
    id: `pll-${n.toLowerCase()}`,
    name: `${n}-perm`,
    moves,
    group: "pll",
    family,
    recognize: `${describePLLSignals(c)} ${describePLLEffect(c)}`,
  });
}

/**
 * The 41 F2L cases: positions of the front-right pair, counting two positions
 * as the same case when a top-layer turn takes one to the other.
 */
const U_PERM = movePerm("U");
const F2L_SOLUTIONS = new Map(F2L_TABLE.map(([c, e, m]) => [`${c},${e}`, m]));
const F2L_ORDER = ["both-top", "corner-slot", "edge-slot", "both-slot"] as const;
{
  const seen = new Set<string>();
  const cases: { moves: string; family: (typeof F2L_ORDER)[number]; text: string }[] = [];
  for (const [c0, e0] of F2L_TABLE) {
    if (seen.has(`${c0},${e0}`)) continue;
    // all top-layer turns of this case (pieces in the slot don't move)
    const variants: string[] = [];
    let c = c0;
    let e = e0;
    for (let i = 0; i < 4; i++) {
      variants.push(`${c},${e}`);
      c = c < 9 || [9, 10, 11, 18, 19, 20, 36, 37, 38, 45, 46, 47].includes(c) ? U_PERM[c] : c;
      e = e < 9 || [9, 10, 11, 18, 19, 20, 36, 37, 38, 45, 46, 47].includes(e) ? U_PERM[e] : e;
    }
    variants.forEach((v) => seen.add(v));
    // the representative: shortest solution, preferring one that doesn't start with a U turn
    const best = [...new Set(variants)]
      .map((v) => F2L_SOLUTIONS.get(v)!)
      .sort((a, b) => a.split(" ").length + (a.startsWith("U") ? 0.5 : 0) - (b.split(" ").length + (b.startsWith("U") ? 0.5 : 0)))[0];
    const info = describeF2L(caseState(best));
    cases.push({ moves: best, family: info.family, text: info.text });
  }
  cases.sort((a, b) => F2L_ORDER.indexOf(a.family) - F2L_ORDER.indexOf(b.family) || a.moves.split(" ").length - b.moves.split(" ").length);
  cases.forEach((k, i) =>
    ALGORITHMS.push({
      id: `f2l-${i + 1}`,
      name: `F2L case ${i + 1}`,
      moves: k.moves,
      group: "f2l",
      family: F2L_FAMILIES[k.family].title,
      recognize: k.text,
    }),
  );
}

/** Shortest R/U/F solution for the front-right pair, if both pieces are on top or in the slot. */
export const f2lSolution = (cornerSlot: number, edgeSlot: number) => F2L_SOLUTIONS.get(`${cornerSlot},${edgeSlot}`);

export const algById =(id: string) => ALGORITHMS.find((a) => a.id === id)!;
export const algsInGroup = (g: AlgGroup) => ALGORITHMS.filter((a) => a.group === g);
