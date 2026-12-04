/**
 * Plain-language descriptions of F2L, OLL and PLL cases, computed from the
 * cube itself (so they can never disagree with the picture).
 */
import { COLOR_NAMES, SLOTS, centerColor, locateSticker, posEq, type CubeState, type Vec3 } from "./model";

const cname = (c: number) => COLOR_NAMES[c as 0];
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/* ------------------------------------------------------------------------ */
/* F2L (pair for the front-right slot)                                      */
/* ------------------------------------------------------------------------ */

const DIR: Record<string, string> = {
  "0,1,0": "up",
  "0,-1,0": "down",
  "0,0,1": "towards you",
  "0,0,-1": "to the back",
  "1,0,0": "to the right",
  "-1,0,0": "to the left",
};
const TOP_CORNER: Record<string, string> = {
  "1,1": "on top at the front-right, right above its slot",
  "-1,1": "on top at the front-left",
  "1,-1": "on top at the back-right",
  "-1,-1": "on top at the back-left",
};
const TOP_EDGE: Record<string, string> = {
  "0,1": "on top at the front",
  "1,0": "on top at the right",
  "0,-1": "on top at the back",
  "-1,0": "on top at the left",
};

export interface F2LInfo {
  corner: number[];
  edge: number[];
  /** slot of the corner's bottom-colour sticker / edge's front-colour sticker */
  cornerSlot: number;
  edgeSlot: number;
  family: "both-top" | "corner-slot" | "edge-slot" | "both-slot";
  text: string;
}

/** Describe the front-right pair of a cube whose cross is on the bottom. */
export function describeF2L(s: CubeState): F2LInfo {
  const [d, f, r] = [centerColor(s, "D"), centerColor(s, "F"), centerColor(s, "R")];
  const corner = [d, f, r];
  const edge = [f, r];
  const cs = locateSticker(s, d, corner);
  const es = locateSticker(s, f, edge);
  const cPos = SLOTS[cs].pos;
  const ePos = SLOTS[es].pos;
  const cTop = cPos[1] === 1;
  const eTop = ePos[1] === 1;
  const n = SLOTS[cs].normal;

  let ctext: string;
  if (cTop) ctext = `The corner is ${TOP_CORNER[`${cPos[0]},${cPos[2]}`]}, with ${cname(d)} facing ${DIR[n.join(",")]}.`;
  else if (n[1] === -1) ctext = `The corner is already in its slot, the right way round.`;
  else ctext = `The corner is in its slot but twisted: ${cname(d)} faces ${DIR[n.join(",")]}.`;

  let etext: string;
  const eUp = SLOTS[es].normal[1] === 1; // front colour is the one on top
  if (eTop) etext = `The edge is ${TOP_EDGE[`${ePos[0]},${ePos[2]}`]}, with ${cname(eUp ? f : r)} on top.`;
  else if (posEq(SLOTS[es].normal as Vec3, [0, 0, 1])) etext = "The edge is already in its slot, the right way round.";
  else etext = "The edge is in its slot but flipped (its colours are the wrong way round).";

  const family = cTop && eTop ? "both-top" : cTop ? "edge-slot" : eTop ? "corner-slot" : "both-slot";
  return { corner, edge, cornerSlot: cs, edgeSlot: es, family, text: `${ctext} ${etext}` };
}

export const F2L_FAMILIES: Record<F2LInfo["family"], { title: string; about: string }> = {
  "both-top": {
    title: "Both pieces on top",
    about: "The easiest kind: the corner and edge are both free on the top layer. Bring them together, then drop them in.",
  },
  "corner-slot": {
    title: "Corner in the slot, edge on top",
    about: "The corner is already down in its slot (maybe twisted). Lift it up, pair it with the edge, and put them back together.",
  },
  "edge-slot": {
    title: "Edge in the slot, corner on top",
    about: "The edge is in its slot. Pull it out with the corner so they can meet on top.",
  },
  "both-slot": {
    title: "Both pieces in the slot",
    about: "They're home but the wrong way round. Take them out, fix them, put them back.",
  },
};

/* ------------------------------------------------------------------------ */
/* OLL                                                                      */
/* ------------------------------------------------------------------------ */

const U_EDGES = [1, 3, 5, 7];
const U_CORNERS = [0, 2, 6, 8];

export type OllShape = "dot" | "line" | "L" | "cross";

export function ollShape(s: CubeState): { shape: OllShape; corners: number } {
  const y = s[4];
  const e = U_EDGES.filter((i) => s[i] === y);
  const corners = U_CORNERS.filter((i) => s[i] === y).length;
  if (e.length === 0) return { shape: "dot", corners };
  if (e.length === 4) return { shape: "cross", corners };
  const line = (e.includes(1) && e.includes(7)) || (e.includes(3) && e.includes(5));
  return { shape: line ? "line" : "L", corners };
}

const SHAPE_TEXT: Record<OllShape, string> = {
  dot: "just the yellow dot in the middle (no yellow edges)",
  line: "a yellow line through the middle",
  L: "a small yellow L (two edges next to each other)",
  cross: "a full yellow cross",
};

export function describeOLL(s: CubeState): string {
  const { shape, corners } = ollShape(s);
  const c = corners === 0 ? "no corners" : corners === 4 ? "all 4 corners" : plural(corners, "corner");
  return `On top you see ${SHAPE_TEXT[shape]}, and ${c} yellow on top.`;
}

/* ------------------------------------------------------------------------ */
/* PLL                                                                      */
/* ------------------------------------------------------------------------ */

const SIDE_ROWS = [
  [18, 19, 20], // F (left → right as you look at it)
  [9, 10, 11], // R
  [45, 46, 47], // B
  [36, 37, 38], // L
];

/** Headlights = a side whose two corner stickers match; bar = all three match. */
export function pllSignals(s: CubeState): { headlights: number; bars: number } {
  let headlights = 0;
  let bars = 0;
  for (const [a, b, c] of SIDE_ROWS) {
    if (s[a] === s[c]) {
      if (s[b] === s[a]) bars++;
      else headlights++;
    }
  }
  return { headlights, bars };
}

export function describePLLSignals(s: CubeState): string {
  const { headlights, bars } = pllSignals(s);
  const parts: string[] = [];
  if (bars) parts.push(bars === 4 ? "every side is a solid bar" : `${plural(bars, "solid bar")} (three matching stickers in a row)`);
  if (headlights) parts.push(`${plural(headlights, "side")} with headlights (two matching corners, a different colour between)`);
  if (!parts.length) parts.push("no headlights and no bars on any side");
  return `Look at the sides of the top layer: ${parts.join(", plus ")}.`;
}

/** What a PLL algorithm does, worked out from the pieces it moves. */
export function describePLLEffect(caseState: CubeState): string {
  const homeOf = (slots: number[]) => slots.map((i) => centerColor(caseState, SLOTS[i].face));
  const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
  const topPieces = (corner: boolean) => {
    const res: { pos: Vec3; slots: number[] }[] = [];
    for (const x of [-1, 0, 1])
      for (const z of [-1, 0, 1]) {
        if ((x === 0 || z === 0) === corner || (x === 0 && z === 0)) continue;
        const slots = SLOTS.filter((sl) => sl.pos[0] === x && sl.pos[1] === 1 && sl.pos[2] === z).map((sl) => sl.index);
        res.push({ pos: [x, 1, z], slots });
      }
    return res;
  };
  const moved = (corner: boolean) => topPieces(corner).filter((p) => !sameSet(homeOf(p.slots), p.slots.map((i) => caseState[i])));
  const c = moved(true);
  const e = moved(false);
  const cornerText =
    c.length === 0
      ? "the corners stay put"
      : c.length === 2
        ? c[0].pos[0] !== c[1].pos[0] && c[0].pos[2] !== c[1].pos[2]
          ? "two corners swap across the diagonal"
          : "two neighbouring corners swap"
        : c.length === 3
          ? "three corners go round in a circle"
          : "all four corners swap in pairs";
  const edgeText =
    e.length === 0
      ? "the edges stay put"
      : e.length === 2
        ? e[0].pos[0] === -e[1].pos[0] && e[0].pos[2] === -e[1].pos[2]
          ? "two opposite edges swap"
          : "two neighbouring edges swap"
        : e.length === 3
          ? "three edges go round in a circle"
          : "all four edges swap in pairs";
  return `It moves pieces like this: ${cornerText}, and ${edgeText}.`;
}
