"use client";

import { useEffect, useRef, useState } from "react";
import CubeView, { type CubeViewHandle } from "./CubeView";
import { invertAlg, randomScramble, solvedState } from "@/lib/cube/model";

const SOLVED = solvedState();

/** Landing-page cube: scrambles itself, then unscrambles, forever. */
export default function HeroCube() {
  const cube = useRef<CubeViewHandle>(null);
  const [state] = useState(SOLVED);

  useEffect(() => {
    let alive = true;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      await wait(900);
      while (alive) {
        const scr = randomScramble(14);
        for (const m of scr) {
          if (!alive) return;
          await cube.current?.animate(m, 240);
        }
        await wait(1200);
        for (const m of invertAlg(scr)) {
          if (!alive) return;
          await cube.current?.animate(m, 200);
        }
        await wait(2200);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return <CubeView ref={cube} state={state} autoRotate className="w-full h-full" />;
}
