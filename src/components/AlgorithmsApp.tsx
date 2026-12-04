"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CubeView, { type CubeViewHandle } from "./CubeView";
import LastLayerDiagram from "./LastLayerDiagram";
import { Icon, Logo } from "./ui";
import { ALGORITHMS, GROUPS, algsInGroup, type AlgGroup, type Algorithm } from "@/lib/cube/algorithms";
import { applyMoves, invertAlg, parseAlg, solvedState, type CubeState } from "@/lib/cube/model";
import { describeMove, isRotation } from "@/lib/cube/notation";

const SOLVED = solvedState();
const caseOf = (a: Algorithm, pre: string[] = []): CubeState => applyMoves(SOLVED, [...pre, ...invertAlg(parseAlg(a.moves))]);
const diagramFor = (g: AlgGroup): "oll" | "pll" | null =>
  g === "oll-edges" || g === "oll-corners" ? "oll" : g === "pll-corners" || g === "pll-edges" ? "pll" : null;

const SPEEDS = [650, 380, 200];

export default function AlgorithmsApp() {
  const cube = useRef<CubeViewHandle>(null);
  const [selected, setSelected] = useState<Algorithm>(() => ALGORITHMS.find((a) => a.id === "sune")!);
  const moves = useMemo(() => parseAlg(selected.moves), [selected]);
  const start = useMemo(() => caseOf(selected), [selected]);
  const [pos, setPos] = useState(0); // moves already played
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const runId = useRef(0);

  // current cube state shown = case + first `pos` moves
  const shown = useMemo(() => applyMoves(start, moves.slice(0, pos)), [start, moves, pos]);

  const play = useCallback(async () => {
    const id = ++runId.current;
    setPlaying(true);
    let p = pos >= moves.length ? 0 : pos;
    if (p === 0 && pos >= moves.length) {
      cube.current?.stop();
      setPos(0);
      await new Promise((r) => setTimeout(r, 350));
    }
    while (p < moves.length && runId.current === id) {
      const m = moves[p];
      await cube.current?.animate(m, SPEEDS[speed] * (m.endsWith("2") ? 1.4 : 1));
      if (runId.current !== id) return;
      p++;
      setPos(p);
    }
    if (runId.current === id) setPlaying(false);
  }, [moves, pos, speed]);

  const select = (a: Algorithm) => {
    runId.current++;
    cube.current?.stop();
    setPlaying(false);
    setSelected(a);
    setPos(0);
    if (window.matchMedia("(max-width: 767px)").matches) window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const stepTo = (p: number) => {
    runId.current++;
    cube.current?.stop();
    setPlaying(false);
    setPos(Math.max(0, Math.min(moves.length, p)));
  };

  return (
    <main className="flex-1 w-full">
      <header className="mx-auto max-w-6xl px-4 md:px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between">
        <Logo />
        <Link href="/solve" className="btn btn-ghost px-4 py-2 text-sm">
          Open solver
        </Link>
      </header>

      <div className="mx-auto max-w-6xl md:px-5 md:grid md:grid-cols-[400px_1fr] md:gap-6 md:items-start">
        {/* viewer */}
        <section className="sticky top-0 z-20 md:top-4 bg-bg/85 backdrop-blur-md md:bg-transparent md:backdrop-blur-none">
          <div className="md:glass md:rounded-3xl md:p-4 px-4 pb-3 border-b border-white/8 md:border-0">
            <div className="relative h-[22vh] min-h-[150px] md:h-[320px]">
              <CubeView ref={cube} state={shown} highlight={null} className="absolute inset-0" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">{selected.name}</h2>
              <span className="text-[11px] text-muted font-mono">
                {pos}/{moves.length}
              </span>
            </div>
            <div className="flex flex-wrap gap-1 mt-2">
              {moves.map((m, i) => (
                <button
                  key={i}
                  onClick={() => stepTo(i)}
                  title={describeMove(m)}
                  className={`move-chip text-xs ${
                    i === pos ? "bg-cube-y text-black" : i < pos ? "bg-white/5 text-white/45" : isRotation(m) ? "bg-cube-b/25 text-[#8db4ff]" : "bg-white/10"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 mt-3">
              <button className="btn btn-ghost w-10 h-10" onClick={() => stepTo(pos - 1)} disabled={pos === 0 || playing} aria-label="Previous move">
                <Icon.Prev width={18} height={18} />
              </button>
              <button
                className="btn btn-primary flex-1 h-10 text-sm"
                onClick={() => (playing ? stepTo(pos) : play())}
                aria-label={playing ? "Pause" : "Play algorithm"}
              >
                {playing ? <Icon.Pause width={16} height={16} /> : <Icon.Play width={16} height={16} />}
                {playing ? "Pause" : pos >= moves.length ? "Replay" : pos > 0 ? "Continue" : "Play"}
              </button>
              <button className="btn btn-ghost w-10 h-10" onClick={() => stepTo(pos + 1)} disabled={pos >= moves.length || playing} aria-label="Next move">
                <Icon.Next width={18} height={18} />
              </button>
              <div className="flex rounded-lg bg-white/5 p-0.5" role="group" aria-label="Speed">
                {["½", "1", "2"].map((l, i) => (
                  <button key={l} onClick={() => setSpeed(i)} className={`text-[11px] font-mono w-7 py-1 rounded-md ${speed === i ? "bg-white/15" : "text-muted"}`}>
                    {l}×
                  </button>
                ))}
              </div>
            </div>
            <p className="hidden md:block text-xs text-muted mt-3 leading-relaxed">{selected.recognize}</p>
          </div>
        </section>

        {/* library */}
        <div className="px-4 md:px-0 pb-16">
          <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold mt-6 md:mt-2">Algorithms</h1>
          <p className="text-muted text-sm mt-1">Tap any algorithm to watch it solve its case. Yellow is on top, like in the solver.</p>

          <Quiz />

          {GROUPS.map((g) => (
            <section key={g.id} className="mt-10">
              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] uppercase tracking-wider font-bold rounded-md px-1.5 py-0.5 ${
                    g.level === "Beginner" ? "bg-cube-g/20 text-[#5ee39a]" : "bg-cube-y/20 text-cube-y"
                  }`}
                >
                  {g.level}
                </span>
                <h2 className="font-semibold text-lg">{g.title}</h2>
              </div>
              <p className="text-sm text-muted mt-1">{g.about}</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {algsInGroup(g.id).map((a) => {
                  const d = diagramFor(a.group);
                  const active = a.id === selected.id;
                  return (
                    <button
                      key={a.id}
                      onClick={() => select(a)}
                      className={`text-left glass rounded-2xl p-3.5 flex gap-3 transition ${active ? "ring-2 ring-cube-y" : "hover:bg-white/8"}`}
                    >
                      {d ? (
                        <LastLayerDiagram state={caseOf(a)} mode={d} size={78} className="shrink-0" />
                      ) : (
                        <span className="shrink-0 w-[78px] h-[78px] rounded-xl bg-white/5 grid place-items-center font-mono text-xs text-muted">{parseAlg(a.moves).length} moves</span>
                      )}
                      <span className="min-w-0">
                        <span className="block font-semibold">{a.name}</span>
                        <span className="block font-mono text-[12px] text-cube-y/90 mt-0.5 break-words">{a.moves}</span>
                        <span className="block text-xs text-muted mt-1.5 leading-snug">{a.recognize}</span>
                        {a.tip && <span className="block text-[11px] text-white/50 mt-1 italic">{a.tip}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------------ */
/* Recognition quiz                                                         */
/* ------------------------------------------------------------------------ */

const QUIZ_SETS = {
  oll: { label: "OLL corners", algs: () => algsInGroup("oll-corners"), mode: "oll" as const },
  pll: { label: "PLL", algs: () => [...algsInGroup("pll-corners"), ...algsInGroup("pll-edges")], mode: "pll" as const },
};
const AUF = ["", "U", "U2", "U'"];

function Quiz() {
  const [set, setSet] = useState<keyof typeof QUIZ_SETS | null>(null);
  const [round, setRound] = useState<{ alg: Algorithm; state: CubeState } | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0, streak: 0 });

  const next = useCallback((s: keyof typeof QUIZ_SETS) => {
    const algs = QUIZ_SETS[s].algs();
    const alg = algs[Math.floor(Math.random() * algs.length)];
    // random angle before and after, so you learn to recognise it from any side
    const pre = AUF[Math.floor(Math.random() * 4)];
    const post = AUF[Math.floor(Math.random() * 4)];
    setRound({ alg, state: applyMoves(caseOf(alg, pre ? [pre] : []), post ? [post] : []) });
    setAnswer(null);
  }, []);

  useEffect(() => {
    // a new round whenever the user switches sets
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (set) next(set);
  }, [set, next]);

  const pick = (id: string) => {
    if (!round || answer) return;
    setAnswer(id);
    const ok = id === round.alg.id;
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1, streak: ok ? s.streak + 1 : 0 }));
  };

  return (
    <section className="mt-6 glass rounded-3xl p-4 md:p-5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h2 className="font-semibold text-lg">Recognition quiz</h2>
          <p className="text-xs text-muted">Spot the case from a top view, from any angle.</p>
        </div>
        <div className="flex gap-1 rounded-xl bg-black/30 p-1">
          {(Object.keys(QUIZ_SETS) as (keyof typeof QUIZ_SETS)[]).map((k) => (
            <button
              key={k}
              onClick={() => {
                setSet(k);
                setScore({ right: 0, total: 0, streak: 0 });
              }}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg ${set === k ? "bg-white/15" : "text-muted hover:text-fg"}`}
            >
              {QUIZ_SETS[k].label}
            </button>
          ))}
        </div>
      </div>

      {set && round && (
        <div className="mt-4 grid sm:grid-cols-[auto_1fr] gap-4 items-start fade-up" key={`${round.alg.id}-${score.total}`}>
          <div className="flex flex-col items-center gap-2">
            <LastLayerDiagram state={round.state} mode={QUIZ_SETS[set].mode} size={140} />
            <p className="text-[11px] text-muted font-mono">
              {score.right}/{score.total} · streak {score.streak}
              {score.streak >= 5 ? " 🔥" : ""}
            </p>
          </div>
          <div>
            <p className="text-sm mb-2">Which algorithm solves this?</p>
            <div className="grid grid-cols-2 gap-1.5">
              {QUIZ_SETS[set].algs().map((a) => {
                const isAnswer = answer && a.id === round.alg.id;
                const isWrongPick = answer === a.id && a.id !== round.alg.id;
                return (
                  <button
                    key={a.id}
                    onClick={() => pick(a.id)}
                    disabled={!!answer}
                    className={`text-left text-sm rounded-xl px-3 py-2 ring-1 transition ${
                      isAnswer ? "bg-cube-g/25 ring-cube-g" : isWrongPick ? "bg-[#ff3b5c]/20 ring-[#ff3b5c]" : "bg-white/5 ring-white/10 hover:bg-white/10"
                    }`}
                  >
                    {a.name}
                  </button>
                );
              })}
            </div>
            {answer && (
              <div className="mt-3 text-sm fade-up">
                <p className={answer === round.alg.id ? "text-[#5ee39a]" : "text-[#ff8da1]"}>
                  {answer === round.alg.id ? "Correct!" : `It's ${round.alg.name}.`}
                </p>
                <p className="text-xs text-muted mt-1">{round.alg.recognize}</p>
                <button className="btn btn-primary px-5 py-2.5 mt-3 text-sm" onClick={() => next(set)}>
                  Next case →
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
