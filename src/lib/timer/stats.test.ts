import { describe, expect, it } from "vitest";
import { averageOf, bestAverage, bestSingle, formatTime, inspectionPenalty, mean, type Penalty, type Solve } from "./stats";

const mk = (times: (number | "dnf")[], plus2: number[] = []): Solve[] =>
  times.map((t, i) => ({
    id: String(i),
    ms: t === "dnf" ? 10000 : t,
    penalty: (t === "dnf" ? "dnf" : plus2.includes(i) ? "+2" : "ok") as Penalty,
    scramble: "",
    at: i,
  }));

describe("timer stats", () => {
  it("average of 5 drops best and worst", () => {
    expect(averageOf(mk([10000, 12000, 11000, 9000, 20000]), 5)).toBe(11000);
  });
  it("one DNF counts as the worst, two make a DNF average", () => {
    expect(averageOf(mk([10000, 12000, "dnf", 9000, 11000]), 5)).toBe(11000);
    expect(averageOf(mk([10000, "dnf", "dnf", 9000, 11000]), 5)).toBe(Infinity);
  });
  it("+2 is added before sorting", () => {
    expect(averageOf(mk([10000, 10000, 10000, 10000, 10000], [0]), 5)).toBe(10000);
    // 9.00 +2 becomes 11.00, so it is no longer the best that gets dropped
    expect(averageOf(mk([10000, 10000, 10000, 9000, 11000], [3]), 5)).toBe((10000 + 10000 + 11000) / 3);
  });
  it("average of 12 drops one each side and needs 12 solves", () => {
    expect(averageOf(mk(Array(11).fill(10000)), 12)).toBeNull();
    expect(averageOf(mk([...Array(10).fill(10000), 1000, 99000]), 12)).toBe(10000);
  });
  it("uses only the latest solves; best average scans every window", () => {
    const s = mk([30000, 30000, 30000, 30000, 30000, 10000, 10000, 10000, 10000, 10000]);
    expect(averageOf(s, 5)).toBe(10000);
    expect(bestAverage(s, 5)).toBe(10000);
    expect(bestAverage(mk([10000, 10000, 10000, 10000, 10000, 30000, 30000]), 5)).toBe(10000);
  });
  it("best single, mean and formatting", () => {
    const s = mk([12340, "dnf", 9870]);
    expect(bestSingle(s)).toBe(9870);
    expect(mean(s)).toBe((12340 + 9870) / 2);
    expect(formatTime(9879)).toBe("9.87");
    expect(formatTime(62345)).toBe("1:02.34");
    expect(formatTime(Infinity)).toBe("DNF");
    expect(formatTime(null)).toBe("–");
  });
  it("inspection penalties", () => {
    expect(inspectionPenalty(14999)).toBe("ok");
    expect(inspectionPenalty(16000)).toBe("+2");
    expect(inspectionPenalty(17001)).toBe("dnf");
  });
});
