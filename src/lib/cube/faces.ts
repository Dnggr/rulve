import { SIBLINGS, SLOTS, faceIndex, type Face } from "./model";

/** The order faces are entered / scanned in: around the sides, then top and bottom. */
export const FACE_ORDER: Face[] = ["F", "R", "B", "L", "U", "D"];

export const FACE_LABEL: Record<Face, string> = { F: "Front", R: "Right", B: "Back", L: "Left", U: "Top", D: "Bottom" };

/** Which face sits above / below / left / right of a face as it is shown (and scanned). */
export function neighbours(face: Face) {
  const f = faceIndex(face) * 9;
  const n = (cell: number) => SLOTS[SIBLINGS[f + cell][0]].face;
  return { top: n(1), bottom: n(7), left: n(3), right: n(5) };
}
