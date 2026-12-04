"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CubeNet from "./CubeNet";
import CubeView, { type CubeViewHandle } from "./CubeView";
import F2LDiagram from "./F2LDiagram";
import LastLayerDiagram from "./LastLayerDiagram";
import SiteNav from "./SiteNav";
import TimerPad from "./TimerPad";
import { useSpeedTimer } from "./useSpeedTimer";
import { algsInGroup, type AlgGroup, type Algorithm } from "@/lib/cube/algorithms";
import { optimalCrossFor } from "@/lib/cube/beginner";
import { COLOR_NAMES, applyMoves, centerColor, invertAlg, parseAlg, randomScramble, solvedState, type CubeState } from "@/lib/cube/model";
import { randomScrambleRS, scrambleFor, warmSolver } from "@/lib/solver/client";
import { formatTime, type Penalty } from "@/lib/timer/stats";

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const AUF = ["", "U", "U2", "U'"];
const SOLVED = solvedState();

export default function TrainApp() {
  const [tab, setTab] = useState<"cases" | "cross">("cases");
  useEffect(() => {
    warmSolver();
  }, []);
  return (
    <main className="flex-1 w-full">
      <SiteNav active="/train" />
      <div className="mx-auto max-w-6xl px-4 md:px-5 pb-28 md:pb-16">
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold mt-4">Train</h1>
        <p className="text-sm text-muted mt-1">Practise the parts that make you fast. Everything is saved on this device only.</p>
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-black/30 p-1 ring-1 ring-white/8 max-w-md" role="tablist">
          {(
            [
              ["cases", "Case trainer"],
              ["cross", "Cross trainer"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`rounded-xl py-2 text-sm font-semibold ${tab === id ? "bg-white/12 ring-1 ring-white/25" : "text-muted hover:text-fg"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "cases" ? <CaseTrainer /> : <CrossTrainer />}
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------------ */
/* Case trainer                                                             */
/* ------------------------------------------------------------------------ */

const SETS: { id: "pll" | "oll" | "f2l"; label: string; group: AlgGroup }[] = [
  { id: "pll", label: "PLL · 21", group: "pll" },
  { id: "oll", label: "OLL · 57", group: "oll" },
  { id: "f2l", label: "F2L · 41", group: "f2l" },
];
const CASE_STORE = "rulve:train:v1";
interface CaseSaved {
  set: "pll" | "oll" | "f2l";
  off: string[]; // families switched off
  times: Record<string, number[]>; // last 5 times per case (ms)
}

/** The case on a cube with yellow on top and green in front, seen from a random angle. */
function practiceState(alg: Algorithm): { state: CubeState; moves: string[] } {
  const inv = invertAlg(parseAlg(alg.moves));
  let moves: string[];
  if (alg.group === "f2l") {
    // mess up the top layer too, so the pair has to be found among other pieces
    const ll = [pick(algsInGroup("oll")), pick(algsInGroup("pll"))].flatMap((a) => invertAlg(parseAlg(a.moves)));
    moves = [...ll, ...parseAlg(pick(AUF)), ...inv];
  } else moves = [...parseAlg(pick(AUF)), ...inv, ...parseAlg(pick(AUF))];
  return { state: applyMoves(SOLVED, moves), moves };
}

const avg = (t?: number[]) => (t && t.length ? t.reduce((a, b) => a + b, 0) / t.length : null);

function CaseTrainer() {
  const [saved, setSaved] = useState<CaseSaved>({ set: "pll", off: [], times: {} });
  const [loaded, setLoaded] = useState(false);
  const [current, setCurrent] = useState<{ alg: Algorithm; state: CubeState; setup: string[] } | null>(null);
  const [done, setDone] = useState<{ ms: number } | null>(null);
  const [peek, setPeek] = useState(false);
  const lastId = useRef<string | null>(null);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(CASE_STORE) ?? "null") as CaseSaved | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- loading saved data once on mount
      if (s) setSaved({ set: s.set ?? "pll", off: s.off ?? [], times: s.times ?? {} });
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(CASE_STORE, JSON.stringify(saved));
  }, [saved, loaded]);

  const set = SETS.find((s) => s.id === saved.set)!;
  const all = useMemo(() => algsInGroup(set.group), [set.group]);
  const families = useMemo(() => [...new Set(all.map((a) => a.family ?? ""))], [all]);
  const pool = useMemo(() => all.filter((a) => !saved.off.includes(`${set.id}:${a.family}`)), [all, saved.off, set.id]);

  /** Choose the next case: unseen ones first, then mostly the slowest ones. */
  const nextCase = useCallback(async () => {
    setDone(null);
    setPeek(false);
    setCurrent(null);
    const candidates = pool.length > 1 ? pool.filter((a) => a.id !== lastId.current) : pool;
    if (!candidates.length) return;
    const unseen = candidates.filter((a) => !saved.times[a.id]?.length);
    let alg: Algorithm;
    if (unseen.length) alg = pick(unseen);
    else {
      const slowFirst = [...candidates].sort((a, b) => avg(saved.times[b.id])! - avg(saved.times[a.id])!);
      alg = Math.random() < 0.6 ? pick(slowFirst.slice(0, Math.max(1, Math.ceil(slowFirst.length / 3)))) : pick(candidates);
    }
    lastId.current = alg.id;
    const { state, moves } = practiceState(alg);
    let setup: string[];
    try {
      // a short face-turn setup that doesn't give the algorithm away
      setup = await scrambleFor(state);
    } catch {
      setup = moves;
    }
    setCurrent({ alg, state, setup });
  }, [pool, saved.times]);

  // first case, and a new one whenever the chosen set changes
  const poolKey = pool.map((a) => a.id).join();
  useEffect(() => {
    if (!loaded) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start a round when the case list changes
    nextCase();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, poolKey]);

  const onDone = useCallback(
    (ms: number) => {
      if (!current) return;
      setDone({ ms });
      setSaved((s) => ({ ...s, times: { ...s.times, [current.alg.id]: [...(s.times[current.alg.id] ?? []), ms].slice(-5) } }));
    },
    [current],
  );
  const timer = useSpeedTimer({ inspection: false, onDone, enabled: !!current && !done });

  const toggleFamily = (f: string) =>
    setSaved((s) => {
      const key = `${set.id}:${f}`;
      const off = s.off.includes(key) ? s.off.filter((x) => x !== key) : [...s.off, key];
      // never switch everything off
      return all.some((a) => !off.includes(`${set.id}:${a.family}`)) ? { ...s, off } : s;
    });

  const seen = all.filter((a) => saved.times[a.id]?.length).sort((a, b) => avg(saved.times[b.id])! - avg(saved.times[a.id])!);

  return (
    <div className="mt-6 md:grid md:grid-cols-[1fr_340px] md:gap-6 md:items-start">
      <div>
        <div className="flex flex-wrap gap-1.5">
          {SETS.map((s) => (
            <button
              key={s.id}
              onClick={() => setSaved((x) => ({ ...x, set: s.id }))}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg ring-1 ${saved.set === s.id ? "bg-white/15 ring-white/25" : "ring-white/10 text-muted hover:text-fg"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        {families.length > 1 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {families.map((f) => {
              const on = !saved.off.includes(`${set.id}:${f}`);
              return (
                <button
                  key={f}
                  onClick={() => toggleFamily(f)}
                  aria-pressed={on}
                  className={`text-[11px] px-2.5 py-1 rounded-full ring-1 ${on ? "bg-cube-y/15 ring-cube-y/40 text-cube-y" : "ring-white/10 text-muted line-through"}`}
                >
                  {f}
                </button>
              );
            })}
          </div>
        )}
        <p className="text-xs text-muted mt-2">
          Practising {pool.length} of {all.length} cases. Cases you haven&apos;t tried come first, then the slow ones come up more often.
        </p>

        <section className="glass rounded-3xl p-4 mt-4 flex gap-4 items-center">
          <div className="flex-1 min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-muted mb-1">Set up · start from a solved cube, yellow on top, green in front</p>
            <p className="font-mono text-base md:text-lg leading-relaxed break-words min-h-[3.5rem]">
              {current ? current.setup.join(" ") : <span className="text-muted text-sm">Picking a case…</span>}
            </p>
            {current && !done && (
              <button className="text-xs text-cube-y mt-2" onClick={() => setPeek((p) => !p)}>
                {peek ? "Hide the algorithm" : "Forgot it? Show the algorithm"}
              </button>
            )}
            {current && (peek || done) && (
              <p className="text-sm mt-2">
                <span className="font-semibold">{current.alg.name}</span> <span className="font-mono text-cube-y/90 text-xs">{current.alg.moves}</span>
              </p>
            )}
          </div>
          {current &&
            (set.id === "f2l" ? (
              <F2LDiagram state={current.state} size={96} className="shrink-0" />
            ) : (
              <LastLayerDiagram state={current.state} mode={set.id} size={96} className="shrink-0" />
            ))}
        </section>

        <div className="mt-4">
          <TimerPad timer={timer} inspection={false} disabledText={!current ? "Getting the next case ready…" : done ? " " : undefined}>
            {done && current && (
              <div className="mt-2 text-sm">
                <p>
                  Your average on <span className="font-semibold">{current.alg.name}</span>: {formatTime(avg(saved.times[current.alg.id]))}
                </p>
                <button className="btn btn-primary px-6 py-2.5 mt-3 text-sm" onClick={nextCase}>
                  Next case →
                </button>
              </div>
            )}
          </TimerPad>
        </div>
      </div>

      <aside className="mt-6 md:mt-0 glass rounded-2xl p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Your slowest {set.id.toUpperCase()} cases</h2>
          <span className="text-[11px] text-muted">
            {seen.length}/{all.length} tried
          </span>
        </div>
        {seen.length === 0 ? (
          <p className="text-xs text-muted mt-2">Solve a few cases and your weakest ones will show up here.</p>
        ) : (
          <ul className="mt-2 divide-y divide-white/5">
            {seen.slice(0, 10).map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2">
                {set.id === "f2l" ? (
                  <F2LDiagram state={applyMoves(SOLVED, invertAlg(parseAlg(a.moves)))} size={40} />
                ) : (
                  <LastLayerDiagram state={applyMoves(SOLVED, invertAlg(parseAlg(a.moves)))} mode={set.id} size={40} />
                )}
                <span className="flex-1 text-sm">{a.name}</span>
                <span className="font-mono text-sm">{formatTime(avg(saved.times[a.id]))}</span>
                <span className="text-[10px] text-muted w-6 text-right">×{saved.times[a.id].length}</span>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Cross trainer                                                            */
/* ------------------------------------------------------------------------ */

const CROSS_STORE = "rulve:train:cross:v1";
/** whole-cube turn that puts a face on the bottom */
const TO_BOTTOM: Record<string, string> = { D: "", U: "x2", F: "x'", B: "x", R: "z", L: "z'" };

function CrossTrainer() {
  const [scramble, setScramble] = useState<string[] | null>(null);
  const [times, setTimes] = useState<number[]>([]);
  const [last, setLast] = useState<{ ms: number; penalty: Penalty } | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const t = JSON.parse(localStorage.getItem(CROSS_STORE) ?? "null") as { times: number[] } | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- loading saved data once on mount
      if (t?.times) setTimes(t.times);
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(CROSS_STORE, JSON.stringify({ times: times.slice(-200) }));
  }, [times, loaded]);

  const newScramble = useCallback(() => {
    setScramble(null);
    setLast(null);
    randomScrambleRS()
      .catch(() => randomScramble(20))
      .then(setScramble);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first scramble on mount
    newScramble();
  }, [newScramble]);

  const onDone = useCallback((ms: number, penalty: Penalty) => {
    setLast({ ms, penalty });
    if (penalty !== "dnf") setTimes((t) => [...t, ms + (penalty === "+2" ? 2000 : 0)]);
  }, []);
  const timer = useSpeedTimer({ inspection: true, onDone, enabled: !!scramble && !last });

  const state = useMemo(() => (scramble ? applyMoves(SOLVED, scramble) : null), [scramble]);
  const crosses = useMemo(() => {
    if (!state) return [];
    return (["D", "U", "F", "B", "R", "L"] as const).map((face) => {
      const rot = TO_BOTTOM[face];
      const held = rot ? applyMoves(state, parseAlg(rot)) : state;
      return { face, rot, color: centerColor(held, "D"), moves: optimalCrossFor(held), held };
    });
  }, [state]);
  const bestLen = Math.min(...crosses.map((c) => c.moves.length));
  const recent = times.slice(-12);

  return (
    <div className="mt-6 md:grid md:grid-cols-[1fr_340px] md:gap-6 md:items-start">
      <div>
        <div className="glass rounded-2xl p-4 text-sm leading-relaxed">
          <p className="font-semibold">How it works</p>
          <p className="text-muted mt-1">
            Fast cubers plan the whole cross in their head during the 15 seconds they get to look at the cube, then do it without stopping. Practise just that:
          </p>
          <ol className="text-muted mt-2 list-decimal pl-5 space-y-0.5">
            <li>Scramble your cube (yellow on top, green in front).</li>
            <li>Tap to start the 15 seconds and plan the white cross. Don&apos;t turn anything yet!</li>
            <li>Hold, let go, and build the cross as fast as you can. Stop the timer when it&apos;s done.</li>
            <li>Then see the shortest possible cross and compare.</li>
          </ol>
        </div>

        <section className="glass rounded-3xl p-4 mt-4 flex gap-4 items-center">
          <div className="flex-1 min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-muted mb-1">Scramble</p>
            <p className="font-mono text-base md:text-lg leading-relaxed break-words min-h-[3.5rem]">
              {scramble ? scramble.join(" ") : <span className="text-muted text-sm">Making a random scramble…</span>}
            </p>
          </div>
          {state && <CubeNet state={state} size={120} className="shrink-0 hidden sm:block" />}
        </section>

        <div className="mt-4">
          <TimerPad
            timer={timer}
            inspection
            finalText={last ? (last.penalty === "dnf" ? "DNF" : formatTime(last.ms + (last.penalty === "+2" ? 2000 : 0)) + (last.penalty === "+2" ? "+" : "")) : undefined}
            disabledText={!scramble ? "Waiting for the scramble…" : last ? " " : undefined}
          >
            {last && (
              <button className="btn btn-primary px-6 py-2.5 mt-2 text-sm" onClick={newScramble}>
                Next scramble →
              </button>
            )}
          </TimerPad>
        </div>

        {last && state && (
          <section className="mt-4 glass rounded-3xl p-4 fade-up">
            <h2 className="font-semibold">The shortest {COLOR_NAMES[crosses[0].color as 0]} cross: {crosses[0].moves.length} moves</h2>
            <CrossPlayer start={state} moves={crosses[0].moves} />
            <h3 className="mt-5 text-sm font-semibold">Every colour</h3>
            <p className="text-xs text-muted">
              Top cubers can start with any colour on the bottom (&quot;colour neutral&quot;). Here&apos;s how short each cross would be. Turn the whole cube first so that colour is on
              the bottom.
            </p>
            <ul className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {crosses.map((c) => (
                <li key={c.face} className={`rounded-xl p-2.5 ring-1 text-sm ${c.moves.length === bestLen ? "bg-cube-g/15 ring-cube-g/40" : "bg-white/5 ring-white/10"}`}>
                  <span className="font-semibold capitalize">{COLOR_NAMES[c.color as 0]}</span>
                  <span className="text-muted"> · {c.moves.length} moves</span>
                  <span className="block font-mono text-[11px] text-cube-y/90 mt-1 break-words">
                    {c.rot && <span className="text-[#8db4ff]">{c.rot} </span>}
                    {c.moves.join(" ") || "already done"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <aside className="mt-6 md:mt-0 glass rounded-2xl p-3">
        <h2 className="text-sm font-semibold">Your cross times</h2>
        {times.length === 0 ? (
          <p className="text-xs text-muted mt-2">No attempts yet.</p>
        ) : (
          <div className="mt-2 text-sm space-y-1">
            <p>
              Average of the last {recent.length}: <span className="font-mono font-semibold">{formatTime(avg(recent))}</span>
            </p>
            <p>
              Best: <span className="font-mono font-semibold">{formatTime(Math.min(...times))}</span>
            </p>
            <p className="text-xs text-muted">{times.length} attempts</p>
            <p className="text-xs text-muted pt-2">Goal: get your cross under 3 seconds, the way top cubers do!</p>
          </div>
        )}
      </aside>
    </div>
  );
}

/** Small 3D player for a move sequence. */
function CrossPlayer({ start, moves }: { start: CubeState; moves: string[] }) {
  const cube = useRef<CubeViewHandle>(null);
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const shown = useMemo(() => applyMoves(start, moves.slice(0, pos)), [start, moves, pos]);
  const play = async () => {
    setPlaying(true);
    let p = 0;
    setPos(0);
    await new Promise((r) => setTimeout(r, 300));
    while (p < moves.length) {
      await cube.current?.animate(moves[p], 450);
      p++;
      setPos(p);
    }
    setPlaying(false);
  };
  return (
    <div className="mt-3">
      <div className="relative h-56">
        <CubeView ref={cube} state={shown} highlight={null} className="absolute inset-0" />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {moves.map((m, i) => (
          <span key={i} className={`move-chip text-xs ${i === pos ? "bg-cube-y text-black" : i < pos ? "bg-white/5 text-white/45" : "bg-white/10"}`}>
            {m}
          </span>
        ))}
        <button className="btn btn-ghost px-4 py-1.5 text-xs ml-auto" onClick={play} disabled={playing}>
          {pos >= moves.length && pos > 0 ? "Watch again" : "Watch it"}
        </button>
      </div>
    </div>
  );
}
