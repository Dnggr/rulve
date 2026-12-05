/** Promise wrapper around the solver web worker (one shared worker per tab). */
import type { CubeState } from "../cube/model";
import type { SolverRequest, SolverResponse } from "./worker";

type Pending = { resolve: (m: string[]) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> };
/** generous: the first request also builds the lookup tables, which takes a while on slow phones */
const TIMEOUT_MS = 60_000;
let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<SolverResponse>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    clearTimeout(p.timer);
    pending.delete(e.data.id);
    if ("error" in e.data) p.reject(new Error(e.data.error));
    else p.resolve(e.data.moves);
  };
  // the worker failed to load or crashed (e.g. out of memory): fail every request so callers can fall back
  const fail = () => {
    worker?.terminate();
    worker = null;
    for (const p of pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error("The solver stopped working"));
    }
    pending.clear();
  };
  worker.onerror = fail;
  worker.onmessageerror = fail;
  return worker;
}

type Body = SolverRequest extends infer R ? (R extends { id: number } ? Omit<R, "id"> : never) : never;
function ask(body: Body): Promise<string[]> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error("The solver took too long"));
    }, TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    try {
      getWorker().postMessage({ ...body, id });
    } catch (e) {
      clearTimeout(timer);
      pending.delete(id);
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

/** Start building the solver tables in the background. */
export const warmSolver = () => ask({ type: "warm" }).catch(() => {});
/** ~20-move solution. */
export const solveShortest = (s: CubeState, timeLimit?: number) => ask({ type: "solve", state: Array.from(s), timeLimit });
/** Official-style random-state scramble. */
export const randomScrambleRS = () => ask({ type: "scramble" });
/** Face-turn scramble that produces exactly this cube (used to set up practice cases). */
export const scrambleFor = (s: CubeState) => ask({ type: "scrambleTo", state: Array.from(s) });
