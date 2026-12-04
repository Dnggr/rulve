/**
 * Layer-by-layer ("beginner method") solver that produces *teachable* steps.
 *
 * Orientation used throughout: white cross on the bottom (D), yellow on top (U).
 * Whole-cube rotations (y) are part of the solution, exactly like the user will
 * rotate the cube in their hands, so every algorithm is always performed from
 * the same, familiar viewpoint.
 */
import { algsInGroup, f2lSolution, type AlgGroup, type Algorithm } from "./algorithms";
import { describeF2L, describeOLL, describePLLSignals } from "./cases";
import {
  COLOR_NAMES,
  FACE_NORMAL,
  slotAt,
  posEq,
  CubeState,
  FACES,
  Face,
  SLOTS,
  applyMoves,
  centerColor,
  homeSlot,
  isSolved,
  locateSticker,
  movePerm,
  parseAlg,
  simplifyMoves,
  stateToString,
} from "./model";

export type StepKind = "intuitive" | "setup" | "algorithm" | "auf";

export interface SolveStep {
  title: string;
  detail: string;
  moves: string[];
  /** name of the algorithm being taught, if any */
  algorithm?: string;
  kind: StepKind;
  /** what to highlight on the 3D cube: pieces by their colours, or the whole top layer */
  focus?: { pieces?: number[][]; topLayer?: boolean };
  /** show a top-down last-layer diagram of the cube before this step */
  diagram?: "oll" | "pll" | "f2l";
  /** recognition hint for the case this step solves */
  recognize?: string;
}

export interface SolveStage {
  id: string;
  name: string;
  goal: string;
  tip: string;
  steps: SolveStep[];
}

export type Method = "beginner" | "intermediate" | "advanced" | "master";

export interface Solution {
  method: Method;
  stages: SolveStage[];
  moveCount: number;
}

export const ALGS = {
  trigger: { name: "Right trigger", moves: "R U R' U'" },
  middleRight: { name: "Middle edge → right", moves: "U R U' R' U' F' U F" },
  middleLeft: { name: "Middle edge → left", moves: "U' L' U L U F U' F'" },
  yellowCross: { name: "Yellow cross", moves: "F R U R' U' F'" },
  yellowEdges: { name: "Edge swap (Sune + U)", moves: "R U R' U R U2 R' U" },
  cornerCycle: { name: "Corner cycle", moves: "U R U' L' U R' U' L" },
  cornerTwist: { name: "Corner twist", moves: "R' D' R D" },
} as const;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const cname = (c: number) => COLOR_NAMES[c as 0];
const piece = (cs: number[]) => cs.map(cname).join("–");

const Y_ROT = ["", "y", "y2", "y'"];
const U_TURN = ["", "U", "U2", "U'"];
const moves = (...parts: string[]) => parseAlg(parts.filter(Boolean).join(" "));

/* ------------------------------------------------------------------------ */
/* Tracked-sticker IDA* (used for the intuitive cross)                      */
/* ------------------------------------------------------------------------ */

const FACE_TURNS = FACES.flatMap((f) => [f, f + "'", f + "2"]);
const FACE_ORDER: Record<string, number> = { U: 0, D: 1, R: 2, L: 3, F: 4, B: 5 };
const PERMS = FACE_TURNS.map(movePerm);

const distCache = new Map<number, Int8Array>();
/** Fewest face turns to carry a sticker from any slot to `target`. */
function distTo(target: number): Int8Array {
  let d = distCache.get(target);
  if (d) return d;
  d = new Int8Array(54).fill(-1);
  d[target] = 0;
  const queue = [target];
  while (queue.length) {
    const s = queue.shift()!;
    for (const p of PERMS) {
      const n = p[s];
      if (d[n] < 0) {
        d[n] = d[s] + 1;
        queue.push(n);
      }
    }
  }
  distCache.set(target, d);
  return d;
}

/** Shortest face-turn sequence moving every tracked sticker to its target. */
function solveTracked(start: number[], targets: number[], maxDepth = 12): string[] | null {
  const tables = targets.map(distTo);
  const path: number[] = [];
  const h = (cur: number[]) => {
    let m = 0;
    for (let i = 0; i < cur.length; i++) m = Math.max(m, tables[i][cur[i]]);
    return m;
  };
  const dfs = (cur: number[], g: number, bound: number, last: number): boolean => {
    const est = h(cur);
    if (est === 0) return true;
    if (g + est > bound) return false;
    for (let m = 0; m < FACE_TURNS.length; m++) {
      const face = (m / 3) | 0;
      if (last >= 0) {
        const lf = (last / 3) | 0;
        if (lf === face) continue;
        const a = FACE_ORDER[FACES[face]];
        const b = FACE_ORDER[FACES[lf]];
        // opposite faces commute: only allow one order
        if (a >> 1 === b >> 1 && a < b) continue;
      }
      const next = cur.map((s) => PERMS[m][s]);
      path.push(m);
      if (dfs(next, g + 1, bound, m)) return true;
      path.pop();
    }
    return false;
  };
  for (let bound = h(start); bound <= maxDepth; bound++) {
    path.length = 0;
    if (dfs(start, 0, bound, -1)) return path.map((m) => FACE_TURNS[m]);
  }
  return null;
}

/* ------------------------------------------------------------------------ */
/* Optimal cross (advanced): a distance table over all 4 cross edges        */
/* ------------------------------------------------------------------------ */

const EDGE_STICKERS = SLOTS.filter((sl) => sl.pos.filter((p) => p !== 0).length === 2).map((sl) => sl.index);
const EDGE_INDEX = new Int8Array(54).fill(-1);
EDGE_STICKERS.forEach((slot, i) => (EDGE_INDEX[slot] = i));
/** bottom stickers of the DF, DR, DB, DL edges (same order as crossEdges) */
const CROSS_HOME = (["F", "R", "B", "L"] as const).map((f) => {
  const n = FACE_NORMAL[f];
  return slotAt([n[0], -1, n[2]], [0, -1, 0]);
});
const crossKey = (st: number[]) => ((EDGE_INDEX[st[0]] * 24 + EDGE_INDEX[st[1]]) * 24 + EDGE_INDEX[st[2]]) * 24 + EDGE_INDEX[st[3]];
let crossTable: Int8Array | null = null;
function crossDistances(): Int8Array {
  if (crossTable) return crossTable;
  const t = new Int8Array(24 ** 4).fill(-1);
  t[crossKey(CROSS_HOME)] = 0;
  let frontier = [CROSS_HOME];
  for (let d = 0; frontier.length; d++) {
    const next: number[][] = [];
    for (const st of frontier)
      for (const p of PERMS) {
        const n = st.map((x) => p[x]);
        const k = crossKey(n);
        if (t[k] < 0) {
          t[k] = d + 1;
          next.push(n);
        }
      }
    frontier = next;
  }
  return (crossTable = t);
}

/** Fewest face turns that solve all four cross edges at once (never more than 8). */
function optimalCross(start: number[]): string[] {
  const t = crossDistances();
  const out: string[] = [];
  let cur = start;
  while (t[crossKey(cur)] > 0) {
    const d = t[crossKey(cur)];
    const m = PERMS.findIndex((p) => t[crossKey(cur.map((x) => p[x]))] === d - 1);
    cur = cur.map((x) => PERMS[m][x]);
    out.push(FACE_TURNS[m]);
  }
  return out;
}

/* ------------------------------------------------------------------------ */
/* Macro breadth-first search (used for the last-layer stages)              */
/* ------------------------------------------------------------------------ */

interface Macro {
  moves: string[];
  group: "u" | "y" | "alg";
  alg?: Algorithm;
}

/**
 * Cheapest macro sequence reaching the goal. Cost is "fewest algorithms, then
 * fewest moves", so a single algorithm with top-layer turns around it always
 * beats two algorithms back to back (uniform-cost search).
 */
function macroSearch(start: CubeState, macros: Macro[], goal: (s: CubeState) => boolean, maxDepth: number): Macro[] | null {
  type Node = { s: CubeState; path: Macro[]; cost: number };
  const costOf = (m: Macro) => (m.group === "alg" ? 1000 : 0) + m.moves.length;
  const open: Node[] = [{ s: start, path: [], cost: 0 }];
  const best = new Map<string, number>([[stateToString(start), 0]]);
  while (open.length) {
    // the frontier stays small (hundreds of nodes), so a sorted array is plenty
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].cost < open[bi].cost) bi = i;
    const node = open.splice(bi, 1)[0];
    if (goal(node.s)) return node.path;
    if (node.path.length >= maxDepth) continue;
    const lastGroup = node.path[node.path.length - 1]?.group;
    for (const m of macros) {
      if (m.group !== "alg" && m.group === lastGroup) continue;
      const s = applyMoves(node.s, m.moves);
      const k = stateToString(s);
      const cost = node.cost + costOf(m);
      if ((best.get(k) ?? Infinity) <= cost) continue;
      best.set(k, cost);
      open.push({ s, path: [...node.path, m], cost });
    }
  }
  return null;
}

/* ------------------------------------------------------------------------ */
/* Helpers on the live state                                                */
/* ------------------------------------------------------------------------ */

const sideFaces: Face[] = ["F", "R", "B", "L"];
const slotPos = (i: number) => SLOTS[i].pos;

/** Is the given piece (identified by its colours) solved in the current state? */
function pieceSolved(s: CubeState, colors: number[]): boolean {
  return colors.every((c) => locateSticker(s, c, colors) === homeSlot(s, c, colors));
}

function crossEdges(s: CubeState): number[][] {
  const w = centerColor(s, "D");
  return sideFaces.map((f) => [w, centerColor(s, f)]);
}

function whiteCorners(s: CubeState): number[][] {
  const w = centerColor(s, "D");
  const pairs: [Face, Face][] = [
    ["F", "R"],
    ["R", "B"],
    ["B", "L"],
    ["L", "F"],
  ];
  return pairs.map(([a, b]) => [w, centerColor(s, a), centerColor(s, b)]);
}

function middleEdges(s: CubeState): number[][] {
  const pairs: [Face, Face][] = [
    ["F", "R"],
    ["R", "B"],
    ["B", "L"],
    ["L", "F"],
  ];
  return pairs.map(([a, b]) => [centerColor(s, a), centerColor(s, b)]);
}

/** U-face stickers of the four top edges. */
const U_EDGE_SLOTS = { top: [1, 3, 5, 7] };

/** Slots of the top-layer side stickers that must match their centre. */
function topEdgeSides(): { slot: number; face: Face }[] {
  return sideFaces.map((face) => ({ slot: FACES.indexOf(face) * 9 + 1, face }));
}

function topCorners(s: CubeState): { slots: number[]; colors: number[] }[] {
  // corner positions on the U layer
  const res: { slots: number[]; colors: number[] }[] = [];
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const slots = SLOTS.filter((sl) => sl.pos[0] === x && sl.pos[1] === 1 && sl.pos[2] === z).map((sl) => sl.index);
      res.push({ slots, colors: slots.map((i) => s[i]) });
    }
  return res;
}

function topCornersPlaced(t: CubeState): boolean {
  return topCorners(t).every(({ slots, colors }) => {
    const want = slots.map((i) => centerColor(t, SLOTS[i].face));
    return want.every((c) => colors.includes(c));
  });
}

/** Corners are correct relative to each other (a U turn would place them all). */
function cornersPlacedUpToAUF(t: CubeState): boolean {
  return U_TURN.some((u) => topCornersPlaced(applyMoves(t, moves(u))));
}

/* ------------------------------------------------------------------------ */
/* The solver                                                               */
/* ------------------------------------------------------------------------ */

export const solveBeginner = (input: CubeState) => solve(input, "beginner");

/** Solve with the chosen method. Both share the first two layers. */
export function solve(input: CubeState, method: Method = "beginner"): Solution {
  if (method === "master") throw new Error("The master solution comes from the solver worker (see master.ts)");
  let s = input;
  const stages: SolveStage[] = [];
  let current: SolveStage;

  const stage = (id: string, name: string, goal: string, tip: string) => {
    current = { id, name, goal, tip, steps: [] };
    stages.push(current);
  };
  const push = (step: SolveStep) => {
    const mv = simplifyMoves(step.moves);
    if (!mv.length) return;
    current.steps.push({ ...step, moves: mv });
    s = applyMoves(s, mv);
  };

  const W = centerColor(s, "D");
  const Yc = centerColor(s, "U");

  if (method === "advanced") cfop();
  else {
  /* 1. White cross ------------------------------------------------------- */
  stage(
    "cross",
    "White cross",
    `Make a ${cname(W)} plus sign on the bottom, with each edge also matching the centre beside it.`,
    "This step is solved by intuition, not an algorithm. Follow the moves, then try to spot why they work: each one brings an edge down without breaking the ones already placed.",
  );
  {
    const done: number[][] = [];
    let remaining = crossEdges(s);
    // edges already sitting in place count as done
    for (const e of remaining) if (pieceSolved(s, e)) done.push(e);
    remaining = remaining.filter((e) => !done.includes(e));
    if (done.length) {
      current!.steps.push({
        title: done.length === 4 ? "Cross already solved" : `${done.length} cross edge${done.length > 1 ? "s" : ""} already in place`,
        detail: `Nice — ${done.map((e) => piece(e)).join(", ")} ${done.length > 1 ? "are" : "is"} already where ${done.length > 1 ? "they" : "it"} belong${done.length > 1 ? "" : "s"}.`,
        moves: [],
        kind: "intuitive",
      });
    }
    while (remaining.length) {
      let best: { edge: number[]; sol: string[] } | null = null;
      for (const e of remaining) {
        const tracked = [...done, e];
        const cur = tracked.map((p) => locateSticker(s, W, p));
        const tgt = tracked.map((p) => homeSlot(s, W, p));
        const sol = solveTracked(cur, tgt);
        if (sol && (!best || sol.length < best.sol.length)) best = { edge: e, sol };
      }
      if (!best) throw new Error("Cross search failed");
      const side = best.edge[1];
      push({
        title: `Place the ${piece(best.edge)} edge`,
        detail: `Bring the ${piece(best.edge)} edge down so ${cname(W)} faces the bottom and ${cname(side)} lines up with the ${cname(side)} centre${done.length ? ", without disturbing the edges already placed" : ""}.`,
        moves: best.sol,
        kind: "intuitive",
        focus: { pieces: [best.edge] },
      });
      done.push(best.edge);
      remaining = remaining.filter((e) => e !== best!.edge);
    }
  }

  /* 2. White corners ----------------------------------------------------- */
  stage(
    "corners",
    "White corners",
    `Finish the whole ${cname(W)} layer by putting the four ${cname(W)} corners into place.`,
    `Bring a corner to the top, directly above where it belongs (front-right), then repeat R U R' U' until it drops in correctly — it takes 1, 3 or 5 repeats.`,
  );
  for (let guard = 0; guard < 8; guard++) {
    const todo = whiteCorners(s).filter((c) => !pieceSolved(s, c));
    if (!todo.length) break;
    const trig = parseAlg(ALGS.trigger.moves);
    /** setup + number of trigger repeats for a corner already in the top layer */
    const planFor = (corner: number[]) => {
      for (const r of Y_ROT)
        for (const u of U_TURN) {
          const t = applyMoves(s, moves(r, u));
          const hp = slotPos(homeSlot(t, W, corner));
          const pos = slotPos(locateSticker(t, W, corner));
          if (hp[0] === 1 && hp[2] === 1 && pos[0] === 1 && pos[1] === 1 && pos[2] === 1) {
            let reps = 0;
            let after = t;
            while (!pieceSolved(after, corner) && reps < 6) {
              after = applyMoves(after, trig);
              reps++;
            }
            return { setup: moves(r, u), reps };
          }
        }
      return null;
    };
    // prefer the top-layer corner that takes the fewest moves
    const inTop = todo.filter((c) => slotPos(locateSticker(s, W, c))[1] === 1);
    const ranked = inTop
      .map((c) => ({ c, plan: planFor(c)! }))
      .sort((x, y) => x.plan.setup.length + x.plan.reps * 4 - (y.plan.setup.length + y.plan.reps * 4));
    const corner = ranked.length ? ranked[0].c : todo[0];
    const label = piece(corner);

    if (slotPos(locateSticker(s, W, corner))[1] === -1) {
      // stuck in the bottom layer: rotate it to front-right and pop it out
      const k = Y_ROT.findIndex((r) => {
        const t = applyMoves(s, moves(r));
        return slotPos(locateSticker(t, W, corner))[0] === 1 && slotPos(locateSticker(t, W, corner))[2] === 1;
      });
      push({
        title: `Free the ${label} corner`,
        detail: `This corner is stuck in the bottom layer in the wrong spot. Turn the cube so it's at the front-right, then do R U R' U' once to lift it into the top layer.`,
        moves: moves(Y_ROT[k], ALGS.trigger.moves),
        algorithm: ALGS.trigger.name,
        kind: "setup",
        focus: { pieces: [corner] },
      });
    }

    const plan = planFor(corner);
    if (!plan) throw new Error("Corner setup failed");
    const setup = plan.setup;
    push({
      title: `Line up the ${label} corner`,
      detail: `Turn the whole cube so the corner's home is at the front-right of the bottom layer, then turn the top so the ${label} corner sits right above it.`,
      moves: setup,
      kind: "setup",
      focus: { pieces: [corner] },
    });
    const reps = plan.reps;
    push({
      title: `Insert it: R U R' U' × ${reps}`,
      detail: `Repeat R U R' U' ${reps === 1 ? "once" : `${reps} times`} until the corner drops in with ${cname(W)} facing down.`,
      moves: Array.from({ length: reps }, () => trig).flat(),
      algorithm: ALGS.trigger.name,
      kind: "algorithm",
      focus: { pieces: [corner] },
    });
  }

  /* 3. Middle layer ------------------------------------------------------ */
  stage(
    "middle",
    "Middle layer",
    "Insert the four edges of the middle layer so the first two layers are complete.",
    `Find a top edge with no ${cname(Yc)}. Turn the top until its front colour matches the centre below it, then send it left or right with the matching algorithm.`,
  );
  for (let guard = 0; guard < 12; guard++) {
    const todo = middleEdges(s).filter((e) => !pieceSolved(s, e));
    if (!todo.length) break;
    const inTop = todo.filter((e) => slotPos(locateSticker(s, e[0], e))[1] === 1);
    if (!inTop.length) {
      // every remaining edge is stuck in the middle layer (wrong slot or flipped)
      const e = todo[0];
      const r = Y_ROT.find((rot) => {
        const t = applyMoves(s, moves(rot));
        const p = slotPos(locateSticker(t, e[0], e));
        return p[0] === 1 && p[1] === 0 && p[2] === 1;
      })!;
      push({
        title: `Pop out the ${piece(e)} edge`,
        detail: "This edge is in the middle layer but wrong (wrong spot or flipped). Hold it at the front-right and do the right algorithm once to kick it up into the top layer.",
        moves: moves(r, ALGS.middleRight.moves),
        algorithm: ALGS.middleRight.name,
        kind: "setup",
        focus: { pieces: [e] },
      });
      continue;
    }
    // choose the edge with the shortest setup
    let best: { edge: number[]; setup: string[]; right: boolean } | null = null;
    for (const e of inTop) {
      for (const u of U_TURN)
        for (const r of Y_ROT) {
          const setup = moves(u, r);
          const t = applyMoves(s, setup);
          // edge must be at UF with its side colour on the front matching the F centre
          const fSlot = 2 * 9 + 1; // F face, top middle
          const uSlot = 0 * 9 + 7; // U face, bottom middle
          const front = t[fSlot];
          const top = t[uSlot];
          if (!(e.includes(front) && e.includes(top) && front !== top)) continue;
          if (front !== centerColor(t, "F")) continue;
          const right = top === centerColor(t, "R");
          if (!best || setup.length < best.setup.length) best = { edge: e, setup, right };
        }
    }
    if (!best) throw new Error("Middle edge setup failed");
    const t0 = applyMoves(s, best.setup);
    const frontColor = centerColor(t0, "F");
    const otherColor = best.edge.find((c) => c !== frontColor)!;
    push({
      title: `Line up the ${piece(best.edge)} edge`,
      detail: `Turn the top layer until the edge's ${cname(frontColor)} side matches the ${cname(frontColor)} centre, then turn the cube so that colour faces you.`,
      moves: best.setup,
      kind: "setup",
      focus: { pieces: [best.edge] },
    });
    const alg = best.right ? ALGS.middleRight : ALGS.middleLeft;
    push({
      title: `Send the ${piece(best.edge)} edge ${best.right ? "right" : "left"}`,
      detail: `The top of the edge is ${cname(otherColor)}, which matches the ${best.right ? "right" : "left"} centre, so it goes down to the ${best.right ? "right" : "left"}.`,
      moves: parseAlg(alg.moves),
      algorithm: alg.name,
      kind: "algorithm",
      focus: { pieces: [best.edge] },
    });
  }

  if (method === "intermediate") lastLayer4Look();
  else {
  /* 4. Yellow cross ------------------------------------------------------ */
  const yName = cname(Yc);
  stage(
    "yellow-cross",
    `${cap(yName)} cross`,
    `Make a ${yName} plus sign on top (the corners don't matter yet).`,
    `Look only at the top edges. Dot → do F R U R' U' F'. L-shape → hold it at the back-left, then do it. Line → hold it horizontal, then do it.`,
  );
  {
    const crossDone = (t: CubeState) => U_EDGE_SLOTS.top.every((i) => t[i] === centerColor(t, "U"));
    const pattern = (t: CubeState) => {
      const n = U_EDGE_SLOTS.top.filter((i) => t[i] === centerColor(t, "U")).length;
      if (n === 4) return "cross";
      if (n === 0 || n === 1) return "dot";
      const line = (t[3] === t[4] && t[5] === t[4]) || (t[1] === t[4] && t[7] === t[4]);
      return line ? "line" : "L-shape";
    };
    const path = macroSearch(
      s,
      [
        { moves: ["U"], group: "u" },
        { moves: ["U2"], group: "u" },
        { moves: ["U'"], group: "u" },
        { moves: parseAlg(ALGS.yellowCross.moves), group: "alg" },
      ],
      crossDone,
      8,
    );
    if (!path) throw new Error("Yellow cross failed");
    pushMacroSteps(path, () => {
      const p = pattern(s);
      return {
        title: `${cap(p)} → apply the algorithm`,
        detail:
          p === "dot"
            ? `No ${yName} edges on top yet (a "dot"). Do the algorithm from any angle.`
            : p === "L-shape"
              ? `You have an L-shape. Turn the top so the L points to the back-left (like 9 o'clock to 12 o'clock), then do the algorithm.`
              : `You have a line. Turn the top so the line goes left-to-right, then do the algorithm.`,
      };
    }, ALGS.yellowCross);
    if (!current!.steps.length)
      current!.steps.push({ title: "Already done", detail: `The ${yName} cross is already there.`, moves: [], kind: "auf" });
  }

  /* 5. Yellow edges ------------------------------------------------------ */
  stage(
    "yellow-edges",
    `Match the ${yName} edges`,
    `Make each top edge match the colour of the centre below it.`,
    `Turn the top until two edges match. If they're next to each other, hold them at the back and right; if they're opposite, do the algorithm once from anywhere, then try again.`,
  );
  {
    const sides = topEdgeSides();
    const matched = (t: CubeState) => sides.every(({ slot, face }) => t[slot] === centerColor(t, face));
    const path = macroSearch(
      s,
      [
        ...["U", "U2", "U'"].map((m) => ({ moves: [m], group: "u" as const })),
        ...["y", "y2", "y'"].map((m) => ({ moves: [m], group: "y" as const })),
        { moves: parseAlg(ALGS.yellowEdges.moves), group: "alg" },
      ],
      matched,
      8,
    );
    if (!path) throw new Error("Yellow edges failed");
    pushMacroSteps(path, () => ({
      title: "Swap edges",
      detail: "With the matching edges at the back and right (or from any angle if none match side-by-side), do the algorithm. It swaps the front and left edges.",
    }), ALGS.yellowEdges, "pll");
    if (!current!.steps.length)
      current!.steps.push({ title: "Already done", detail: "All top edges already match their centres.", moves: [], kind: "auf" });
  }

  /* 6. Position yellow corners ------------------------------------------ */
  stage(
    "corner-position",
    `Place the ${yName} corners`,
    "Move each top corner to its correct spot (it may still be twisted — that's fine).",
    "A corner is in the right spot when its three colours match the three centres around it. Hold a correct one at the front-right and do the corner cycle until all four are in place.",
  );
  {
    const inPlace = (t: CubeState) =>
      topCorners(t).every(({ slots, colors }) => {
        const want = slots.map((i) => centerColor(t, SLOTS[i].face));
        return want.every((c) => colors.includes(c));
      });
    const path = macroSearch(
      s,
      [
        ...["y", "y2", "y'"].map((m) => ({ moves: [m], group: "y" as const })),
        { moves: parseAlg(ALGS.cornerCycle.moves), group: "alg" },
      ],
      inPlace,
      7,
    );
    if (!path) throw new Error("Corner positioning failed");
    pushMacroSteps(path, () => ({
      title: "Cycle the corners",
      detail: "Keep the correctly placed corner at the front-right (if none is correct, any angle works) and do the corner cycle. The other three corners rotate around.",
    }), ALGS.cornerCycle, "pll");
    if (!current!.steps.length)
      current!.steps.push({ title: "Already done", detail: "Every top corner is already in its spot.", moves: [], kind: "auf" });
  }

  /* 7. Orient yellow corners -------------------------------------------- */
  stage(
    "corner-orient",
    `Twist the ${yName} corners`,
    "Twist each top corner until the whole top is one colour — and the cube is solved!",
    `Don't rotate the cube during this step! Repeat R' D' R D on the front-right corner until ${yName} faces up, then turn only the top (U) to bring the next corner there. The bottom will look scrambled — it fixes itself at the end.`,
  );
  {
    const twist = parseAlg(ALGS.cornerTwist.moves);
    const urf = 8; // U face, front-right sticker
    for (let guard = 0; guard < 8; guard++) {
      const top = centerColor(s, "U");
      const bad = topCorners(s).filter(({ slots }) => slots.some((i) => SLOTS[i].face === "U" && s[i] !== top));
      if (!bad.length) break;
      if (s[urf] === top) {
        const k = [1, 2, 3].find((k) => applyMoves(s, [U_TURN[k]])[urf] !== top)!;
        push({
          title: "Bring the next corner",
          detail: "Turn only the top layer (never the whole cube) so the next un-twisted corner is at the front-right.",
          moves: [U_TURN[k]],
          kind: "setup",
        });
        continue;
      }
      let reps = 0;
      let t = s;
      while (t[urf] !== top && reps < 6) {
        t = applyMoves(t, twist);
        reps++;
      }
      push({
        title: `Twist it: R' D' R D × ${reps}`,
        detail: `Repeat R' D' R D ${reps} times until ${yName} faces up on the front-right corner. The lower layers look messy — keep going.`,
        moves: Array.from({ length: reps }, () => twist).flat(),
        algorithm: ALGS.cornerTwist.name,
        kind: "algorithm",
        diagram: "oll",
        focus: { pieces: [topCorners(s).find(({ slots }) => slots.includes(8))!.colors] },
      });
    }
    // final alignment
    const k = U_TURN.findIndex((u) => isSolved(applyMoves(s, moves(u))));
    if (k > 0)
      push({ title: "Final turn", detail: "Turn the top layer to line everything up. Solved! 🎉", moves: [U_TURN[k]], kind: "auf" });
  }

  }
  }

  if (!isSolved(s)) throw new Error("Solver did not reach a solved cube");

  const moveCount = stages.reduce((n, st) => n + st.steps.reduce((m, x) => m + x.moves.filter((t) => !/^[xyz]/.test(t)).length, 0), 0);
  return { method, stages, moveCount };

  /** Turn a macro path into steps: setup turns are merged into the following algorithm step. */
  function pushMacroSteps(
    path: Macro[],
    describe: () => { title: string; detail: string },
    alg: { name: string; moves: string },
    diagram: "oll" | "pll" = "oll",
  ) {
    let setup: string[] = [];
    for (const m of path) {
      if (m.group !== "alg") {
        setup.push(...m.moves);
        continue;
      }
      if (setup.length) {
        const sm = simplifyMoves(setup);
        const hasY = sm.some((t) => t.startsWith("y"));
        const hasU = sm.some((t) => t.startsWith("U"));
        push({
          title: "Set up",
          detail:
            hasY && hasU
              ? "Turn the top layer, then rotate the whole cube, to get into position."
              : hasY
                ? "Rotate the whole cube (keep the top on top) to get into position."
                : "Turn the top layer to get into position.",
          moves: sm,
          kind: "setup",
          focus: { topLayer: true },
        });
        setup = [];
      }
      const d = describe();
      push({ ...d, moves: m.moves, algorithm: alg.name, kind: "algorithm", focus: { topLayer: true }, diagram });
    }
    if (setup.length) {
      push({ title: "Align the top", detail: "Turn the top layer so everything lines up.", moves: simplifyMoves(setup), kind: "auf" });
    }
  }

  /** Intermediate last layer: 2-look OLL then 2-look PLL, one algorithm per look. */
  function lastLayer4Look() {
    const top = () => centerColor(s, "U");
    const yName = cname(top());
    const auf = ["U", "U2", "U'"].map((m): Macro => ({ moves: [m], group: "u" }));
    const algMacros = (group: AlgGroup) => algsInGroup(group).map((a): Macro => ({ moves: parseAlg(a.moves), group: "alg", alg: a }));
    const run = (path: Macro[] | null, diagram: "oll" | "pll", what: string) => {
      if (!path) throw new Error(`${what} failed`);
      let setup: string[] = [];
      for (const m of path) {
        if (m.group !== "alg") {
          setup.push(...m.moves);
          continue;
        }
        if (setup.length) {
          push({
            title: "Line up the case",
            detail: "Turn the top layer so the case matches the picture for the algorithm.",
            moves: simplifyMoves(setup),
            kind: "setup",
            focus: { topLayer: true },
          });
          setup = [];
        }
        push({
          title: m.alg!.name,
          detail: m.alg!.tip ?? "",
          recognize: m.alg!.recognize,
          moves: m.moves,
          algorithm: m.alg!.name,
          kind: "algorithm",
          focus: { topLayer: true },
          diagram,
        });
      }
      if (setup.length)
        push({ title: "Align the top", detail: "Turn the top layer so everything lines up.", moves: simplifyMoves(setup), kind: "auf" });
      if (!current!.steps.length)
        current!.steps.push({ title: "Already done", detail: "Nothing to do here — lucky!", moves: [], kind: "auf" });
    };

    stage(
      "oll-edges",
      `OLL 1 · ${cap(yName)} cross`,
      `Orient the top edges to make a ${yName} cross.`,
      `Same shapes as the beginner method, but faster: an L-shape uses f R U R' U' f' (with a wide f), a line uses F R U R' U' F'. A dot needs both.`,
    );
    run(
      macroSearch(s, [...auf, ...algMacros("oll-edges")], (t) => U_EDGE_SLOTS.top.every((i) => t[i] === t[4]), 6),
      "oll",
      "OLL edges",
    );

    stage(
      "oll-corners",
      `OLL 2 · ${cap(yName)} face`,
      `Make the whole top ${yName} with a single algorithm.`,
      "Count how many corners already have yellow on top (0, 1 or 2), then look at where the other yellow stickers point. That tells you which of the 7 cases you have.",
    );
    run(
      macroSearch(s, [...auf, ...algMacros("oll-corners")], (t) => [0, 1, 2, 3, 5, 6, 7, 8].every((i) => t[i] === t[4]), 3),
      "oll",
      "OLL corners",
    );

    stage(
      "pll-corners",
      "PLL 1 · Corners",
      "Swap the top corners into place.",
      "Look at the two corner stickers on each side. A side where both match is a pair of 'headlights'. One pair → T-perm with the headlights on the left. No pairs → Y-perm. Headlights on every side → skip!",
    );
    run(macroSearch(s, [...auf, ...algMacros("pll-corners")], cornersPlacedUpToAUF, 3), "pll", "PLL corners");

    stage(
      "pll-edges",
      "PLL 2 · Edges",
      "Cycle the edges to finish the cube.",
      "Find a fully solved side and hold it at the back: the other edges cycle one way (Ua) or the other (Ub). No solved side → H-perm (opposite swaps) or Z-perm (neighbour swaps).",
    );
    run(macroSearch(s, [...auf, ...algMacros("pll-edges")], isSolved, 3), "pll", "PLL edges");
  }

  /** Advanced: CFOP — optimal cross, F2L pairs, full OLL, full PLL. */
  function cfop() {
    const w = cname(W);
    const yl = cname(Yc);

    stage(
      "cross",
      `${cap(w)} cross`,
      `Make a ${w} plus sign on the bottom, in as few moves as possible.`,
      `Think of the cross as the floor of a house: everything else is built on top of it. Fast cubers plan the whole floor in their head before they make a single turn. The computer found the shortest way for your cube. Watch where each ${w} edge travels and see if you could have spotted it yourself.`,
    );
    {
      const edges = crossEdges(s);
      const sol = optimalCross(edges.map((e) => locateSticker(s, W, e)));
      if (!sol.length) current!.steps.push({ title: "Cross already solved", detail: "Lucky you: the cross is already done!", moves: [], kind: "intuitive" });
      else
        push({
          title: `The whole cross in ${sol.length} move${sol.length > 1 ? "s" : ""}`,
          detail: `All four ${w} edges go to the bottom at the same time, each one under the centre with the same colour. That is the shortest possible way for this cube.`,
          moves: sol,
          kind: "intuitive",
          focus: { pieces: edges },
        });
    }

    stage(
      "f2l",
      "F2L · First two layers",
      "Fill the 4 gaps around the cross, one corner + edge pair at a time.",
      `Every ${w} corner has a best-friend edge with the same two side colours. Instead of putting them in one by one, find the two friends, bring them together on top so they click side by side, then slide them home together in one go. Do that 4 times and the bottom two layers are done. We always work at the front-right, so your right hand does most of the turning.`,
    );
    let guard = 0;
    for (let pairNo = 1; pairNo <= 4; pairNo++) {
      if (++guard > 12) throw new Error("F2L did not finish");
      // try every slot: turn the cube so it's at the front-right and look the case up
      let best: { rot: string; sol: string[] } | null = null;
      let stuck: string | null = null;
      for (const rot of Y_ROT) {
        const t = applyMoves(s, moves(rot));
        const info = describeF2L(t);
        if (pieceSolved(t, info.corner) && pieceSolved(t, info.edge)) continue;
        const found = f2lSolution(info.cornerSlot, info.edgeSlot);
        if (found) {
          const sol = parseAlg(found);
          const cost = sol.length + (rot ? 1 : 0);
          if (!best || cost < best.sol.length + (best.rot ? 1 : 0)) best = { rot, sol };
        } else if (stuck === null) stuck = rot;
      }
      if (!best && stuck === null) break; // all four pairs are already in
      if (!best) {
        // every unsolved pair has a piece trapped in another slot: pop one out
        for (const rot of Y_ROT) {
          const t = applyMoves(s, moves(rot));
          const cs = SLOTS.filter((sl) => posEq(sl.pos, [1, -1, 1])).map((sl) => t[sl.index]);
          const es = SLOTS.filter((sl) => posEq(sl.pos, [1, 0, 1])).map((sl) => t[sl.index]);
          const own = describeF2L(t);
          // only a slot holding a piece from a *different* pair has something stuck in it
          const foreignCorner = cs.includes(W) && !own.corner.every((c) => cs.includes(c));
          const foreignEdge = !es.includes(Yc) && !own.edge.every((c) => es.includes(c));
          if (!foreignCorner && !foreignEdge) continue;
          if (rot) push({ title: "Turn the cube", detail: "Turn the whole cube so the slot with the stuck piece is at the front-right.", moves: moves(rot), kind: "setup" });
          push({
            title: "Pop out the stuck piece",
            detail: `A piece we need is stuck in the wrong slot, like a toy put in the wrong box. R U R' lifts it up to the top without breaking anything else.`,
            moves: moves("R U R'"),
            kind: "setup",
          });
          break;
        }
        pairNo--;
        continue;
      }
      if (best.rot) {
        const t = applyMoves(s, moves(best.rot));
        const info = describeF2L(t);
        push({
          title: "Turn the cube",
          detail: `Turn the whole cube (${best.rot}) so the ${piece(info.edge)} gap is at the front-right. That's where we always work.`,
          moves: moves(best.rot),
          kind: "setup",
        });
      }
      const info = describeF2L(s);
      push({
        title: `Pair ${pairNo} of 4: ${piece(info.edge)}`,
        detail: `Watch the two friends: first they meet on top and click together, then they drop into the gap as one block.`,
        recognize: info.text,
        moves: best.sol,
        kind: "intuitive",
        focus: { pieces: [info.corner, info.edge] },
        diagram: "f2l",
      });
    }

    const auf = ["U", "U2", "U'"].map((m): Macro => ({ moves: [m], group: "u" }));
    const algMacros = (group: AlgGroup) => algsInGroup(group).map((a): Macro => ({ moves: parseAlg(a.moves), group: "alg", alg: a }));
    const runLL = (path: Macro[] | null, diagram: "oll" | "pll", what: string) => {
      if (!path) throw new Error(`${what} failed`);
      for (const m of path) {
        if (m.group !== "alg") {
          push({ title: "Line up the case", detail: "Turn the top layer so your cube matches the picture.", moves: m.moves, kind: "setup", focus: { topLayer: true } });
          continue;
        }
        push({
          title: m.alg!.name,
          detail: m.alg!.family ? `Family: ${m.alg!.family}.` : "",
          recognize: diagram === "oll" ? describeOLL(s) : `${describePLLSignals(s)} This is the ${m.alg!.name}.`,
          moves: m.moves,
          algorithm: m.alg!.name,
          kind: "algorithm",
          focus: { topLayer: true },
          diagram,
        });
      }
    };

    stage(
      "oll",
      `OLL · ${cap(yl)} top`,
      `Make the whole top ${yl} with just one algorithm.`,
      `OLL stands for "Orient the Last Layer". Orient is a fancy word for "turn each piece so ${yl} points up". There are 57 different patterns the top can show, and each one has its own move recipe. First look at the shape the ${yl} makes on top (a dot, a line, an L or a cross), then look at the corners to find your exact case.`,
    );
    runLL(macroSearch(s, [...auf, ...algMacros("oll")], (t) => [0, 1, 2, 3, 5, 6, 7, 8].every((i) => t[i] === t[4]), 2), "oll", "OLL");
    if (!current!.steps.length) current!.steps.push({ title: "OLL skip!", detail: `The top is already all ${yl}. That only happens about once in 216 solves!`, moves: [], kind: "auf" });

    stage(
      "pll",
      "PLL · Finish!",
      "Move the top pieces to their homes with one algorithm.",
      `PLL stands for "Permute the Last Layer". Permute just means "swap around". The top is all ${yl} now, but some pieces are in the wrong rooms. Look at the side stickers of the top layer: "headlights" are two matching corners on one side, and a "bar" is three matching stickers in a row. Spotting them tells you which of the 21 cases you have.`,
    );
    const pll = macroSearch(s, [...auf, ...algMacros("pll")], isSolved, 3);
    if (!pll) throw new Error("PLL failed");
    const last = pll[pll.length - 1];
    runLL(last && last.group === "u" ? pll.slice(0, -1) : pll, "pll", "PLL");
    if (last && last.group === "u") push({ title: "Last turn!", detail: "Turn the top layer to line it up, and you're done!", moves: last.moves, kind: "auf" });
    if (!current!.steps.length) current!.steps.push({ title: "PLL skip!", detail: "Everything is already home. Lucky!", moves: [], kind: "auf" });
  }
}

/** Shortest cross on the bottom face (≤ 8 moves). */
export function optimalCrossFor(s: CubeState): string[] {
  const w = centerColor(s, "D");
  return optimalCross(crossEdges(s).map((e) => locateSticker(s, w, e)));
}
