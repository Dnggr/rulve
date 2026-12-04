/**
 * Turns a ~20-move computer solution into steps for the player, explained
 * the way you'd tell a 10-year-old.
 */
import { phase1Length } from "../solver/twophase";
import type { Solution, SolveStep } from "./beginner";
import type { CubeState } from "./model";

const chunk = (moves: string[], size: number) => {
  const n = Math.ceil(moves.length / size);
  const per = Math.ceil(moves.length / Math.max(1, n));
  return Array.from({ length: n }, (_, i) => moves.slice(i * per, (i + 1) * per)).filter((c) => c.length);
};

export function masterSolution(start: CubeState, moves: string[], cfopMoves: number): Solution {
  const k = phase1Length(start, moves);
  const steps: SolveStep[] = [];
  const p1 = chunk(moves.slice(0, k), 7);
  const p2 = chunk(moves.slice(k), 7);
  p1.forEach((m, i) =>
    steps.push({
      title: `Part 1 · Tidy up${p1.length > 1 ? ` (${i + 1}/${p1.length})` : ""}`,
      detail:
        i === p1.length - 1
          ? "After this, every corner has its yellow or white sticker on the top or bottom, every edge is flipped the right way, and the four middle edges are back in the middle layer. It still looks messy, and that's normal!"
          : "The computer is getting every piece to face the right way. Don't expect it to look solved yet.",
      moves: m,
      kind: "intuitive",
    }),
  );
  p2.forEach((m, i) =>
    steps.push({
      title: `Part 2 · Finish${p2.length > 1 ? ` (${i + 1}/${p2.length})` : ""}`,
      detail:
        "Now only top and bottom turns and double turns (like R2) are used. Those moves can never undo the tidying from part 1, so the cube just falls into place.",
      moves: m,
      kind: "intuitive",
    }),
  );
  if (!steps.length) steps.push({ title: "Already solved", detail: "Nothing to do!", moves: [], kind: "auf" });

  return {
    method: "master",
    moveCount: moves.length,
    stages: [
      {
        id: "shortest",
        name: "Shortest solution",
        goal: `Solved in ${moves.length} moves. Your Advanced (CFOP) method needs ${cfopMoves} for this cube.`,
        tip: "No person can find solutions like this just by looking, but a computer can: it tried millions of move sequences in about a second. It works in two parts. First it tidies the cube so every piece faces the right way (it still looks scrambled!). Then it finishes using only top and bottom turns plus double turns. Fun fact: every scrambled cube can be solved in 20 moves or fewer. Mathematicians call that number God's Number.",
        steps,
      },
    ],
  };
}
