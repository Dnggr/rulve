import { describe, expect, it } from "vitest";
import { ALGORITHMS, algsInGroup } from "./algorithms";
import { solve } from "./beginner";
import { ollShape } from "./cases";
import { F2L_TABLE } from "./f2l-table";
import {
  DEFAULT_SCHEME, MIRRORED_SCHEME, SLOTS, applyMoves, invertAlg, isSolved, parseAlg, randomScramble, slotAt, solvedState, type CubeState,
} from "./model";

const solved = solvedState();
const key = (s: CubeState) => Array.from(s).join("");
const caseOf = (m: string, base = solved) => applyMoves(base, invertAlg(parseAlg(m)));
const AUF = ["", "U", "U2", "U'"];
const F2L = SLOTS.filter((s) => s.pos[1] < 1).map((s) => s.index);
const LL = SLOTS.filter((s) => s.pos[1] === 1).map((s) => s.index);
const Y = solved[4];
const topYellow = (s: CubeState) => [0, 1, 2, 3, 4, 5, 6, 7, 8].every((i) => s[i] === Y);
const closure = (start: CubeState, gens: string[][]) => {
  const seen = new Map([[key(start), start]]);
  const q = [start];
  while (q.length) {
    const s = q.pop()!;
    for (const g of gens) {
      const t = applyMoves(s, g);
      if (seen.has(key(t))) continue;
      seen.set(key(t), t);
      q.push(t);
    }
  }
  return [...seen.values()];
};
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("full OLL", () => {
  const oll = algsInGroup("oll");
  it("has 57 algorithms that keep the first two layers", () => {
    expect(oll.length).toBe(57);
    for (const a of oll) expect(F2L.every((i) => caseOf(a.moves)[i] === solved[i]), a.name).toBe(true);
  });
  it("solves every one of the 216 top patterns with exactly one algorithm", { timeout: 60_000 }, () => {
    const pattern = new Uint8Array(solved);
    for (const i of LL) if (pattern[i] !== Y) pattern[i] = 6;
    const all = closure(pattern, [...oll.map((a) => parseAlg(a.moves)), ["U"]]);
    expect(all.length).toBe(216);
    for (const p of all) {
      if (topYellow(p)) continue;
      const solvers = oll.filter((a) => AUF.some((u) => topYellow(applyMoves(p, parseAlg(`${u} ${a.moves}`)))));
      expect(solvers.length).toBe(1);
    }
  });
  it("families match the shape on top", () => {
    const expected: Record<string, string> = { "Cross shapes": "cross", Dots: "dot", Lines: "line", "T shapes": "line", "C shapes": "line", "Big lightning bolts": "line", "Knight moves": "line" };
    for (const a of oll) {
      const { shape, corners } = ollShape(caseOf(a.moves));
      if (expected[a.family!]) expect(shape, a.name).toBe(expected[a.family!]);
      if (a.family === "Corners done") expect(corners, a.name).toBe(4);
    }
  });
});

describe("full PLL", () => {
  const pll = algsInGroup("pll");
  it("solves every one of the 288 top-layer arrangements with exactly one algorithm", { timeout: 60_000 }, () => {
    expect(pll.length).toBe(21);
    for (const a of pll) {
      const c = caseOf(a.moves);
      expect(F2L.every((i) => c[i] === solved[i]) && topYellow(c), a.name).toBe(true);
    }
    const all = closure(solved, [...pll.map((a) => parseAlg(a.moves)), ["U"]]);
    expect(all.length).toBe(288);
    for (const s of all) {
      if (AUF.some((u) => isSolved(applyMoves(s, parseAlg(u))))) continue;
      const solvers = pll.filter((a) => AUF.some((p) => AUF.some((q) => isSolved(applyMoves(s, parseAlg(`${p} ${a.moves} ${q}`))))));
      expect(solvers.length).toBe(1);
    }
  });
});

describe("F2L", () => {
  const D = [0, -1, 0] as [number, number, number];
  const homeC = slotAt([1, -1, 1], D);
  const homeE = slotAt([1, 0, 1], [0, 0, 1]);
  it("every table entry inserts the pair from exactly that position and breaks nothing else", () => {
    expect(F2L_TABLE.length).toBe(149);
    const pairSlots = SLOTS.filter((s) => (s.pos[0] === 1 && s.pos[2] === 1 && s.pos[1] < 1)).map((s) => s.index);
    for (const [c, e, m] of F2L_TABLE) {
      const st = caseOf(m);
      // the case: pair corner's bottom sticker at c, edge's front sticker at e
      const cornerNow = SLOTS.findIndex((_, i) => st[i] === solved[homeC] && SLOTS[i].pos.every((p) => p !== 0) && [solved[homeC], solved[slotAt([1, -1, 1], [0, 0, 1])], solved[slotAt([1, -1, 1], [1, 0, 0])]].every((col) => SLOTS.some((s2) => s2.pos.join() === SLOTS[i].pos.join() && st[s2.index] === col)));
      expect(cornerNow).toBe(c);
      expect(st[e]).toBe(solved[homeE]);
      for (const i of F2L) if (!pairSlots.includes(i)) expect(st[i]).toBe(solved[i]);
      expect(parseAlg(m).length).toBeLessThanOrEqual(11);
    }
  });
  it("has 41 distinct cases in the library", () => {
    const f2l = algsInGroup("f2l");
    expect(f2l.length).toBe(41);
    expect(new Set(f2l.map((a) => a.recognize)).size).toBe(41);
  });
});

describe("advanced solver (CFOP)", () => {
  it("solves 1500 random cubes: optimal cross, 4 pairs, one OLL, one PLL", { timeout: 120_000 }, () => {
    const rand = mulberry32(7);
    let total = 0;
    let crossMax = 0;
    for (let i = 0; i < 1500; i++) {
      const start = applyMoves(solvedState(i % 5 === 0 ? MIRRORED_SCHEME : DEFAULT_SCHEME), randomScramble(25, rand));
      const sol = solve(start, "advanced");
      const all = sol.stages.flatMap((st) => st.steps.flatMap((s) => s.moves));
      expect(isSolved(applyMoves(start, all))).toBe(true);
      expect(sol.stages.map((x) => x.id)).toEqual(["cross", "f2l", "oll", "pll"]);
      crossMax = Math.max(crossMax, sol.stages[0].steps[0].moves.length);
      expect(sol.stages[1].steps.filter((x) => x.title.startsWith("Pair")).length).toBeLessThanOrEqual(4);
      expect(sol.stages[2].steps.filter((x) => x.kind === "algorithm").length).toBeLessThanOrEqual(1);
      expect(sol.stages[3].steps.filter((x) => x.kind === "algorithm").length).toBeLessThanOrEqual(1);
      total += sol.moveCount;
    }
    expect(crossMax).toBeLessThanOrEqual(8);
    console.log(`advanced avg moves ${(total / 1500).toFixed(1)}, longest cross ${crossMax}`);
  });
});

void ALGORITHMS;
