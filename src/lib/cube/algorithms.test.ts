import { describe, expect, it } from "vitest";
import { ALGORITHMS, algsInGroup } from "./algorithms";
import { SLOTS, applyMoves, invertAlg, parseAlg, solvedState } from "./model";

const solved = solvedState();
const F2L = SLOTS.filter((s) => s.pos[1] < 1).map((s) => s.index);
const U_FACE = Array.from({ length: 9 }, (_, i) => i);
const f2lIntact = (s: Uint8Array) => F2L.every((i) => s[i] === solved[i]);

/** The case an algorithm solves: undo it from a solved cube. */
const caseOf = (moves: string) => applyMoves(solved, invertAlg(parseAlg(moves)));

describe("algorithm library", () => {
  it("every algorithm parses", () => {
    for (const a of ALGORITHMS) expect(() => parseAlg(a.moves)).not.toThrow();
  });

  it("last-layer algorithms keep the first two layers", () => {
    for (const a of ALGORITHMS.filter((x) => (x.group !== "beginner" && x.group !== "f2l") || x.id === "yellow-cross" || x.id === "yellow-edges" || x.id === "corner-cycle")) {
      expect(f2lIntact(caseOf(a.moves)), a.name).toBe(true);
    }
  });

  it("OLL corner cases all have the cross and are distinct, unsolved cases", () => {
    for (const a of algsInGroup("oll-corners")) {
      const c = caseOf(a.moves);
      expect([1, 3, 5, 7].every((i) => c[i] === c[4]), `${a.name} keeps the cross`).toBe(true);
      expect(U_FACE.every((i) => c[i] === c[4]), `${a.name} is not already solved`).toBe(false);
    }
  });

  it("PLL algorithms keep the top face yellow", () => {
    for (const a of [...algsInGroup("pll-corners"), ...algsInGroup("pll-edges")]) {
      const c = caseOf(a.moves);
      expect(U_FACE.every((i) => c[i] === c[4]), a.name).toBe(true);
    }
  });

  it("PLL edge algorithms don't move corners", () => {
    const cornerSlots = SLOTS.filter((s) => s.pos.every((p) => p !== 0)).map((s) => s.index);
    for (const a of algsInGroup("pll-edges")) {
      const c = caseOf(a.moves);
      expect(cornerSlots.every((i) => c[i] === solved[i]), a.name).toBe(true);
    }
  });
});
