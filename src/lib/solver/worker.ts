/// <reference lib="webworker" />
/**
 * Runs the two-phase solver off the main thread. The first request also
 * builds the lookup tables (about a second), so the UI calls `warm` early.
 */
import { buildTables, randomCubie, scrambleTo, solveTwoPhase, toFacelets } from "./twophase";

export type SolverRequest =
  | { id: number; type: "warm" }
  | { id: number; type: "solve"; state: number[]; timeLimit?: number }
  | { id: number; type: "scramble" }
  | { id: number; type: "scrambleTo"; state: number[] };

export type SolverResponse = { id: number; moves: string[] } | { id: number; error: string };

self.onmessage = (e: MessageEvent<SolverRequest>) => {
  const req = e.data;
  try {
    let moves: string[] = [];
    if (req.type === "warm") buildTables();
    else if (req.type === "solve") moves = solveTwoPhase(Uint8Array.from(req.state), { target: 20, timeLimit: req.timeLimit ?? 1500 });
    else if (req.type === "scramble") {
      // retry the (astronomically unlikely) case of an almost-solved random state
      do moves = scrambleTo(toFacelets(randomCubie()), { target: 21, timeLimit: 300 });
      while (moves.length < 15);
    } else if (req.type === "scrambleTo") moves = scrambleTo(Uint8Array.from(req.state), { target: 20, timeLimit: 500 });
    (self as unknown as Worker).postMessage({ id: req.id, moves } satisfies SolverResponse);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: req.id, error: String(err) } satisfies SolverResponse);
  }
};
