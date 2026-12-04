/** Promise wrapper around the solver web worker (one shared worker per tab). */
import type { CubeState } from "../cube/model";
import type { SolverRequest, SolverResponse } from "./worker";

type Pending = { resolve: (m: string[]) => void; reject: (e: Error) => void };
let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<SolverResponse>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    if ("error" in e.data) p.reject(new Error(e.data.error));
    else p.resolve(e.data.moves);
  };
  return worker;
}

type Body = SolverRequest extends infer R ? (R extends { id: number } ? Omit<R, "id"> : never) : never;
function ask(body: Body): Promise<string[]> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ ...body, id });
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
