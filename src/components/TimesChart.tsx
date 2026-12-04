"use client";

import { useState } from "react";
import { averageOf, formatTime, result, type Solve } from "@/lib/timer/stats";

// validated (dataviz validator, dark surface #0f1117): single solves / average of 5
const SOLVE_COLOR = "#5b8def";
const AVG_COLOR = "#e2760f";

/** Progress over the last solves: each solve as a dot, the running average of 5 as a line. */
export default function TimesChart({ solves }: { solves: Solve[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const data = solves.slice(-50);
  if (data.length < 2) return <p className="text-xs text-muted py-6 text-center">Do a couple of solves to see your progress here.</p>;

  const offset = solves.length - data.length;
  const ao5 = data.map((_, i) => averageOf(solves.slice(0, offset + i + 1), 5));
  const finite = [...data.map(result), ...ao5.map((a) => a ?? Infinity)].filter((t) => t !== Infinity);
  const max = Math.max(...finite) * 1.08;
  const min = Math.max(0, Math.min(...finite) * 0.9);
  const W = 320;
  const H = 140;
  const pad = { l: 34, r: 8, t: 8, b: 16 };
  const x = (i: number) => pad.l + (i / Math.max(1, data.length - 1)) * (W - pad.l - pad.r);
  const y = (ms: number) => pad.t + (1 - (ms - min) / (max - min || 1)) * (H - pad.t - pad.b);
  const ticks = [min, (min + max) / 2, max];
  const line = ao5
    .map((a, i) => (a === null || a === Infinity ? null : `${x(i).toFixed(1)},${y(a).toFixed(1)}`))
    .reduce<string[][]>((acc, p) => {
      if (p === null) acc.push([]);
      else acc[acc.length - 1].push(p);
      return acc;
    }, [[]])
    .filter((seg) => seg.length > 1);

  return (
    <div>
      <div className="flex items-center gap-4 text-[11px] text-muted mb-1">
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ background: SOLVE_COLOR }} /> Each solve
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 rounded-full" style={{ background: AVG_COLOR }} /> Average of 5
        </span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Solve times over your last solves" onPointerLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="white" strokeOpacity={0.07} />
              <text x={pad.l - 4} y={y(t) + 3} textAnchor="end" fontSize={8} fill="currentColor" className="text-muted">
                {formatTime(t)}
              </text>
            </g>
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="white" strokeOpacity={0.25} />}
          {line.map((seg, i) => (
            <polyline key={i} points={seg.join(" ")} fill="none" stroke={AVG_COLOR} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {data.map((s, i) =>
            result(s) === Infinity ? (
              <text key={s.id} x={x(i)} y={pad.t + 6} textAnchor="middle" fontSize={7} fill="currentColor" className="text-muted">
                ×
              </text>
            ) : (
              <circle key={s.id} cx={x(i)} cy={y(result(s))} r={hover === i ? 4.5 : 3} fill={SOLVE_COLOR} stroke="#0f1117" strokeWidth={1.5} />
            ),
          )}
          {/* wide invisible hit areas for hovering */}
          {data.map((s, i) => (
            <rect
              key={`h${s.id}`}
              x={x(i) - (W - pad.l - pad.r) / data.length / 2}
              y={0}
              width={(W - pad.l - pad.r) / data.length}
              height={H}
              fill="transparent"
              onPointerEnter={() => setHover(i)}
              onPointerDown={() => setHover(i)}
            />
          ))}
        </svg>
        {hover !== null && (
          <div
            className="absolute top-0 pointer-events-none rounded-lg bg-black/85 ring-1 ring-white/15 px-2 py-1 text-[11px] font-mono whitespace-nowrap"
            style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${x(hover) > W / 2 ? "-105%" : "5%"})` }}
          >
            <div>Solve {offset + hover + 1}: {formatTime(result(data[hover]))}</div>
            <div className="text-muted">ao5: {formatTime(ao5[hover])}</div>
          </div>
        )}
      </div>
    </div>
  );
}
