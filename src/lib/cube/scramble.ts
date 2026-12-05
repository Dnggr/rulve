import { DEFAULT_SCHEME, MIRRORED_SCHEME, applyMoves, parseAlg, solvedState, type CubeState } from "./model";

/** The cube you get by doing `text` on a solved cube (yellow top, green front). */
export function scrambledCube(text: string, mirrored: boolean): { ok: true; state: CubeState; moves: number } | { ok: false; error: string } {
  let moves: string[];
  try {
    moves = parseAlg(text.replace(/[’‘`´]/g, "'"));
  } catch (e) {
    const bad = /"(.+)"/.exec((e as Error).message)?.[1];
    return { ok: false, error: bad ? `“${bad}” isn't a move. Use letters like R U F' D2.` : "That doesn't look like a scramble." };
  }
  if (!moves.length) return { ok: false, error: "Type some moves first, like R U R' U'." };
  return { ok: true, state: applyMoves(solvedState(mirrored ? MIRRORED_SCHEME : DEFAULT_SCHEME), moves), moves: moves.length };
}
