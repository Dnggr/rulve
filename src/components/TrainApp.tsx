"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import CubeNet from "./CubeNet";
import CubeView, { type CubeViewHandle } from "./CubeView";
import F2LDiagram from "./F2LDiagram";
import LastLayerDiagram from "./LastLayerDiagram";
import SiteNav from "./SiteNav";
import { Icon } from "./ui";
import TimerPad from "./TimerPad";
import { useSpeedTimer } from "./useSpeedTimer";
import { algsInGroup, type AlgGroup, type Algorithm } from "@/lib/cube/algorithms";
import { optimalCrossFor } from "@/lib/cube/beginner";
import { COLOR_NAMES, applyMoves, centerColor, invertAlg, parseAlg, randomScramble, solvedState, type CubeState } from "@/lib/cube/model";
import { randomScrambleRS, scrambleFor, warmSolver } from "@/lib/solver/client";
import { formatAverage, formatTime, type Penalty } from "@/lib/timer/stats";
import { isDue, review, type Grade } from "@/lib/srs";
import { useDeck } from "./useDeck";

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
        <p className="text-sm text-muted mt-1">Short drills for the parts of a solve that make you fast. Your times are saved on this device only (<Link href="/#backup" className="text-cube-y">back up</Link>).</p>
        <div className="mt-4 grid grid-cols-2 gap-2 max-w-2xl" role="tablist" aria-label="Trainer">
          {(
            [
              ["cases", "Case trainer", "Drill one algorithm at a time against the clock"],
              ["cross", "Cross trainer", "Plan the white cross in your head, then build it"],
            ] as const
          ).map(([id, label, sub]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`text-left rounded-2xl p-3 md:p-4 ring-1 transition ${tab === id ? "bg-cube-y/10 ring-cube-y/60" : "glass ring-white/10 hover:bg-white/8"}`}
            >
              <span className={`block text-sm md:text-base font-semibold ${tab === id ? "text-cube-y" : ""}`}>{label}</span>
              <span className="block text-xs text-muted mt-0.5 leading-snug">{sub}</span>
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

const SETS: { id: "pll" | "oll" | "f2l"; label: string; sub: string; group: AlgGroup }[] = [
  { id: "pll", label: "PLL", sub: "Finish the cube · 21 cases", group: "pll" },
  { id: "oll", label: "OLL", sub: "Make the top yellow · 57 cases", group: "oll" },
  { id: "f2l", label: "F2L", sub: "Corner and edge pairs · 41 cases", group: "f2l" },
];

/** Collapsible "how it works" box, open until the user has some attempts. */
function HowTo({ title, open, onToggle, steps }: { title: string; open: boolean; onToggle: () => void; steps: React.ReactNode[] }) {
  return (
    <div className="glass rounded-2xl text-sm">
      <button className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left" onClick={onToggle} aria-expanded={open}>
        <span className="font-semibold">{title}</span>
        <span className="text-xs text-cube-y shrink-0">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <ol className="px-4 pb-4 -mt-1 space-y-2">
          {steps.map((st, i) => (
            <li key={i} className="flex gap-3 text-muted leading-relaxed">
              <span className="shrink-0 w-6 h-6 rounded-full bg-white/10 text-fg text-xs font-semibold grid place-items-center">{i + 1}</span>
              <span>{st}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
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
  const [current, setCurrent] = useState<{ alg: Algorithm; state: CubeState; setup: string[]; due: boolean } | null>(null);
  const { deck, setDeck, loaded: deckLoaded } = useDeck();
  const [done, setDone] = useState<{ ms: number; best: boolean } | null>(null);
  const [peek, setPeek] = useState(false);
  const [help, setHelp] = useState<boolean | null>(null); // null = decide from whether there are times yet
  const [confirmReset, setConfirmReset] = useState(false);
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

  /** Choose the next case: ones due for review first, then unseen ones, then mostly the slowest ones. */
  const nextCase = useCallback(async (wanted?: Algorithm) => {
    setDone(null);
    setPeek(false);
    setCurrent(null);
    const candidates = pool.length > 1 ? pool.filter((a) => a.id !== lastId.current) : pool;
    if (!candidates.length && !wanted) return;
    const unseen = candidates.filter((a) => !saved.times[a.id]?.length);
    const now = Date.now();
    const due = candidates.filter((a) => isDue(deck[a.id], now)).sort((a, b) => deck[a.id].due - deck[b.id].due);
    let alg: Algorithm;
    if (wanted) alg = wanted;
    else if (due.length) alg = due[0];
    else if (unseen.length) alg = pick(unseen);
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
    setCurrent({ alg, state, setup, due: isDue(deck[alg.id], Date.now()) });
  }, [pool, saved.times, deck]);

  // first case, and a new one whenever the chosen set changes
  const poolKey = pool.map((a) => a.id).join();
  useEffect(() => {
    if (!loaded || !deckLoaded) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start a round when the case list changes
    nextCase();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, deckLoaded, poolKey]);

  const onDone = useCallback(
    (ms: number) => {
      if (!current) return;
      const id = current.alg.id;
      const before = saved.times[id] ?? [];
      setDone({ ms, best: before.length > 0 && ms < Math.min(...before) });
      setSaved((s) => ({ ...s, times: { ...s.times, [id]: [...(s.times[id] ?? []), ms].slice(-5) } }));
      // update the review schedule: peeking means you forgot it, a much slower time than usual means it was hard.
      // Drilling a case again before it's due doesn't push it further out.
      const card = deck[id];
      const prev = avg(before);
      const g: Grade = peek ? "again" : prev !== null && ms > prev * 1.3 ? "hard" : "good";
      if (g === "again" || !card || isDue(card)) setDeck((d) => ({ ...d, [id]: review(d[id], g) }));
    },
    [current, saved.times, deck, setDeck, peek],
  );
  const timer = useSpeedTimer({ inspection: false, onDone, enabled: !!current && !done });

  const toggleFamily = (f: string) =>
    setSaved((s) => {
      const key = `${set.id}:${f}`;
      const off = s.off.includes(key) ? s.off.filter((x) => x !== key) : [...s.off, key];
      // never switch everything off
      return all.some((a) => !off.includes(`${set.id}:${a.family}`)) ? { ...s, off } : s;
    });

  const seenCount = all.filter((a) => saved.times[a.id]?.length).length;
  const seen = all.filter((a) => saved.times[a.id]?.length).sort((a, b) => avg(saved.times[b.id])! - avg(saved.times[a.id])!);

  return (
    <div className="mt-6 md:grid md:grid-cols-[1fr_340px] md:gap-6 md:items-start">
      <div>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="What to practise">
          {SETS.map((s) => (
            <button
              key={s.id}
              role="radio"
              aria-checked={saved.set === s.id}
              onClick={() => setSaved((x) => ({ ...x, set: s.id }))}
              className={`text-left rounded-xl px-3 py-2 ring-1 transition ${saved.set === s.id ? "bg-white/12 ring-white/30" : "ring-white/10 text-muted hover:text-fg"}`}
            >
              <span className="block text-sm font-semibold">{s.label}</span>
              <span className="hidden sm:block text-[11px] leading-snug opacity-80">{s.sub}</span>
              <span className="block sm:hidden text-[11px] opacity-80">{s.sub.split(" · ")[1]}</span>
            </button>
          ))}
        </div>
        {families.length > 1 && (
          <details className="group mt-3 glass rounded-2xl px-4 py-3 text-sm">
            <summary className="cursor-pointer list-none flex items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
              <span>
                Practising <span className="font-semibold">{pool.length}</span> of {all.length} cases
              </span>
              <span className="text-xs text-cube-y shrink-0 group-open:hidden">Choose groups</span>
              <span className="text-xs text-cube-y shrink-0 hidden group-open:inline">Done</span>
            </summary>
            <p className="mt-3 text-xs text-muted leading-relaxed">
              Cases due for review come first, then ones you haven&apos;t tried. After that, your slowest ones come up more often.
            </p>
            <div className="flex items-center gap-2 mt-2 text-xs text-muted">
              <span>Tap a group to switch it off.</span>
              {saved.off.some((k) => k.startsWith(`${set.id}:`)) && (
                <button className="text-cube-y ml-auto" onClick={() => setSaved((x) => ({ ...x, off: x.off.filter((k) => !k.startsWith(`${set.id}:`)) }))}>
                  Turn all on
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {families.map((f) => {
                const on = !saved.off.includes(`${set.id}:${f}`);
                return (
                  <button
                    key={f}
                    onClick={() => toggleFamily(f)}
                    aria-pressed={on}
                    className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full ring-1 ${on ? "bg-cube-y/15 ring-cube-y/40 text-cube-y" : "ring-white/10 text-muted"}`}
                  >
                    {on && <Icon.Check width={12} height={12} />}
                    {f}
                  </button>
                );
              })}
            </div>
          </details>
        )}
        <div className="mt-4">
          <HowTo
            title="How the case trainer works"
            open={help ?? (loaded && seenCount === 0)}
            onToggle={() => setHelp(!(help ?? (loaded && seenCount === 0)))}
            steps={[
              "Start with a solved cube. Hold it with yellow on top and green facing you.",
              "Do the set-up moves below. Your cube now shows the same case as the picture.",
              <>
                <span className="pointer-fine:hidden">Touch and hold the timer</span>
                <span className="pointer-coarse:hidden">Hold the space bar</span>, let go when it turns green, solve the case, then stop the timer.
              </>,
              "Can't remember the algorithm? Show it, or skip to another case. Nothing is recorded until you stop the timer.",
            ]}
          />
        </div>

        <section className="glass rounded-3xl p-4 mt-4 flex gap-4 items-center">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted mb-1">
              <span className="text-fg font-semibold">Set-up moves.</span> From a solved cube, yellow on top, green in front.
              {current?.due && <span className="ml-2 rounded-md bg-cube-b/25 text-[#8db4ff] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider">Review</span>}
            </p>
            <p className="font-mono text-base md:text-lg leading-relaxed break-words min-h-[3.5rem]">
              {current ? current.setup.join(" ") : <span className="text-muted text-sm">Picking a case…</span>}
            </p>
            {current && !done && (
              <div className="flex flex-wrap gap-2 mt-2">
                <button className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => setPeek((p) => !p)} aria-expanded={peek}>
                  {peek ? "Hide the algorithm" : "Show the algorithm"}
                </button>
                <button className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => nextCase()}>
                  Skip this case
                </button>
              </div>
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
                {done.best && <p className="font-semibold text-[#5ee39a] pop">Your fastest {current.alg.name} yet!</p>}
                <p>
                  Your average on <span className="font-semibold">{current.alg.name}</span>: {formatAverage(avg(saved.times[current.alg.id]))}
                </p>
                <div className="flex flex-wrap justify-center gap-2 mt-3">
                  <button className="btn btn-primary px-6 py-2.5 text-sm" onClick={() => nextCase()}>
                    Next case
                  </button>
                  <button className="btn btn-ghost px-4 py-2.5 text-sm" onClick={() => nextCase(current.alg)}>
                    Same one again
                  </button>
                </div>
              </div>
            )}
          </TimerPad>
        </div>
      </div>

      <aside className="mt-6 md:mt-0 glass rounded-2xl p-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Your slowest {set.label} cases</h2>
          <span className="text-[11px] text-muted">
            {seen.length} of {all.length} tried
          </span>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-white/8 overflow-hidden" aria-hidden>
          <div className="h-full rounded-full bg-cube-g transition-[width] duration-300" style={{ width: `${(seen.length / all.length) * 100}%` }} />
        </div>
        {seen.length === 0 ? (
          <p className="text-xs text-muted mt-3 leading-relaxed">Time a few cases and the ones that slow you down will be listed here, slowest first, so you know what to work on.</p>
        ) : (
          <>
            <ul className="mt-2 divide-y divide-white/5">
              {seen.slice(0, 10).map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-2">
                  {set.id === "f2l" ? (
                    <F2LDiagram state={applyMoves(SOLVED, invertAlg(parseAlg(a.moves)))} size={40} />
                  ) : (
                    <LastLayerDiagram state={applyMoves(SOLVED, invertAlg(parseAlg(a.moves)))} mode={set.id} size={40} />
                  )}
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm truncate">{a.name}</span>
                    <span className="block text-[11px] text-muted">
                      {saved.times[a.id].length} {saved.times[a.id].length === 1 ? "try" : "tries"}
                    </span>
                  </span>
                  <span className="font-mono text-sm">{formatAverage(avg(saved.times[a.id]))}</span>
                  <button className="btn btn-ghost px-2.5 py-1.5 text-xs" onClick={() => nextCase(a)} aria-label={`Practise ${a.name} now`}>
                    Practise
                  </button>
                </li>
              ))}
            </ul>
            {confirmReset ? (
              <div className="mt-3 flex items-center gap-3 text-xs">
                <span>Delete your {set.label} times?</span>
                <button
                  className="text-[#ff8da1] font-semibold"
                  onClick={() => {
                    const ids = new Set(all.map((a) => a.id));
                    setSaved((x) => ({ ...x, times: Object.fromEntries(Object.entries(x.times).filter(([id]) => !ids.has(id))) }));
                    setConfirmReset(false);
                  }}
                >
                  Yes, delete
                </button>
                <button className="text-muted" onClick={() => setConfirmReset(false)}>
                  Keep them
                </button>
              </div>
            ) : (
              <button className="mt-3 text-xs text-muted hover:text-fg" onClick={() => setConfirmReset(true)}>
                Reset my {set.label} times
              </button>
            )}
          </>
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
  const [help, setHelp] = useState<boolean | null>(null);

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
        <HowTo
          title="How the cross trainer works"
          open={help ?? (loaded && times.length === 0)}
          onToggle={() => setHelp(!(help ?? (loaded && times.length === 0)))}
          steps={[
            "Fast cubers plan the whole cross in their head before they turn anything. This drill practises just that.",
            "Mix up your cube with the scramble below, holding yellow on top and green in front.",
            <>
              <span className="pointer-fine:hidden">Tap the timer</span>
              <span className="pointer-coarse:hidden">Press space</span> to start 15 seconds of looking. Plan the white cross. Don&apos;t turn anything yet!
            </>,
            "Hold, let go, and build the cross without stopping. Stop the timer when the cross is done.",
            "Then watch the shortest possible cross and compare it with what you did.",
          ]}
        />

        <section className="glass rounded-3xl p-4 mt-4 flex gap-4 items-center">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted mb-1">
              <span className="text-fg font-semibold">Scramble.</span> Yellow on top, green in front.
            </p>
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
              <button className="btn btn-primary px-6 py-2.5 mt-3 text-sm" onClick={newScramble}>
                Next scramble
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
          <p className="text-xs text-muted mt-2 leading-relaxed">No attempts yet. After your first cross, your best and average times show up here.</p>
        ) : (
          <>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {[
                ["Best", formatTime(Math.min(...times))],
                [`Avg of last ${recent.length}`, formatAverage(avg(recent))],
                ["Attempts", String(times.length)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-white/5 p-2.5">
                  <p className="text-[11px] text-muted">{label}</p>
                  <p className="font-mono font-semibold mt-0.5">{value}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted mt-3 leading-relaxed">A good goal: a cross in under 3 seconds, like top cubers.</p>
          </>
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
