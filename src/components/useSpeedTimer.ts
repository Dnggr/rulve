import { useCallback, useEffect, useRef, useState } from "react";
import { inspectionPenalty, type Penalty } from "@/lib/timer/stats";

/**
 * A competition-style timer:
 *  - hold (space or finger) until it turns green, let go to start
 *  - any key / tap stops it
 *  - optional 15 s inspection first (tap once to start inspecting)
 */
export type TimerPhase = "idle" | "inspecting" | "holding" | "ready" | "running" | "stopped";

const HOLD_MS = 300;

export function useSpeedTimer({
  inspection,
  onDone,
  enabled = true,
}: {
  inspection: boolean;
  onDone: (ms: number, penalty: Penalty) => void;
  enabled?: boolean;
}) {
  const [phase, setPhase] = useState<TimerPhase>("idle");
  const [clock, setClock] = useState<{ display: number; inspectLeft: number | null }>({ display: 0, inspectLeft: null });
  const phaseRef = useRef<TimerPhase>("idle");
  const startedAt = useRef(0);
  const inspectStart = useRef(0);
  const holdTimer = useRef<number | null>(null);
  const finalMs = useRef(0);
  const inspectedFor = useRef<number | null>(null);
  const ignoreUp = useRef(false);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);
  /** read by the handlers, which stay attached even while disabled so the stop key's release is never lost */
  const enabledRef = useRef(enabled);
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const go = (p: TimerPhase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  // repaint while the clock is ticking
  useEffect(() => {
    if (phase !== "running" && phase !== "inspecting" && phase !== "holding" && phase !== "ready") return;
    let raf = 0;
    const loop = () => {
      const now = performance.now();
      const p = phaseRef.current;
      setClock({
        display: p === "running" ? now - startedAt.current : 0,
        inspectLeft: p !== "running" && inspectStart.current ? 15 - (now - inspectStart.current) / 1000 : null,
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const down = useCallback(() => {
    const p = phaseRef.current;
    if (p === "running") {
      finalMs.current = performance.now() - startedAt.current;
      ignoreUp.current = true;
      go("stopped");
      setClock({ display: finalMs.current, inspectLeft: null });
      const pen = inspectedFor.current === null ? "ok" : inspectionPenalty(inspectedFor.current);
      onDoneRef.current(finalMs.current, pen);
      return;
    }
    if (!enabledRef.current) return;
    if (p === "holding" || p === "ready") return;
    if ((p === "idle" || p === "stopped") && inspection) return; // inspection starts on release
    go("holding");
    holdTimer.current = window.setTimeout(() => {
      if (phaseRef.current === "holding") go("ready");
    }, HOLD_MS);
  }, [inspection]);

  const up = useCallback(() => {
    const p = phaseRef.current;
    if (ignoreUp.current) {
      // the release of the key or finger that stopped the timer
      ignoreUp.current = false;
      return;
    }
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (!enabledRef.current) {
      if (p === "holding" || p === "ready") go(inspection && inspectStart.current ? "inspecting" : "idle");
      return;
    }
    if ((p === "idle" || p === "stopped") && inspection) {
      inspectedFor.current = null;
      inspectStart.current = performance.now();
      go("inspecting");
      return;
    }
    if (p === "ready") {
      inspectedFor.current = inspection ? performance.now() - inspectStart.current : null;
      inspectStart.current = 0;
      startedAt.current = performance.now();
      go("running");
      return;
    }
    // let go too early: back to where we were
    if (p === "holding") go(inspection && inspectStart.current ? "inspecting" : "idle");
  }, [inspection]);

  const cancel = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    inspectedFor.current = null;
    inspectStart.current = 0;
    go("idle");
    setClock({ display: 0, inspectLeft: null });
  }, []);

  // keyboard: space holds/starts, any key stops, Escape cancels
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (!enabledRef.current && phaseRef.current !== "running") return;
      if (e.repeat) return e.code === "Space" && e.preventDefault();
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key === "Escape") return cancel();
      if (phaseRef.current === "running") {
        e.preventDefault();
        return down();
      }
      if (e.code === "Space") {
        e.preventDefault();
        down();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (ignoreUp.current || (enabledRef.current && e.code === "Space")) {
        e.preventDefault();
        up();
      }
    };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
    };
  }, [down, up, cancel]);

  return {
    phase,
    display: phase === "idle" ? 0 : clock.display,
    inspectLeft: phase === "idle" || phase === "stopped" || phase === "running" ? null : clock.inspectLeft,
    /** pointer handlers for the touch area */
    bind: {
      onPointerDown: (e: React.PointerEvent) => {
        if ((e.target as HTMLElement).closest("button,a,input")) return;
        e.preventDefault();
        down();
      },
      onPointerUp: (e: React.PointerEvent) => {
        if ((e.target as HTMLElement).closest("button,a,input") && phaseRef.current !== "running") return;
        up();
      },
      onPointerCancel: () => phaseRef.current === "holding" && cancel(),
    },
    cancel,
    /** reset before a new attempt */
    reset: cancel,
  };
}
