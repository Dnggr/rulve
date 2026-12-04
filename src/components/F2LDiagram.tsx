import { COLOR_HEX, SLOTS, centerColor, locateSticker, type ColorId, type CubeState, type Vec3 } from "@/lib/cube/model";

/**
 * A small 3D-looking (isometric) picture of the top, front and right faces.
 * The corner + edge pair is drawn in full colour, the finished part of the
 * cube faintly, and the rest of the top layer in grey.
 */
const C30 = Math.cos(Math.PI / 6);
const project = ([x, y, z]: Vec3): [number, number] => [(x - z) * C30, (x + z) * 0.5 - y];

const VISIBLE = SLOTS.filter((s) => s.normal[1] === 1 || s.normal[2] === 1 || s.normal[0] === 1);

export default function F2LDiagram({
  state,
  pieces,
  size = 110,
  className,
}: {
  state: CubeState;
  /** pieces to show in colour; defaults to the front-right pair */
  pieces?: number[][];
  size?: number;
  className?: string;
}) {
  const d = centerColor(state, "D");
  const f = centerColor(state, "F");
  const r = centerColor(state, "R");
  const focus = pieces ?? [
    [d, f, r],
    [f, r],
  ];
  const lit = new Set(focus.flatMap((p) => p.map((c) => locateSticker(state, c, p))));

  const polys = VISIBLE.map((s) => {
    const n = s.normal;
    const c: Vec3 = [s.pos[0] + n[0] * 0.5, s.pos[1] + n[1] * 0.5, s.pos[2] + n[2] * 0.5];
    const axes = ([0, 1, 2] as const).filter((a) => n[a] === 0);
    const corner = (a: number, b: number): Vec3 => {
      const p: Vec3 = [...c];
      p[axes[0]] += a * 0.44;
      p[axes[1]] += b * 0.44;
      return p;
    };
    const pts = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)].map(project);
    const isCenter = s.pos.filter((v) => v !== 0).length === 1;
    const top = s.pos[1] === 1;
    let fill = COLOR_HEX[state[s.index] as ColorId];
    let opacity = 1;
    if (!lit.has(s.index) && !isCenter) {
      if (top) fill = "#2b3040";
      else opacity = 0.28;
    }
    return { key: s.index, pts, fill, opacity };
  });

  return (
    <svg viewBox="-2.75 -3.25 5.5 6.1" width={size} height={size} className={className} role="img" aria-label="Corner and edge pair diagram">
      {polys.map((p) => (
        <polygon
          key={p.key}
          points={p.pts.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(" ")}
          fill={p.fill}
          fillOpacity={p.opacity}
          stroke="#05060a"
          strokeWidth={0.07}
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
