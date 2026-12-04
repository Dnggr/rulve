"use client";

import { formatTime } from "@/lib/timer/stats";
import type { useSpeedTimer } from "./useSpeedTimer";

/** Big timer display + touch area, going full-screen while an attempt is on. */
export default function TimerPad({
  timer,
  inspection,
  finalText,
  disabledText,
  className = "min-h-[26vh]",
  children,
}: {
  timer: ReturnType<typeof useSpeedTimer>;
  inspection: boolean;
  /** what to show after stopping (defaults to the time) */
  finalText?: string;
  /** shown instead of the hint when the timer can't start yet */
  disabledText?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const focus = timer.phase !== "idle" && timer.phase !== "stopped";
  let big = formatTime(timer.display);
  let tone = "text-fg";
  if (timer.inspectLeft !== null) {
    const left = timer.inspectLeft;
    big = left > 0 ? String(Math.ceil(left)) : left > -2 ? "+2" : "DNF";
    tone = left > 3 ? "text-cube-y" : "text-[#ff8da1]";
  }
  if (timer.phase === "holding") tone = "text-[#ff5c7a]";
  if (timer.phase === "ready") tone = "text-[#3ddc84]";
  if (timer.phase === "stopped" && finalText) big = finalText;

  const hint =
    timer.phase === "idle" || timer.phase === "stopped"
      ? inspection
        ? "Tap (or press space) to start your 15 s inspection"
        : "Hold space (or touch and hold) until it turns green, then let go"
      : timer.phase === "inspecting"
        ? "Plan in your head! Hold to get ready"
        : timer.phase === "holding"
          ? "Keep holding…"
          : timer.phase === "ready"
            ? "Let go to start!"
            : "Tap anywhere or press any key to stop";

  return (
    <section
      {...timer.bind}
      className={`select-none touch-none flex flex-col items-center justify-center text-center rounded-3xl ${focus ? "fixed inset-0 z-50 bg-bg" : `glass ${className}`}`}
      aria-live="polite"
    >
      <p className={`font-mono font-bold tabular-nums tracking-tight transition-colors ${tone} ${focus ? "text-7xl md:text-9xl" : "text-5xl md:text-7xl"}`}>{big}</p>
      <p className="text-xs md:text-sm text-muted mt-3 px-6">{disabledText ?? hint}</p>
      {focus && timer.phase !== "running" && (
        <button className="mt-8 text-xs text-muted underline" onClick={timer.cancel}>
          Cancel (Esc)
        </button>
      )}
      {!focus && children}
    </section>
  );
}
