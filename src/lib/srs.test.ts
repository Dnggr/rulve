import { describe, expect, it } from "vitest";
import { formatGap, isDue, review } from "./srs";
import { makeBackup, restoreBackup } from "./backup";
import { formatAverage } from "./timer/stats";
import { scrambledCube } from "./cube/scramble";
import { applyMoves, parseAlg, solvedState, statesEqual } from "./cube/model";

const DAY = 86_400_000;

describe("spaced repetition", () => {
  it("stretches the gap with each good review", () => {
    const t = 0;
    const a = review(undefined, "good", t);
    expect(a.due).toBe(DAY);
    const b = review(a, "good", a.due);
    expect(b.interval).toBe(4);
    const c = review(b, "good", b.due);
    expect(c.interval).toBe(10);
  });
  it("brings a forgotten card back in 10 minutes and resets it", () => {
    const b = review(review(undefined, "good", 0), "good", DAY);
    const f = review(b, "again", 5 * DAY);
    expect(f.due - 5 * DAY).toBe(10 * 60_000);
    expect(f.reps).toBe(0);
    expect(f.lapses).toBe(1);
    expect(f.ease).toBeLessThan(b.ease);
    expect(review(f, "good", f.due).interval).toBe(1);
  });
  it("knows when a card is due", () => {
    const c = review(undefined, "good", 0);
    expect(isDue(c, DAY - 1)).toBe(false);
    expect(isDue(c, DAY)).toBe(true);
    expect(isDue(undefined)).toBe(false);
  });
  it("formats gaps", () => {
    expect(formatGap(10 * 60_000)).toBe("10 min");
    expect(formatGap(DAY)).toBe("1 day");
    expect(formatGap(4 * DAY)).toBe("4 days");
    expect(formatGap(90 * DAY)).toBe("3 months");
  });
});

class MemStorage {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

describe("backup", () => {
  it("round-trips Rulve data and leaves other sites' keys alone", () => {
    const a = new MemStorage() as unknown as Storage;
    a.setItem("rulve:timer:v1", JSON.stringify({ sessions: [] }));
    a.setItem("rulve:algs:v1", JSON.stringify({ learned: ["sune"] }));
    a.setItem("other", "x");
    const text = JSON.stringify(makeBackup(a));
    const b = new MemStorage() as unknown as Storage;
    b.setItem("rulve:old", "{}");
    b.setItem("keep", "y");
    expect(restoreBackup(text, b)).toEqual({ ok: true, keys: 2 });
    expect(b.getItem("rulve:algs:v1")).toBe(JSON.stringify({ learned: ["sune"] }));
    expect(b.getItem("rulve:old")).toBeNull();
    expect(b.getItem("keep")).toBe("y");
    expect(b.getItem("other")).toBeNull();
  });
  it("rejects files that aren't backups without touching anything", () => {
    const b = new MemStorage() as unknown as Storage;
    b.setItem("rulve:timer:v1", "{}");
    expect(restoreBackup("hello", b).ok).toBe(false);
    expect(restoreBackup(JSON.stringify({ app: "other", data: {} }), b).ok).toBe(false);
    expect(restoreBackup(JSON.stringify({ app: "rulve", data: { "rulve:x": "{bad" } }), b).ok).toBe(false);
    expect(b.getItem("rulve:timer:v1")).toBe("{}");
  });
});

describe("timer averages", () => {
  it("rounds averages to the hundredth", () => {
    expect(formatAverage(10456.67)).toBe("10.46");
    expect(formatAverage(10454.9)).toBe("10.45");
    expect(formatAverage(Infinity)).toBe("DNF");
    expect(formatAverage(null)).toBe("–");
  });
});

describe("typed scramble", () => {
  it("builds the scrambled cube, accepting curly quotes", () => {
    const r = scrambledCube("R U’ F2 (D L')", false);
    expect(r.ok).toBe(true);
    if (r.ok) expect(statesEqual(r.state, applyMoves(solvedState(), parseAlg("R U' F2 D L'")))).toBe(true);
  });
  it("explains a bad move", () => {
    const r = scrambledCube("R Q U", false);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("Q");
    expect(scrambledCube("   ", false).ok).toBe(false);
  });
});
