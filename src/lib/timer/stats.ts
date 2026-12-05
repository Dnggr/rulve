/**
 * Speedcubing statistics, following the competition (WCA) rules:
 * an "average of N" drops the best and worst 5% (at least one each side),
 * a DNF counts as the worst result, and too many DNFs make the average a DNF.
 */
export type Penalty = "ok" | "+2" | "dnf";

export interface Solve {
  id: string;
  ms: number;
  penalty: Penalty;
  scramble: string;
  at: number;
}

/** Result in ms, with +2 added; DNF is Infinity. */
export const result = (s: Solve) => (s.penalty === "dnf" ? Infinity : s.ms + (s.penalty === "+2" ? 2000 : 0));

/** Average of the last `n` solves (newest last), or null if there aren't enough. */
export function averageOf(solves: Solve[], n: number): number | null {
  if (solves.length < n) return null;
  const times = solves.slice(-n).map(result).sort((a, b) => a - b);
  const trim = n >= 5 ? Math.ceil(n * 0.05) : 0;
  const kept = times.slice(trim, n - trim);
  if (kept.some((t) => t === Infinity)) return Infinity;
  return kept.reduce((a, b) => a + b, 0) / kept.length;
}

/** Best average of `n` consecutive solves. */
export function bestAverage(solves: Solve[], n: number): number | null {
  let best: number | null = null;
  for (let i = n; i <= solves.length; i++) {
    const a = averageOf(solves.slice(0, i), n);
    if (a !== null && (best === null || a < best)) best = a;
  }
  return best;
}

export function bestSingle(solves: Solve[]): number | null {
  const r = solves.map(result).filter((t) => t !== Infinity);
  return r.length ? Math.min(...r) : null;
}

/** Plain mean of all finished solves. */
export function mean(solves: Solve[]): number | null {
  const r = solves.map(result).filter((t) => t !== Infinity);
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : null;
}

/** "9.87", "1:02.34", "DNF" — truncated to hundredths like competition timers. */
export function formatTime(ms: number | null): string {
  if (ms === null) return "–";
  if (ms === Infinity) return "DNF";
  const cs = Math.floor(ms / 10);
  const min = Math.floor(cs / 6000);
  const sec = ((cs % 6000) / 100).toFixed(2);
  return min ? `${min}:${sec.padStart(5, "0")}` : sec;
}

/** Averages and means are rounded to the hundredth (singles are truncated). */
export function formatAverage(ms: number | null): string {
  if (ms === null || ms === Infinity) return formatTime(ms);
  return formatTime(Math.round(ms / 10) * 10);
}

export const formatSolve = (s: Solve) =>
  s.penalty === "dnf" ? `DNF(${formatTime(s.ms)})` : s.penalty === "+2" ? `${formatTime(s.ms + 2000)}+` : formatTime(s.ms);

/** Penalty from inspection time (15 s allowed, +2 up to 17 s, then DNF). */
export function inspectionPenalty(ms: number): Penalty {
  return ms > 17000 ? "dnf" : ms > 15000 ? "+2" : "ok";
}
