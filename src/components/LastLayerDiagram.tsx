import { COLOR_HEX, type ColorId, type CubeState } from "@/lib/cube/model";

/**
 * Top-down view of the last layer, the way OLL / PLL cases are drawn:
 * the 3×3 top face plus the top row of each side as thin strips
 * (back at the top, front at the bottom).
 *
 * "oll" shows only where the top colour is; "pll" shows real colours.
 */
const BACK = [47, 46, 45];
const LEFT = [36, 37, 38];
const RIGHT = [11, 10, 9];
const FRONT = [18, 19, 20];

export default function LastLayerDiagram({
  state,
  mode,
  size = 120,
  className,
}: {
  state: CubeState;
  mode: "oll" | "pll";
  size?: number;
  className?: string;
}) {
  const top = state[4];
  const fill = (slot: number) =>
    mode === "pll" ? COLOR_HEX[state[slot] as ColorId] : state[slot] === top ? COLOR_HEX[top as ColorId] : "#2b3040";

  const c = 22; // cell
  const t = 7; // strip thickness
  const g = 3; // gap
  const o = t + g; // offset of the top face
  const total = o * 2 + c * 3;
  const strip = (slots: number[], horizontal: boolean, fixed: number) =>
    slots.map((slot, i) => (
      <rect
        key={slot}
        x={horizontal ? o + i * c + 2 : fixed}
        y={horizontal ? fixed : o + i * c + 2}
        width={horizontal ? c - 4 : t}
        height={horizontal ? t : c - 4}
        rx={2}
        fill={fill(slot)}
      />
    ));

  return (
    <svg viewBox={`0 0 ${total} ${total}`} width={size} height={size} className={className} role="img" aria-label={`${mode.toUpperCase()} case diagram`}>
      <rect x={o - 1} y={o - 1} width={c * 3 + 2} height={c * 3 + 2} rx={5} fill="#05060a" />
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={o + (i % 3) * c + 1.5} y={o + Math.floor(i / 3) * c + 1.5} width={c - 3} height={c - 3} rx={3} fill={fill(i)} />
      ))}
      {strip(BACK, true, 0)}
      {strip(FRONT, true, o + c * 3 + g)}
      {strip(LEFT, false, 0)}
      {strip(RIGHT, false, o + c * 3 + g)}
    </svg>
  );
}
