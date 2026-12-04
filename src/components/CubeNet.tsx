import { COLOR_HEX, SIBLINGS, SLOTS, faceIndex, type ColorId, type CubeState, type Face } from "@/lib/cube/model";

/** Where each face goes in the unfolded net (column, row in face units) and which face is drawn above it. */
const LAYOUT: { face: Face; x: number; y: number; top: Face }[] = [
  { face: "U", x: 1, y: 0, top: "B" },
  { face: "L", x: 0, y: 1, top: "U" },
  { face: "F", x: 1, y: 1, top: "U" },
  { face: "R", x: 2, y: 1, top: "U" },
  { face: "B", x: 3, y: 1, top: "U" },
  { face: "D", x: 1, y: 2, top: "F" },
];

/** Cell order of a face, turned so that `top` is above it. */
function faceCells(face: Face, top: Face): number[] {
  const base = faceIndex(face) * 9;
  let grid = [...Array(9).keys()];
  for (let r = 0; r < 4; r++) {
    if (SLOTS[SIBLINGS[base + grid[1]][0]].face === top) break;
    // rotate the 3×3 grid a quarter turn
    grid = [6, 3, 0, 7, 4, 1, 8, 5, 2].map((i) => grid[i]);
  }
  return grid.map((c) => base + c);
}

/** A flat, unfolded picture of the whole cube (to check a scramble). */
export default function CubeNet({ state, size = 160, className }: { state: CubeState; size?: number; className?: string }) {
  const c = 10;
  return (
    <svg viewBox={`0 0 ${c * 12 + 6} ${c * 9 + 4}`} width={size} height={(size * (c * 9 + 4)) / (c * 12 + 6)} className={className} role="img" aria-label="Scrambled cube, unfolded">
      {LAYOUT.map(({ face, x, y, top }) =>
        faceCells(face, top).map((slot, i) => (
          <rect
            key={slot}
            x={x * (c * 3 + 2) + (i % 3) * c}
            y={y * (c * 3 + 1) + Math.floor(i / 3) * c}
            width={c - 1}
            height={c - 1}
            rx={1.5}
            fill={COLOR_HEX[state[slot] as ColorId]}
          />
        )),
      )}
    </svg>
  );
}
