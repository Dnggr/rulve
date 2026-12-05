import { describe, expect, it } from "vitest";
import {
  DEFAULT_SCHEME,
  GREEN,
  MIRRORED_SCHEME,
  WHITE,
  YELLOW,
  applyMoves,
  invertAlg,
  isSolved,
  parseAlg,
  randomScramble,
  simplifyMoves,
  solvedState,
  statesEqual,
} from "./model";
import { validateCube } from "./validate";
import { solve, solveBeginner } from "./beginner";

// deterministic PRNG so failures are reproducible
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("moves", () => {
  const solved = solvedState();

  it("every move has the right order", () => {
    for (const m of ["R", "L", "U", "D", "F", "B", "M", "E", "S", "x", "y", "z", "r", "u"]) {
      expect(isSolved(applyMoves(solved, [m]))).toBe(m === "x" || m === "y" || m === "z");
      expect(statesEqual(applyMoves(solved, [m, m, m, m]), solved)).toBe(true);
      expect(statesEqual(applyMoves(solved, [m, m + "'"]), solved)).toBe(true);
      expect(statesEqual(applyMoves(solved, [m + "2"]), applyMoves(solved, [m, m]))).toBe(true);
    }
  });

  it("R turns the front up into the top face", () => {
    const s = applyMoves(solved, ["R"]);
    // U face right column (cells 2,5,8) now shows the front colour
    expect([s[2], s[5], s[8]]).toEqual([GREEN, GREEN, GREEN]);
  });

  it("U turns the front to the left", () => {
    const s = applyMoves(solved, ["U"]);
    // L face top row now shows the front colour
    expect([s[36], s[37], s[38]]).toEqual([GREEN, GREEN, GREEN]);
  });

  it("F turns the top into the right", () => {
    const s = applyMoves(solved, ["F"]);
    // R face left column (cells 0,3,6) shows yellow (top colour)
    expect([s[9], s[12], s[15]]).toEqual([YELLOW, YELLOW, YELLOW]);
  });

  it("known identities hold", () => {
    expect(statesEqual(applyMoves(solved, "R U R' U' ".repeat(6)), solved)).toBe(true);
    expect(statesEqual(applyMoves(solved, "R U ".repeat(105)), solved)).toBe(true);
    expect(statesEqual(applyMoves(solved, "R U ".repeat(35)), solved)).toBe(false);
    // r = R M'
    expect(statesEqual(applyMoves(solved, "r"), applyMoves(solved, "R M'"))).toBe(true);
    // y = U E' D'
    expect(statesEqual(applyMoves(solved, "y"), applyMoves(solved, "U E' D'"))).toBe(true);
  });

  it("inverse undoes a scramble", () => {
    const scr = randomScramble(30, mulberry32(1));
    expect(statesEqual(applyMoves(applyMoves(solved, scr), invertAlg(scr)), solved)).toBe(true);
  });

  it("simplifies move sequences", () => {
    expect(simplifyMoves(parseAlg("U U"))).toEqual(["U2"]);
    expect(simplifyMoves(parseAlg("U U'"))).toEqual([]);
    expect(simplifyMoves(parseAlg("U2 U"))).toEqual(["U'"]);
    expect(simplifyMoves(parseAlg("R' R' R'"))).toEqual(["R"]);
    expect(simplifyMoves(parseAlg("y y2"))).toEqual(["y'"]);
  });
});

describe("validation", () => {
  const solved = solvedState();

  it("accepts solved and scrambled cubes", () => {
    expect(validateCube(solved).ok).toBe(true);
    const rand = mulberry32(2);
    for (let i = 0; i < 200; i++) expect(validateCube(applyMoves(solved, randomScramble(25, rand))).ok).toBe(true);
    expect(validateCube(solvedState(MIRRORED_SCHEME)).ok).toBe(true);
  });

  it("rejects a wrong sticker count", () => {
    const s = solved.slice();
    s[0] = WHITE;
    const r = validateCube(s);
    expect(r.ok).toBe(false);
  });

  it("rejects a twisted corner", () => {
    const s = solved.slice();
    // URF corner: U9 (idx 8), R1 (idx 9), F3 (idx 20) -> rotate colours
    [s[8], s[9], s[20]] = [s[20], s[8], s[9]];
    const r = validateCube(s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues[0].message).toMatch(/twisted/);
  });

  it("rejects a flipped edge", () => {
    const s = solved.slice();
    // UF edge: U8 (idx 7) and F2 (idx 19)
    [s[7], s[19]] = [s[19], s[7]];
    const r = validateCube(s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues[0].message).toMatch(/flipped/);
  });

  it("rejects two swapped edges", () => {
    const s = solved.slice();
    // swap UF (7,19) and UR (5,10) pieces
    [s[7], s[5]] = [s[5], s[7]];
    [s[19], s[10]] = [s[10], s[19]];
    const r = validateCube(s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues[0].message).toMatch(/swapped/);
  });

  it("rejects impossible pieces", () => {
    const s = solved.slice();
    // make an edge yellow-white (opposite colours) by swapping stickers between edges
    [s[19], s[46]] = [s[46], s[19]]; // F top-middle <-> D top-middle (white)
    [s[7], s[46]] = [s[7], s[46]];
    const r = validateCube(s);
    expect(r.ok).toBe(false);
  });
});

describe("beginner solver", () => {
  it("leaves a solved cube alone", () => {
    const sol = solveBeginner(solvedState());
    expect(sol.moveCount).toBe(0);
  });

  it("solves 1500 random cubes, both colour schemes", () => {
    const rand = mulberry32(42);
    let maxMoves = 0;
    let total = 0;
    for (let i = 0; i < 1500; i++) {
      const scheme = i % 5 === 0 ? MIRRORED_SCHEME : DEFAULT_SCHEME;
      const start = applyMoves(solvedState(scheme), randomScramble(25, rand));
      const sol = solveBeginner(start);
      const allMoves = sol.stages.flatMap((st) => st.steps.flatMap((s) => s.moves));
      expect(isSolved(applyMoves(start, allMoves))).toBe(true);
      // white must stay on the bottom: only y rotations are allowed
      expect(allMoves.some((m) => /^[xz]/.test(m))).toBe(false);
      maxMoves = Math.max(maxMoves, sol.moveCount);
      total += sol.moveCount;
    }
    console.log(`avg moves ${(total / 1500).toFixed(1)}, max ${maxMoves}`);
  });

  it("each stage achieves its goal", () => {
    const rand = mulberry32(7);
    for (let i = 0; i < 100; i++) {
      let s = applyMoves(solvedState(), randomScramble(25, rand));
      const sol = solveBeginner(s);
      expect(sol.stages.map((x) => x.id)).toEqual([
        "cross",
        "corners",
        "middle",
        "yellow-cross",
        "yellow-edges",
        "corner-position",
        "corner-orient",
      ]);
      for (const st of sol.stages) {
        s = applyMoves(s, st.steps.flatMap((x) => x.moves));
        if (st.id === "corners") {
          // bottom face all white
          for (let k = 27; k < 36; k++) expect(s[k]).toBe(s[31]);
        }
      }
    }
  });
});

describe("intermediate solver (4-look last layer)", () => {
  it("solves 1500 random cubes with one algorithm per look", () => {
    const rand = mulberry32(99);
    const used = new Map<string, number>();
    let total = 0;
    for (let i = 0; i < 1500; i++) {
      const scheme = i % 5 === 0 ? MIRRORED_SCHEME : DEFAULT_SCHEME;
      const start = applyMoves(solvedState(scheme), randomScramble(25, rand));
      const sol = solve(start, "intermediate");
      expect(sol.method).toBe("intermediate");
      const all = sol.stages.flatMap((st) => st.steps.flatMap((s) => s.moves));
      expect(isSolved(applyMoves(start, all))).toBe(true);
      expect(sol.stages.map((x) => x.id)).toEqual(["cross", "corners", "middle", "oll-edges", "oll-corners", "pll-corners", "pll-edges"]);
      for (const st of sol.stages.slice(3)) {
        const algs = st.steps.filter((x) => x.kind === "algorithm");
        expect(algs.length).toBeLessThanOrEqual(st.id === "oll-edges" ? 2 : 1);
        for (const a of algs) used.set(a.algorithm!, (used.get(a.algorithm!) ?? 0) + 1);
      }
      total += sol.moveCount;
    }
    // every OLL/PLL algorithm shows up for some scramble
    for (const name of ["Line", "L-shape", "Sune", "Anti-Sune", "H (double headlights)", "Pi", "Headlights (U)", "T (chameleon)", "L (bowtie)", "T-perm", "Y-perm", "Ua-perm", "Ub-perm", "H-perm", "Z-perm"])
      expect(used.get(name) ?? 0, name).toBeGreaterThan(0);
    console.log(`intermediate avg moves ${(total / 1500).toFixed(1)}`);
  });
});

describe("invertMove spellings", () => {
  it("inverts every spelling the parser accepts", async () => {
    const { invertMove } = await import("./model");
    expect(invertMove("R2'")).toBe("R2");
    expect(invertMove("R3")).toBe("R");
    expect(invertMove("R’")).toBe("R");
    expect(invertMove("Rw")).toBe("r'");
    expect(invertMove("U'")).toBe("U");
  });
});
