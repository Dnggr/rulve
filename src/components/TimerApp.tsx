"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CubeNet from "./CubeNet";
import SiteNav from "./SiteNav";
import TimesChart from "./TimesChart";
import { useSpeedTimer } from "./useSpeedTimer";
import { applyMoves, randomScramble, solvedState } from "@/lib/cube/model";
import { randomScrambleRS, warmSolver } from "@/lib/solver/client";
import { averageOf, bestAverage, bestSingle, formatSolve, formatTime, mean, type Penalty, type Solve } from "@/lib/timer/stats";

const STORE = "rulve:timer:v1";
const MAX_SOLVES = 1000;

interface Saved {
  solves: Solve[];
  inspection: boolean;
}

/** Fetch an official-style scramble, falling back to random moves if the worker fails. */
async function getScramble(): Promise<string[]> {
  try {
    return await randomScrambleRS();
  } catch {
    return randomScramble(20);
  }
}

export default function TimerApp() {
  const [solves, setSolves] = useState<Solve[]>([]);
  const [inspection, setInspection] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [scramble, setScramble] = useState<string[] | null>(null);
  const next = useRef<Promise<string[]> | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as Saved | null;
      if (saved) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- loading saved data once on mount
        setSolves(saved.solves ?? []);
        setInspection(!!saved.inspection);
      }
    } catch {}
    setLoaded(true);
    warmSolver();
    getScramble().then(setScramble);
    next.current = getScramble();
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORE, JSON.stringify({ solves: solves.slice(-MAX_SOLVES), inspection } satisfies Saved));
  }, [solves, inspection, loaded]);

  const newScramble = useCallback(() => {
    setScramble(null);
    const p = next.current ?? getScramble();
    next.current = getScramble();
    p.then(setScramble);
  }, []);

  const onDone = useCallback(
    (ms: number, penalty: Penalty) => {
      setSolves((s) => [...s, { id: crypto.randomUUID(), ms, penalty, scramble: (scramble ?? []).join(" "), at: Date.now() }]);
      newScramble();
    },
    [scramble, newScramble],
  );

  const timer = useSpeedTimer({ inspection, onDone, enabled: !!scramble && !confirmClear });
  const focus = timer.phase !== "idle" && timer.phase !== "stopped";

  const setPenalty = (id: string, p: Penalty) => setSolves((s) => s.map((x) => (x.id === id ? { ...x, penalty: x.penalty === p ? "ok" : p } : x)));
  const remove = (id: string) => setSolves((s) => s.filter((x) => x.id !== id));
  const last = solves[solves.length - 1];

  const stats = useMemo(
    () => [
      { label: "Best", value: formatTime(bestSingle(solves)) },
      { label: "Ao5", value: formatTime(averageOf(solves, 5)), hint: `best ${formatTime(bestAverage(solves, 5))}` },
      { label: "Ao12", value: formatTime(averageOf(solves, 12)), hint: `best ${formatTime(bestAverage(solves, 12))}` },
      { label: "Mean", value: formatTime(mean(solves)), hint: `${solves.length} solves` },
    ],
    [solves],
  );

  const scrambledState = useMemo(() => (scramble ? applyMoves(solvedState(), scramble) : null), [scramble]);

  // what the big display shows
  let big = formatTime(timer.display);
  let tone = "text-fg";
  if (timer.inspectLeft !== null) {
    const left = timer.inspectLeft;
    big = left > 0 ? String(Math.ceil(left)) : left > -2 ? "+2" : "DNF";
    tone = left > 3 ? "text-cube-y" : "text-[#ff8da1]";
  }
  if (timer.phase === "holding") tone = "text-[#ff5c7a]";
  if (timer.phase === "ready") tone = "text-[#3ddc84]";
  if (timer.phase === "stopped" && last) big = formatSolve(last);

  const hint =
    timer.phase === "idle" || timer.phase === "stopped"
      ? inspection
        ? "Tap (or press space) to start your 15 s inspection"
        : "Hold space (or touch and hold) until it turns green, then let go"
      : timer.phase === "inspecting"
        ? "Look at the cube. Hold to get ready"
        : timer.phase === "holding"
          ? "Keep holding…"
          : timer.phase === "ready"
            ? "Let go to start!"
            : "Tap anywhere or press any key to stop";

  return (
    <main className="flex-1 w-full">
      {!focus && <SiteNav active="/timer" />}

      <div className="mx-auto max-w-6xl px-4 md:px-5 pb-16 md:grid md:grid-cols-[1fr_360px] md:gap-6 md:items-start">
        <div>
          {/* scramble */}
          {!focus && (
            <section className="glass rounded-3xl p-4 mt-3 flex gap-4 items-center">
              <div className="flex-1 min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted mb-1">Scramble · yellow on top, green in front</p>
                <p className="font-mono text-base md:text-lg leading-relaxed break-words min-h-[3.5rem]">
                  {scramble ? scramble.join(" ") : <span className="text-muted text-sm">Making a random scramble…</span>}
                </p>
                <button className="text-xs text-cube-y mt-2" onClick={newScramble}>
                  New scramble ↻
                </button>
              </div>
              {scrambledState && <CubeNet state={scrambledState} size={128} className="shrink-0 hidden sm:block" />}
            </section>
          )}

          {/* the timer itself: the whole area is the touch target */}
          <section
            {...timer.bind}
            className={`select-none touch-none flex flex-col items-center justify-center text-center rounded-3xl ${
              focus ? "fixed inset-0 z-50 bg-bg" : "mt-4 min-h-[34vh] md:min-h-[46vh] glass"
            }`}
            aria-live="polite"
          >
            <p className={`font-mono font-bold tabular-nums tracking-tight transition-colors ${tone} ${focus ? "text-7xl md:text-9xl" : "text-6xl md:text-8xl"}`}>{big}</p>
            <p className="text-xs md:text-sm text-muted mt-3 px-6">{scramble ? hint : "Waiting for the scramble…"}</p>
            {focus && timer.phase !== "running" && (
              <button className="mt-8 text-xs text-muted underline" onClick={timer.cancel}>
                Cancel (Esc)
              </button>
            )}
            {!focus && timer.phase === "stopped" && last && (
              <div className="flex gap-2 mt-4">
                {(["+2", "dnf"] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPenalty(last.id, p)}
                    className={`text-xs font-semibold rounded-lg px-3 py-1.5 ring-1 ${last.penalty === p ? "bg-[#ff3b5c]/25 ring-[#ff3b5c]" : "bg-white/5 ring-white/10"}`}
                  >
                    {p === "dnf" ? "DNF" : "+2"}
                  </button>
                ))}
                <button onClick={() => remove(last.id)} className="text-xs rounded-lg px-3 py-1.5 bg-white/5 ring-1 ring-white/10 text-muted">
                  Delete
                </button>
              </div>
            )}
          </section>

          {scrambledState && !focus && (
            <div className="sm:hidden flex justify-center mt-3">
              <CubeNet state={scrambledState} size={180} />
            </div>
          )}
        </div>

        {/* stats */}
        {!focus && (
          <aside className="mt-4 md:mt-3 space-y-4">
            <div className="grid grid-cols-4 md:grid-cols-2 gap-2">
              {stats.map((s) => (
                <div key={s.label} className="glass rounded-2xl p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted">{s.label}</p>
                  <p className="font-mono font-semibold text-base md:text-xl mt-0.5">{s.value}</p>
                  {s.hint && <p className="text-[10px] text-muted mt-0.5 hidden md:block">{s.hint}</p>}
                </div>
              ))}
            </div>

            <div className="glass rounded-2xl p-3">
              <TimesChart solves={solves} />
            </div>

            <div className="glass rounded-2xl p-3">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-semibold">Solves</h2>
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input type="checkbox" checked={inspection} onChange={(e) => setInspection(e.target.checked)} className="accent-[#ffd60a]" />
                  15 s inspection
                </label>
              </div>
              {solves.length === 0 ? (
                <p className="text-xs text-muted py-2">No solves yet. Scramble your cube with the moves above, then go!</p>
              ) : (
                <table className="w-full text-sm">
                  <caption className="sr-only">Your solves, newest first</caption>
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-muted text-left">
                      <th className="font-normal py-1">#</th>
                      <th className="font-normal">Time</th>
                      <th className="font-normal">Ao5</th>
                      <th className="font-normal sr-only">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {solves
                      .map((s, i) => ({ s, i }))
                      .slice(-30)
                      .reverse()
                      .map(({ s, i }) => (
                        <tr key={s.id} className="border-t border-white/5" title={s.scramble}>
                          <td className="py-1.5 text-muted text-xs">{i + 1}</td>
                          <td className="font-mono">{formatSolve(s)}</td>
                          <td className="font-mono text-muted">{formatTime(averageOf(solves.slice(0, i + 1), 5))}</td>
                          <td className="text-right whitespace-nowrap">
                            <button onClick={() => setPenalty(s.id, "+2")} className={`text-[11px] px-1.5 ${s.penalty === "+2" ? "text-[#ff8da1]" : "text-muted"}`}>
                              +2
                            </button>
                            <button onClick={() => setPenalty(s.id, "dnf")} className={`text-[11px] px-1.5 ${s.penalty === "dnf" ? "text-[#ff8da1]" : "text-muted"}`}>
                              DNF
                            </button>
                            <button onClick={() => remove(s.id)} className="text-[11px] px-1.5 text-muted" aria-label={`Delete solve ${i + 1}`}>
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}
              {solves.length > 0 &&
                (confirmClear ? (
                  <div className="mt-3 flex items-center gap-2 text-xs">
                    <span>Delete all {solves.length} solves?</span>
                    <button
                      className="text-[#ff8da1] font-semibold"
                      onClick={() => {
                        setSolves([]);
                        setConfirmClear(false);
                      }}
                    >
                      Yes, delete
                    </button>
                    <button className="text-muted" onClick={() => setConfirmClear(false)}>
                      Keep them
                    </button>
                  </div>
                ) : (
                  <button className="mt-3 text-xs text-muted hover:text-fg" onClick={() => setConfirmClear(true)}>
                    Clear all solves
                  </button>
                ))}
              <p className="text-[10px] text-muted mt-3">Saved on this device only.</p>
            </div>
          </aside>
        )}
      </div>
    </main>
  );
}
