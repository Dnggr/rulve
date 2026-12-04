import { describe, expect, it } from "vitest";
import { MIRRORED_SCHEME, applyMoves, isSolved, parseAlg, randomScramble, solvedState, statesEqual } from "../cube/model";
import { MOVE_CUBES, MOVE_NAMES, buildTables, multiply, randomCubie, scrambleTo, solveTwoPhase, toCubie, toFacelets } from "./twophase";

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("cubie model", () => {
  it("agrees with the sticker model for every move", () => {
    const rand = mulberry32(1);
    for (let i = 0; i < 200; i++) {
      const s = applyMoves(solvedState(), randomScramble(20, rand));
      const c = toCubie(s);
      expect(statesEqual(toFacelets(c), s)).toBe(true);
      MOVE_NAMES.forEach((m, k) => expect(statesEqual(toFacelets(multiply(c, MOVE_CUBES[k])), applyMoves(s, [m]))).toBe(true));
    }
  });
});

describe("two-phase solver", () => {
  it("builds its tables", { timeout: 60_000 }, () => {
    const t0 = Date.now();
    buildTables();
    console.log(`tables built in ${Date.now() - t0} ms`);
  });

  it("solves 500 random cubes in about 20 moves", { timeout: 300_000 }, () => {
    const rand = mulberry32(2);
    let total = 0;
    let worst = 0;
    let slowest = 0;
    for (let i = 0; i < 500; i++) {
      const start = applyMoves(solvedState(i % 4 === 0 ? MIRRORED_SCHEME : undefined), randomScramble(30, rand));
      const t0 = Date.now();
      const sol = solveTwoPhase(start, { target: 20, timeLimit: 1000 });
      slowest = Math.max(slowest, Date.now() - t0);
      expect(isSolved(applyMoves(start, sol))).toBe(true);
      total += sol.length;
      worst = Math.max(worst, sol.length);
    }
    console.log(`two-phase avg ${(total / 500).toFixed(2)} moves, longest ${worst}, slowest ${slowest} ms`);
    expect(worst).toBeLessThanOrEqual(22);
  });

  it("leaves a solved cube alone and solves short scrambles", () => {
    expect(solveTwoPhase(solvedState())).toEqual([]);
    expect(isSolved(applyMoves(applyMoves(solvedState(), parseAlg("R U F'")), solveTwoPhase(applyMoves(solvedState(), parseAlg("R U F'")))))).toBe(true);
  });

  it("makes random-state scrambles that really produce the state", { timeout: 60_000 }, () => {
    const rand = mulberry32(3);
    for (let i = 0; i < 50; i++) {
      const target = toFacelets(randomCubie(rand));
      const sc = scrambleTo(target);
      expect(statesEqual(applyMoves(solvedState(), sc), target)).toBe(true);
    }
  });
});

import { optimalCrossFor } from "../cube/beginner";
import { masterSolution } from "../cube/master";
import { centerColor, locateSticker } from "../cube/model";
import { phase1Length } from "./twophase";

describe("master steps", () => {
  it("split into a tidy-up part and a finish part that only uses U, D and half turns", { timeout: 60_000 }, () => {
    const rand = mulberry32(4);
    for (let i = 0; i < 40; i++) {
      const start = applyMoves(solvedState(), randomScramble(25, rand));
      const moves = solveTwoPhase(start);
      const k = phase1Length(start, moves);
      expect(moves.slice(k).every((m) => /^(U|D)/.test(m) || m.endsWith("2"))).toBe(true);
      const sol = masterSolution(start, moves, 60);
      expect(sol.stages[0].steps.flatMap((s) => s.moves)).toEqual(moves);
      expect(sol.moveCount).toBe(moves.length);
    }
  });
});

describe("cross on any colour", () => {
  it("whole-cube turn + moves builds that colour's cross on the bottom", () => {
    const rand = mulberry32(5);
    const TO_BOTTOM = ["", "x2", "x'", "x", "z", "z'"];
    for (let i = 0; i < 100; i++) {
      const s = applyMoves(solvedState(), randomScramble(25, rand));
      for (const rot of TO_BOTTOM) {
        const held = rot ? applyMoves(s, parseAlg(rot)) : s;
        const moves = optimalCrossFor(held);
        expect(moves.length).toBeLessThanOrEqual(8);
        const after = applyMoves(held, moves);
        const w = centerColor(after, "D");
        for (const f of ["F", "R", "B", "L"] as const) {
          const edge = [w, centerColor(after, f)];
          // the bottom colour sits on the bottom face, the side colour under its centre
          const slot = locateSticker(after, w, edge);
          expect(slot >= 27 && slot < 36).toBe(true);
          const side = locateSticker(after, edge[1], edge);
          expect(after[side]).toBe(centerColor(after, f));
          expect(Math.floor(side / 9)).toBe(["U", "R", "F", "D", "L", "B"].indexOf(f));
        }
      }
    }
  });
});
