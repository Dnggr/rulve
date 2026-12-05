"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CubeView, { type CubeViewHandle } from "./CubeView";
import { Confetti, HoldDiagram, Icon } from "./ui";
import LastLayerDiagram from "./LastLayerDiagram";
import F2LDiagram from "./F2LDiagram";
import Link from "next/link";
import { NOTATION_GUIDE, describeMove, isRotation } from "@/lib/cube/notation";
import {
  COLOR_NAMES,
  SLOTS,
  applyMove,
  centerColor,
  invertMove,
  locateSticker,
  type ColorId,
  type CubeState,
} from "@/lib/cube/model";
import type { Solution, SolveStep } from "@/lib/cube/beginner";

interface FlatMove {
  token: string;
  stage: number;
  step: number;
  /** index of the move inside its step */
  i: number;
}

const SPEEDS = [
  { label: "0.5×", ms: 700 },
  { label: "1×", ms: 400 },
  { label: "2×", ms: 200 },
];
const TOP_LAYER = SLOTS.filter((s) => s.pos[1] === 1).map((s) => s.index);

interface Props {
  start: CubeState;
  solution: Solution;
  onExit: () => void;
  /** "my cube doesn't match": go back to the editor with the state the cube should be in now */
  onMismatch?: (state: CubeState, movesDone: number) => void;
}

export default function SolvePlayer({ start, solution, onExit, onMismatch }: Props) {
  const cube = useRef<CubeViewHandle>(null);
  const runId = useRef(0);
  const pauseReq = useRef(false);

  const { flat, states, stepStart } = useMemo(() => {
    const flat: FlatMove[] = [];
    const stepStart = new Map<string, number>();
    solution.stages.forEach((st, si) =>
      st.steps.forEach((step, pi) => {
        stepStart.set(`${si}:${pi}`, flat.length);
        step.moves.forEach((token, i) => flat.push({ token, stage: si, step: pi, i }));
      }),
    );
    const states: CubeState[] = [start];
    for (const m of flat) states.push(applyMove(states[states.length - 1], m.token));
    return { flat, states, stepStart };
  }, [start, solution]);

  const total = flat.length;
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [focusOn, setFocusOn] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [showOutline, setShowOutline] = useState(false);
  const [showMismatch, setShowMismatch] = useState(false);
  const overlayOpen = showIntro || showHelp || showOutline || showMismatch;
  const body = useRef<HTMLDivElement>(null);

  // keep the screen on: your hands are busy with the cube
  useEffect(() => {
    type Lock = { release: () => Promise<void> };
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<Lock> } }).wakeLock;
    if (!wl) return;
    let lock: Lock | null = null;
    let gone = false;
    const get = () =>
      wl.request("screen").then(
        (l) => {
          if (gone) l.release();
          else lock = l;
        },
        () => {},
      );
    const onVisible = () => document.visibilityState === "visible" && get();
    get();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, []);

  const done = cursor >= total;
  // the step we're on = the one containing the next move (or the last one when finished)
  const cur = flat[Math.min(cursor, total - 1)];
  const stage = solution.stages[cur?.stage ?? 0];
  const step: SolveStep | undefined = stage?.steps[cur?.step ?? 0];
  const sStart = cur ? stepStart.get(`${cur.stage}:${cur.step}`)! : 0;
  const sEnd = step ? sStart + step.moves.length : 0;
  const posInStep = cursor - sStart;
  const nextToken = !done ? flat[cursor].token : null;
  const stepKey = done ? "done" : `${cur?.stage}:${cur?.step}`;
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [stepKey]);

  const highlight = useMemo(() => {
    if (!focusOn || done || !step?.focus) return null;
    const s = states[cursor];
    if (step.focus.topLayer) return TOP_LAYER;
    return (step.focus.pieces ?? []).flatMap((p) => p.map((c) => locateSticker(s, c, p)).filter((i) => i >= 0));
  }, [focusOn, done, step, states, cursor]);

  /* playback ------------------------------------------------------------ */
  const durationFor = (token: string) => SPEEDS[speed].ms * (token.endsWith("2") ? 1.45 : 1) * (isRotation(token) ? 1.2 : 1);

  const run = useCallback(
    async (to: number) => {
      const id = ++runId.current;
      pauseReq.current = false;
      let c = cursor;
      while (c !== to) {
        const fwd = to > c;
        const token = fwd ? flat[c].token : invertMove(flat[c - 1].token);
        await cube.current?.animate(token, durationFor(token));
        if (runId.current !== id) return; // cancelled by a jump
        c += fwd ? 1 : -1;
        setCursor(c);
        if (pauseReq.current) break; // pause: stop after the turn in progress
      }
      setPlaying(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cursor, flat, speed],
  );

  const jump = useCallback(
    (to: number) => {
      runId.current++;
      cube.current?.stop();
      setPlaying(false);
      setCursor(Math.max(0, Math.min(total, to)));
    },
    [total],
  );

  const busy = playing;
  const nextMove = () => !busy && cursor < total && (setPlaying(true), run(cursor + 1));
  const prevMove = () => !busy && cursor > 0 && (setPlaying(true), run(cursor - 1));
  const playStep = () => {
    if (playing) {
      pauseReq.current = true;
      return;
    }
    if (done) return;
    setPlaying(true);
    run(sEnd);
  };
  const nextStep = () => jump(sEnd);
  const prevStep = () => {
    if (posInStep > 0) return jump(sStart);
    // start of the previous step that actually has moves
    if (cursor === 0) return;
    const p = flat[cursor - 1];
    jump(stepStart.get(`${p.stage}:${p.step}`)!);
  };

  // keyboard shortcuts
  const keys = useRef({ nextMove, prevMove, playStep, nextStep, prevStep, overlayOpen });
  useEffect(() => {
    keys.current = { nextMove, prevMove, playStep, nextStep, prevStep, overlayOpen };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = keys.current;
      // a popup is open: leave the keys to it
      if (k.overlayOpen) return;
      // Space on a focused button or link should press it, not start playback
      const t = e.target as HTMLElement | null;
      if (e.key === " " && t?.closest("button,a,summary,select,textarea,[role=button]")) return;
      if (e.key === "ArrowRight") (e.shiftKey ? k.nextStep : k.nextMove)();
      else if (e.key === "ArrowLeft") (e.shiftKey ? k.prevStep : k.prevMove)();
      else if (e.key === " ") {
        e.preventDefault();
        k.playStep();
      } else return;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const stageStartIdx = (si: number) => {
    const firstWithMoves = solution.stages[si].steps.findIndex((s) => s.moves.length);
    return firstWithMoves < 0 ? null : stepStart.get(`${si}:${firstWithMoves}`)!;
  };
  const stageMoves = (si: number) => solution.stages[si].steps.reduce((n, s) => n + s.moves.length, 0);
  const stageDone = (si: number) => {
    const startIdx = stageStartIdx(si);
    return startIdx === null || cursor >= startIdx + stageMoves(si);
  };

  const topColor = centerColor(start, "U");
  const frontColor = centerColor(start, "F");

  const pickFromOutline = (to: number) => {
    jump(to);
    setShowOutline(false);
  };
  // every stage and the steps of the current one; shown beside the cube on wide screens and in a sheet on phones
  const outline = (
    <ol className="space-y-1">
          {solution.stages.map((st, si) => {
            const active = !done && cur?.stage === si;
            const finished = done || (stageDone(si) && !active);
            const startIdx = stageStartIdx(si);
            return (
              <li key={st.id}>
                <button
                  onClick={() => startIdx !== null && pickFromOutline(startIdx)}
                  aria-current={active ? "step" : undefined}
                  className={`w-full flex items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors ${active ? "bg-white/10" : "hover:bg-white/5"}`}
                >
                  <span
                    className={`shrink-0 w-6 h-6 rounded-full grid place-items-center text-[11px] font-semibold ${
                      finished ? "bg-cube-g/25 text-[#5ee39a]" : active ? "bg-cube-y text-black" : "bg-white/10 text-muted"
                    }`}
                  >
                    {finished ? <Icon.Check width={13} height={13} /> : si + 1}
                  </span>
                  <span className={`flex-1 text-sm leading-tight ${active ? "font-semibold" : finished ? "text-muted" : ""}`}>{st.name}</span>
                  <span className="text-[11px] font-mono text-muted">{stageMoves(si)}</span>
                </button>
                {active && (
                  <ol className="mt-1 mb-2 ml-[1.35rem] border-l border-white/10 pl-3 space-y-0.5">
                    {st.steps.map((sp, pi) => {
                      const at = stepStart.get(`${si}:${pi}`);
                      const here = cur?.step === pi;
                      const past = at !== undefined && cursor >= at + sp.moves.length && !here;
                      return (
                        <li key={pi}>
                          <button
                            onClick={() => at !== undefined && sp.moves.length > 0 && pickFromOutline(at)}
                            disabled={!sp.moves.length}
                            className={`w-full text-left text-xs leading-snug rounded-lg px-2 py-1.5 transition-colors ${
                              here ? "bg-cube-y/15 text-cube-y font-semibold" : past ? "text-muted/70 hover:bg-white/5" : "text-muted hover:bg-white/5 hover:text-fg"
                            }`}
                          >
                            {sp.title}
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </li>
            );
          })}
        </ol>
  );

  return (
    <div className="flex-1 w-full mx-auto max-w-6xl lg:max-w-[88rem] flex flex-col md:grid md:grid-cols-[1fr_440px] lg:grid-cols-[250px_1fr_440px] md:gap-6 md:px-5 md:pb-6 min-h-0 overflow-hidden">
      <Confetti fire={done} />

      {showOutline && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/60" onClick={() => setShowOutline(false)}>
          <div
            role="dialog"
            aria-label="All steps"
            className="rounded-t-3xl max-h-[78dvh] flex flex-col pb-[env(safe-area-inset-bottom)] bg-[#0e1119] border-t border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <p className="font-semibold">Your solve</p>
              <button className="btn btn-ghost w-10 h-10" onClick={() => setShowOutline(false)} aria-label="Close">
                <Icon.Close width={18} height={18} />
              </button>
            </div>
            <p className="px-5 text-xs text-muted">Tap a stage or step to jump there.</p>
            <div className="overflow-y-auto px-3 py-3">{outline}</div>
          </div>
        </div>
      )}

      {/* outline of the whole solve (wide screens) */}
      <nav className="hidden lg:flex flex-col min-h-0 glass rounded-3xl p-3" aria-label="Solve outline">
        <p className="px-2 pt-1 pb-2 text-sm font-semibold">Your solve</p>
        <div className="flex-1 min-h-0 overflow-y-auto pr-1">{outline}</div>
        <dl className="mt-2 border-t border-white/10 pt-3 px-2 pb-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[11px] text-muted">
          {(
            [
              ["Space", "Play or pause"],
              ["← →", "One move"],
              ["Shift ← →", "Whole step"],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="font-mono rounded-md bg-white/10 px-1.5 py-0.5 text-fg whitespace-nowrap">{k}</kbd>
              </dt>
              <dd className="self-center">{v}</dd>
            </div>
          ))}
        </dl>
      </nav>

      {/* cube */}
      <div className="relative h-[38dvh] min-h-[220px] md:h-auto md:min-h-0 shrink-0">
        <CubeView ref={cube} state={states[cursor]} highlight={highlight} className="absolute inset-0" />

        {/* big current move */}
        {nextToken && (
          <div key={cursor} className="absolute left-3 top-3 md:left-4 md:top-4 glass rounded-2xl px-3.5 py-2 pop max-w-[42%] md:max-w-[240px]">
            <div className="text-[10px] uppercase tracking-wider text-muted">Next move</div>
            <div className="font-mono text-3xl md:text-4xl font-bold leading-tight text-cube-y">{nextToken}</div>
            <div className="text-[11px] md:text-xs text-muted leading-snug">{describeMove(nextToken)}</div>
          </div>
        )}

        <div className="absolute right-3 top-3 flex flex-col gap-2">
          <button className="btn btn-ghost w-10 h-10" onClick={() => setFocusOn((v) => !v)} aria-label={focusOn ? "Turn off piece highlight" : "Highlight pieces"} title="Highlight the pieces this step is about">
            {focusOn ? <Icon.Eye width={18} height={18} /> : <Icon.EyeOff width={18} height={18} />}
          </button>
          <button className="btn btn-ghost w-10 h-10" onClick={() => cube.current?.focusFace(null)} aria-label="Reset view" title="Reset view">
            <Icon.Rotate width={18} height={18} />
          </button>
          <button className="btn btn-ghost w-10 h-10" onClick={() => setShowHelp(true)} aria-label="Notation help" title="How to read moves">
            <Icon.Help width={18} height={18} />
          </button>
        </div>
      </div>

      {/* panel */}
      <div className="glass md:rounded-3xl rounded-t-3xl flex flex-col flex-1 min-h-0">
        {/* stage progress */}
        <div className="px-4 pt-4 md:px-5 md:pt-5">
          <div className="flex gap-1">
            {solution.stages.map((st, si) => {
              const active = !done && cur?.stage === si;
              const startIdx = stageStartIdx(si);
              const frac = startIdx === null ? 1 : Math.max(0, Math.min(1, (cursor - startIdx) / Math.max(1, stageMoves(si))));
              return (
                <button
                  key={st.id}
                  onClick={() => startIdx !== null && jump(startIdx)}
                  className={`h-2 flex-1 rounded-full overflow-hidden bg-white/10 ${active ? "ring-1 ring-white/60" : ""}`}
                  aria-label={`Jump to stage ${si + 1}: ${st.name}`}
                  title={st.name}
                >
                  <span className="block h-full bg-gradient-to-r from-cube-y to-cube-o transition-[width] duration-300" style={{ width: `${(stageDone(si) ? 1 : frac) * 100}%` }} />
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between mt-2 md:mt-3">
            <p className="text-xs text-muted font-mono">
              {done ? "Finished" : `Stage ${(cur?.stage ?? 0) + 1} of ${solution.stages.length}`} · {cursor}/{total} moves
            </p>
            <button className="lg:hidden text-xs text-cube-y font-semibold px-2 py-1 -mr-2" onClick={() => setShowOutline(true)}>
              All steps
            </button>
          </div>
        </div>

        <div ref={body} className="flex-1 overflow-y-auto px-4 md:px-5 pb-3 min-h-0">
          {done ? (
            <div className="fade-up py-4 text-center">
              <div className="text-5xl">🎉</div>
              <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold mt-3">Solved!</h2>
              <p className="text-muted mt-2 text-sm">
                {solution.method === "master"
                  ? `Just ${solution.moveCount} turns! Nobody can learn to find these by hand, but now you know how close to perfect a solve can be.`
                  : `${solution.moveCount} turns${total > solution.moveCount ? ` + ${total - solution.moveCount} cube rotations` : ""} across ${solution.stages.length} stages. Solve a few more cubes and the algorithms will stick.`}
              </p>
              <div className="mt-5 grid gap-2 text-left">
                {solution.stages.map((st) => (
                  <div key={st.id} className="flex items-center gap-2 text-sm rounded-xl bg-white/5 px-3 py-2">
                    <Icon.Check width={16} height={16} className="text-[#5ee39a] shrink-0" />
                    <span className="flex-1">{st.name}</span>
                    <span className="font-mono text-xs text-muted">{st.steps.reduce((n, s) => n + s.moves.filter((m) => !isRotation(m)).length, 0)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex flex-col gap-2">
                <button className="btn btn-primary py-3.5" onClick={onExit}>
                  Solve another cube
                </button>
                <button className="btn btn-ghost py-3" onClick={() => jump(0)}>
                  Watch again from the start
                </button>
                <Link href={solution.method === "advanced" ? "/train" : solution.method === "master" ? "/timer" : "/algorithms"} className="text-sm text-cube-y mt-1">
                  {solution.method === "beginner"
                    ? "Ready for more? Learn the 4-look last layer →"
                    : solution.method === "intermediate"
                      ? "Ready for CFOP? Meet F2L, full OLL and PLL →"
                      : solution.method === "advanced"
                        ? "Practise your slowest cases in the trainer →"
                        : "Time yourself with the speed timer →"}
                </Link>
              </div>
            </div>
          ) : (
            stage &&
            step && (
              <>
                <div key={stage.id} className="fade-up md:mt-1">
                  <h2 className="font-[family-name:var(--font-display)] text-lg md:text-2xl font-bold">{stage.name}</h2>
                  <p className="text-[13px] md:text-sm text-muted mt-0.5 md:mt-1 leading-snug">{stage.goal}</p>
                  <details className="mt-1.5 md:mt-2 group">
                    <summary className="text-xs text-cube-y cursor-pointer select-none list-none inline-flex items-center gap-1">
                      <span className="transition group-open:rotate-90">›</span> How this stage works
                    </summary>
                    <p className="text-sm mt-2 rounded-xl bg-cube-y/8 ring-1 ring-cube-y/20 p-3 leading-relaxed">{stage.tip}</p>
                  </details>
                </div>

                <div key={`${cur.stage}:${cur.step}`} className="fade-up mt-3 md:mt-4 rounded-2xl bg-black/30 ring-1 ring-white/10 p-3.5 md:p-4">
                  <div className="flex items-start gap-2">
                    <span
                      className={`mt-0.5 shrink-0 text-[10px] uppercase tracking-wider font-bold rounded-md px-1.5 py-0.5 ${
                        step.kind === "algorithm" ? "bg-cube-y/20 text-cube-y" : step.kind === "intuitive" ? "bg-cube-g/20 text-[#5ee39a]" : "bg-white/10 text-muted"
                      }`}
                    >
                      {step.kind === "algorithm" ? "Algorithm" : step.kind === "intuitive" ? "Intuitive" : step.kind === "auf" ? "Finish" : "Setup"}
                    </span>
                    <h3 className="font-semibold leading-snug">{step.title}</h3>
                  </div>
                  {step.diagram && (
                    <div className="mt-3 flex gap-3 items-center rounded-xl bg-white/[0.03] p-2.5">
                      {step.diagram === "f2l" ? (
                        <F2LDiagram state={states[sStart]} pieces={step.focus?.pieces} size={92} className="shrink-0" />
                      ) : (
                        <LastLayerDiagram state={states[sStart]} mode={step.diagram} size={92} className="shrink-0" />
                      )}
                      <div className="text-xs leading-relaxed">
                        <p className="text-[10px] uppercase tracking-wider text-muted mb-1">
                          {step.diagram === "oll" ? "Top view · yellow stickers" : step.diagram === "pll" ? "Top view · side colours" : "Where the pair is"}
                        </p>
                        {step.recognize ?? "Match your cube's top to this picture before doing the moves."}
                      </div>
                    </div>
                  )}
                  {step.detail && <p className="text-sm text-muted mt-2 leading-relaxed">{step.detail}</p>}
                  {step.algorithm && (
                    <p className="text-xs mt-3">
                      <span className="text-muted">Algorithm: </span>
                      <span className="font-semibold">{step.algorithm}</span>
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {step.moves.map((m, i) => {
                      const isDone = i < posInStep;
                      const isNext = i === posInStep;
                      return (
                        <button
                          key={i}
                          onClick={() => jump(sStart + i)}
                          className={`move-chip text-sm ${
                            isNext
                              ? "bg-cube-y text-black scale-110 shadow-[0_0_20px_-4px_var(--cube-y)]"
                              : isDone
                                ? "bg-white/5 text-white/45 line-through decoration-white/30"
                                : isRotation(m)
                                  ? "bg-cube-b/25 text-[#8db4ff]"
                                  : "bg-white/10"
                          }`}
                          title={describeMove(m)}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                  {step.moves.some(isRotation) && (
                    <p className="text-[11px] text-muted mt-3">
                      <span className="text-[#8db4ff] font-mono">y</span> moves turn the whole cube in your hands — top stays on top.
                    </p>
                  )}
                </div>
              </>
            )
          )}
        </div>

        {/* controls */}
        {!done && (
          <div className="border-t border-white/8 px-3 md:px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-1.5">
              <button className="btn btn-ghost w-11 h-11 shrink-0" onClick={prevStep} disabled={cursor === 0} aria-label="Previous step" title="Previous step (Shift+←)">
                <Icon.SkipPrev width={18} height={18} />
              </button>
              <button className="btn btn-ghost w-11 h-11 shrink-0" onClick={prevMove} disabled={cursor === 0 || busy} aria-label="Previous move" title="Previous move (←)">
                <Icon.Prev />
              </button>
              <button className="btn btn-primary flex-1 h-12 text-[15px]" onClick={playStep} aria-label={playing ? "Pause" : "Play this step"} title="Play step (Space)">
                {playing ? (
                  <>
                    <Icon.Pause width={18} height={18} /> Pause
                  </>
                ) : (
                  <>
                    <Icon.Play width={18} height={18} /> {posInStep > 0 ? "Continue" : "Play step"}
                  </>
                )}
              </button>
              <button className="btn btn-ghost w-11 h-11 shrink-0" onClick={nextMove} disabled={done || busy} aria-label="Next move" title="Next move (→)">
                <Icon.Next />
              </button>
              <button className="btn btn-ghost w-11 h-11 shrink-0" onClick={nextStep} disabled={done} aria-label="Skip to end of step" title="Next step (Shift+→)">
                <Icon.SkipNext width={18} height={18} />
              </button>
            </div>
            <div className="flex items-center justify-between mt-2.5">
              <div className="flex items-center gap-3">
                <button onClick={onExit} className="text-xs text-muted hover:text-fg inline-flex items-center gap-1">
                  <Icon.Back width={14} height={14} /> Edit cube
                </button>
                {onMismatch && (
                  <button
                    onClick={() => {
                      if (playing) jump(cursor);
                      setShowMismatch(true);
                    }}
                    className="text-xs text-cube-y/90 hover:text-cube-y"
                  >
                    Cube doesn&apos;t match?
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5" role="group" aria-label="Speed">
                {SPEEDS.map((s, i) => (
                  <button
                    key={s.label}
                    onClick={() => setSpeed(i)}
                    className={`text-[11px] font-mono px-2 py-1 rounded-md transition ${speed === i ? "bg-white/15 text-fg" : "text-muted"}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* intro: how to hold the cube */}
      {showIntro && (
        <Modal onClose={() => setShowIntro(false)}>
          <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">Before you start</h2>
          <div className="mt-4 flex items-center gap-4">
            <HoldDiagram top={topColor} front={frontColor} right={centerColor(start, "R")} />
            <p className="text-sm leading-relaxed">
              Hold your cube with <b>{COLOR_NAMES[topColor as ColorId]}</b> on top and <b>{COLOR_NAMES[frontColor as ColorId]}</b> facing you — exactly like the
              3D cube.
            </p>
          </div>
          <ul className="mt-4 text-sm text-muted space-y-2 list-disc pl-5">
            <li>Press <b className="text-fg">Play step</b>, watch the 3D cube, then copy the moves on your cube.</li>
            <li>The glowing stickers are the pieces the step is about.</li>
            <li>
              Moves like <span className="font-mono text-fg">R</span>, <span className="font-mono text-fg">U&apos;</span> are standard notation — tap{" "}
              <Icon.Help width={14} height={14} className="inline" /> any time to learn them.
            </li>
          </ul>
          <div className="mt-5 flex gap-2">
            <button className="btn btn-ghost flex-1 py-3" onClick={() => (setShowIntro(false), setShowHelp(true))}>
              Learn notation
            </button>
            <button className="btn btn-primary flex-1 py-3" onClick={() => setShowIntro(false)}>
              Got it
            </button>
          </div>
        </Modal>
      )}

      {showMismatch && onMismatch && (
        <Modal onClose={() => setShowMismatch(false)}>
          <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">Your cube looks different?</h2>
          <p className="text-sm text-muted mt-1 leading-relaxed">It happens to everyone: a turn the wrong way, one turn too many, or the cube held differently.</p>
          <ol className="mt-4 space-y-3 text-sm">
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-white/10 text-xs font-semibold grid place-items-center">1</span>
              <span className="leading-relaxed">
                Check you&apos;re holding it with <b>{COLOR_NAMES[centerColor(states[cursor], "U") as ColorId]}</b> on top and{" "}
                <b>{COLOR_NAMES[centerColor(states[cursor], "F") as ColorId]}</b> facing you, like the 3D cube.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-white/10 text-xs font-semibold grid place-items-center">2</span>
              <span className="leading-relaxed">
                Just made a slip? Undo it on your cube (turn the same face back), or step back with <b>Previous move</b> until the 3D cube matches yours.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-white/10 text-xs font-semibold grid place-items-center">3</span>
              <span className="leading-relaxed">
                Still lost? Copy your cube as it is now. We&apos;ll fill in where it should be, you fix the stickers that differ (or scan it), and you get a new solution from
                there.
              </span>
            </li>
          </ol>
          <div className="mt-5 flex gap-2">
            <button className="btn btn-ghost flex-1 py-3" onClick={() => setShowMismatch(false)}>
              Keep going
            </button>
            <button
              className="btn btn-primary flex-1 py-3"
              onClick={() => onMismatch(states[cursor], flat.slice(0, cursor).filter((m) => !isRotation(m.token)).length)}
            >
              Fix my cube
            </button>
          </div>
        </Modal>
      )}

      {showHelp && (
        <Modal onClose={() => setShowHelp(false)}>
          <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">How to read moves</h2>
          <p className="text-sm text-muted mt-1">Each letter is a face. Turn it clockwise as if you were looking straight at that face.</p>
          <div className="mt-4 space-y-2">
            {NOTATION_GUIDE.map((n) => (
              <div key={n.move} className="flex gap-3 items-start">
                <span className="move-chip bg-white/10 text-sm shrink-0">{n.move}</span>
                <p className="text-sm leading-snug pt-0.5">{n.text}</p>
              </div>
            ))}
          </div>
          <button className="btn btn-primary w-full py-3 mt-5" onClick={() => setShowHelp(false)}>
            Close
          </button>
        </Modal>
      )}
    </div>
  );
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="relative glass bg-[#0d1019]/95 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[88dvh] overflow-y-auto fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="absolute right-3 top-3 text-muted hover:text-fg p-2" onClick={onClose} aria-label="Close">
          <Icon.Close width={18} height={18} />
        </button>
        {children}
      </div>
    </div>
  );
}
