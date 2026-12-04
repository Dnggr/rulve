"use client";

import { useEffect, useRef, useState } from "react";
import CubeView, { type CubeViewHandle } from "./CubeView";
import { invertAlg, randomScramble, solvedState } from "@/lib/cube/model";
import { describeMove } from "@/lib/cube/notation";

const SOLVED = solvedState();

/** Landing-page cube: scrambles itself, then solves, forever, showing each move like the real player does. */
export default function HeroCube() {
  const cube = useRef<CubeViewHandle>(null);
  const [state] = useState(SOLVED);
  const [now, setNow] = useState<{ phase: "scrambling" | "solving" | "solved"; move?: string; left?: number }>({ phase: "solved" });

  useEffect(() => {
    let alive = true;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      await wait(900);
      while (alive) {
        const scr = randomScramble(14);
        for (const m of scr) {
          if (!alive) return;
          setNow({ phase: "scrambling", move: m });
          await cube.current?.animate(m, 200);
        }
        await wait(900);
        const sol = invertAlg(scr);
        for (let i = 0; i < sol.length; i++) {
          if (!alive) return;
          setNow({ phase: "solving", move: sol[i], left: sol.length - i });
          await cube.current?.animate(sol[i], 420);
        }
        if (!alive) return;
        setNow({ phase: "solved" });
        await wait(2400);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="relative w-full h-full">
      <CubeView ref={cube} state={state} autoRotate className="w-full h-full" />
      <div className="absolute left-1/2 -translate-x-1/2 bottom-0 glass rounded-2xl pl-3 pr-4 py-2 flex items-center gap-3 min-w-[230px]" aria-hidden>
        <span
          className={`font-mono text-2xl font-bold w-12 text-center ${now.phase === "solving" ? "text-cube-y" : now.phase === "solved" ? "text-[#5ee39a]" : "text-muted"}`}
        >
          {now.phase === "solved" ? "✓" : now.move}
        </span>
        <span className="text-xs leading-snug">
          <span className="block font-semibold">
            {now.phase === "scrambling" ? "Mixing it up…" : now.phase === "solving" ? `Solving · ${now.left} to go` : "Solved"}
          </span>
          <span className="block text-muted">{now.phase === "solved" ? "Your turn next" : now.move ? describeMove(now.move) : ""}</span>
        </span>
      </div>
    </div>
  );
}
