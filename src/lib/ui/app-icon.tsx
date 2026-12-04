import { ImageResponse } from "next/og";

const COLORS = ["#ffd60a", "#ff7a1a", "#00a651", "#d6213b", "#f4f6fb", "#1d5fd1", "#00a651", "#ffd60a", "#ff7a1a"];

/** The Rulve mark (a 3×3 face) as a PNG of the given size. */
export function appIcon(px: number) {
  const pad = Math.round(px * 0.16);
  const gap = Math.round(px * 0.035);
  const cell = Math.floor((px - pad * 2 - gap * 2) / 3);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexWrap: "wrap", gap, padding: pad, background: "#06080e", alignContent: "flex-start" }}>
        {COLORS.map((c, i) => (
          <div key={i} style={{ width: cell, height: cell, borderRadius: Math.round(cell * 0.22), background: c }} />
        ))}
      </div>
    ),
    { width: px, height: px },
  );
}
