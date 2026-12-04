import { describe, expect, it } from "vitest";
import {
  BLUE,
  GREEN,
  MIRRORED_SCHEME,
  ORANGE,
  RED,
  WHITE,
  YELLOW,
  applyMoves,
  randomScramble,
  solvedState,
  statesEqual,
} from "../cube/model";
import { classifyCube, hungarian } from "./classify";
import { guessColor, sampleCells, type RGB } from "./color";

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Roughly what a phone camera reports for each sticker colour in daylight. */
const CAMERA: Record<number, RGB> = {
  [WHITE]: [205, 208, 212],
  [YELLOW]: [215, 200, 45],
  [GREEN]: [35, 160, 85],
  [BLUE]: [30, 85, 185],
  [RED]: [185, 30, 45],
  [ORANGE]: [235, 110, 35],
};

function simulateCamera(state: Uint8Array, rand: () => number, harsh = false): RGB[] {
  const out: RGB[] = [];
  for (let f = 0; f < 6; f++) {
    // each face is captured separately: its own exposure and white balance
    const gain = harsh ? 0.5 + rand() * 0.7 : 0.7 + rand() * 0.45;
    const wr = 0.9 + rand() * (harsh ? 0.25 : 0.15);
    const wb = 0.9 + rand() * (harsh ? 0.2 : 0.15);
    for (let i = 0; i < 9; i++) {
      const base = CAMERA[state[f * 9 + i]];
      const noise = () => (rand() - 0.5) * (harsh ? 30 : 18);
      out.push([
        Math.max(0, Math.min(255, base[0] * gain * wr + noise())),
        Math.max(0, Math.min(255, base[1] * gain + noise())),
        Math.max(0, Math.min(255, base[2] * gain * wb + noise())),
      ]);
    }
  }
  return out;
}

describe("hungarian", () => {
  it("finds the optimal matching", () => {
    const cost = [
      [4, 1, 3],
      [2, 0, 5],
      [3, 2, 2],
    ];
    const a = hungarian(cost);
    expect(a.reduce((s, c, r) => s + cost[r][c], 0)).toBe(5);
    expect(new Set(a).size).toBe(3);
  });
});

describe("colour sampling", () => {
  it("takes the median of each cell, ignoring glare", () => {
    const size = 90;
    const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const cell = Math.floor(y / 30) * 3 + Math.floor(x / 30);
        const glare = x % 30 === 15 && y % 30 < 20; // a thin bright streak
        const i = (y * size + x) * 4;
        data[i] = glare ? 255 : cell * 20;
        data[i + 1] = glare ? 255 : 100;
        data[i + 2] = glare ? 255 : 50;
      }
    const cells = sampleCells(data, size);
    cells.forEach((c, k) => expect(c).toEqual([k * 20, 100, 50]));
  });

  it("live guess gets the clean camera colours right", () => {
    for (const [id, rgb] of Object.entries(CAMERA)) expect(guessColor(rgb)).toBe(Number(id));
  });
});

describe("classifyCube", () => {
  it("reads 300 simulated scans exactly", () => {
    const rand = rng(11);
    let exact = 0;
    for (let n = 0; n < 300; n++) {
      const cube = applyMoves(solvedState(), randomScramble(25, rand));
      const r = classifyCube(simulateCamera(cube, rand));
      if (statesEqual(r.state, cube)) exact++;
      expect(r.valid).toBe(true);
    }
    expect(exact).toBe(300);
  });

  it("mostly recovers scans in harsh, uneven lighting", () => {
    const rand = rng(5);
    let exact = 0;
    let wrongStickers = 0;
    for (let n = 0; n < 300; n++) {
      const cube = applyMoves(solvedState(), randomScramble(25, rand));
      const r = classifyCube(simulateCamera(cube, rand, true));
      if (statesEqual(r.state, cube)) exact++;
      for (let i = 0; i < 54; i++) if (r.state[i] !== cube[i]) {
        wrongStickers++;
        // any mistake should be flagged for the user to check
        expect(r.uncertain.includes(i) || !r.valid).toBe(true);
      }
    }
    console.log(`harsh lighting: ${exact}/300 exact, ${wrongStickers} wrong stickers`);
    expect(exact).toBeGreaterThan(280);
  });

  it("detects a cube with red on the right", () => {
    const rand = rng(3);
    const cube = applyMoves(solvedState(MIRRORED_SCHEME), randomScramble(25, rand));
    const r = classifyCube(simulateCamera(cube, rand), false);
    expect(r.mirrored).toBe(true);
    expect(statesEqual(r.state, cube)).toBe(true);
  });
});
