"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import CubeNet from "./CubeNet";
import SiteNav from "./SiteNav";
import TimesChart from "./TimesChart";
import { StartHint, StopHint } from "./TimerPad";
import { useSpeedTimer } from "./useSpeedTimer";
import { applyMoves, randomScramble, solvedState } from "@/lib/cube/model";
import { randomScrambleRS, warmSolver } from "@/lib/solver/client";
import { averageOf, bestAverage, bestSingle, formatSolve, formatTime, mean, result, type Penalty, type Solve } from "@/lib/timer/stats";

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
  const [openId, setOpenId] = useState<string | null>(null);
  const [newBest, setNewBest] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  /** the solves as they were before the last delete, so it can be undone */
  const [undo, setUndo] = useState<{ solves: Solve[]; text: string } | null>(null);
  const undoTimer = useRef<number | null>(null);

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
      const solve: Solve = { id: crypto.randomUUID(), ms, penalty, scramble: (scramble ?? []).join(" "), at: Date.now() };
      const before = bestSingle(solves);
      setNewBest(before !== null && result(solve) < before);
      setSolves((s) => [...s, solve]);
      newScramble();
    },
    [scramble, newScramble, solves],
  );

  const timer = useSpeedTimer({ inspection, onDone, enabled: !!scramble && !confirmClear });
  const focus = timer.phase !== "idle" && timer.phase !== "stopped";

  const setPenalty = (id: string, p: Penalty) => setSolves((s) => s.map((x) => (x.id === id ? { ...x, penalty: x.penalty === p ? "ok" : p } : x)));
  const offerUndo = (text: string) => {
    setUndo({ solves, text });
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), 7000);
  };
  const remove = (id: string) => {
    offerUndo("Solve deleted");
    setSolves((s) => s.filter((x) => x.id !== id));
  };
  const copy = (text: string, key: string) => {
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(key);
        setTimeout(() => setCopied(null), 1500);
      },
      () => {},
    );
  };
  const last = solves[solves.length - 1];

  const stats = useMemo(
    () => [
      { label: "Best", value: formatTime(bestSingle(solves)), hint: "fastest solve" },
      { label: "Avg of 5", value: formatTime(averageOf(solves, 5)), hint: solves.length < 5 ? `${5 - solves.length} more to go` : `best ${formatTime(bestAverage(solves, 5))}` },
      { label: "Avg of 12", value: formatTime(averageOf(solves, 12)), hint: solves.length < 12 ? `${12 - solves.length} more to go` : `best ${formatTime(bestAverage(solves, 12))}` },
      { label: "Mean", value: formatTime(mean(solves)), hint: `${solves.length} ${solves.length === 1 ? "solve" : "solves"}` },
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
      ? <StartHint inspection={inspection} />
      : timer.phase === "inspecting"
        ? "Look at the cube. Hold to get ready"
        : timer.phase === "holding"
          ? "Keep holding…"
          : timer.phase === "ready"
            ? "Let go to start!"
            : <StopHint />;

  return (
    <main className="flex-1 w-full">
      {!focus && <SiteNav active="/timer" />}

      <div className="mx-auto max-w-6xl px-4 md:px-5 pb-28 md:pb-16 md:grid md:grid-cols-[1fr_360px] md:gap-6 md:items-start">
        <div>
          {/* scramble */}
          {!focus && (
            <section className="glass rounded-3xl p-4 mt-3 flex gap-4 items-center">
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted mb-1">
                  <span className="text-fg font-semibold">Scramble.</span> Hold yellow on top and green in front, then do these turns.
                </p>
                <p className="font-mono text-base md:text-lg leading-relaxed break-words min-h-[3.5rem]">
                  {scramble ? scramble.join(" ") : <span className="text-muted text-sm">Making a random scramble…</span>}
                </p>
                <div className="flex gap-2 mt-2">
                  <button className="btn btn-ghost px-3 py-1.5 text-xs" onClick={newScramble}>
                    New scramble
                  </button>
                  <button className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => scramble && copy(scramble.join(" "), "scramble")} disabled={!scramble}>
                    {copied === "scramble" ? "Copied" : "Copy"}
                  </button>
                </div>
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
            {!focus && timer.phase === "stopped" && last && newBest && last.penalty === "ok" && (
              <p className="mt-3 text-sm font-semibold text-[#5ee39a] pop">New personal best!</p>
            )}
            {!focus && timer.phase === "stopped" && last && (
              <div className="flex gap-2 mt-4">
                {(["+2", "dnf"] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPenalty(last.id, p)}
                    className={`text-xs font-semibold rounded-lg px-3.5 py-2 ring-1 ${last.penalty === p ? "bg-[#ff3b5c]/25 ring-[#ff3b5c]" : "bg-white/5 ring-white/10"}`}
                    aria-pressed={last.penalty === p}
                    title={p === "dnf" ? "Did not finish: this solve doesn't count" : "Add a 2 second penalty (the cube was one turn away)"}
                  >
                    {p === "dnf" ? "DNF" : "+2"}
                  </button>
                ))}
                <button onClick={() => remove(last.id)} className="text-xs rounded-lg px-3.5 py-2 bg-white/5 ring-1 ring-white/10 text-muted">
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
                <div key={s.label} className="glass rounded-2xl p-2.5 md:p-3">
                  <p className="text-[11px] text-muted whitespace-nowrap">{s.label}</p>
                  <p className="font-mono font-semibold text-base md:text-xl mt-0.5">{s.value}</p>
                  <p className="text-[10px] text-muted mt-0.5 hidden md:block">{s.hint}</p>
                </div>
              ))}
            </div>

            <details className="group glass rounded-2xl px-3 py-2.5 text-xs">
              <summary className="cursor-pointer list-none flex items-center justify-between text-muted hover:text-fg [&::-webkit-details-marker]:hidden">
                What do these numbers mean?
                <span className="group-open:rotate-90 transition-transform" aria-hidden>
                  ›
                </span>
              </summary>
              <dl className="mt-2 space-y-2 text-muted leading-relaxed">
                <div>
                  <dt className="text-fg font-semibold inline">Avg of 5. </dt>
                  <dd className="inline">Your last 5 solves, with the fastest and slowest thrown out, then the middle 3 averaged. It&apos;s how competitions rank people, so one lucky or unlucky solve doesn&apos;t count.</dd>
                </div>
                <div>
                  <dt className="text-fg font-semibold inline">Avg of 12. </dt>
                  <dd className="inline">The same idea over your last 12 solves.</dd>
                </div>
                <div>
                  <dt className="text-fg font-semibold inline">Mean. </dt>
                  <dd className="inline">The plain average of every solve.</dd>
                </div>
                <div>
                  <dt className="text-fg font-semibold inline">+2. </dt>
                  <dd className="inline">Adds 2 seconds. Use it if the cube was one turn away from solved when you stopped.</dd>
                </div>
                <div>
                  <dt className="text-fg font-semibold inline">DNF. </dt>
                  <dd className="inline">&ldquo;Did not finish&rdquo;. The solve stays in the list but doesn&apos;t count as a time.</dd>
                </div>
              </dl>
            </details>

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
                <ol className="text-xs text-muted py-2 space-y-1.5 list-decimal pl-4 leading-relaxed">
                  <li>Mix up your cube using the scramble moves.</li>
                  <li>
                    <span className="pointer-fine:hidden">Put the cube down, then touch and hold the big timer.</span>
                    <span className="pointer-coarse:hidden">Put the cube down, then hold the space bar.</span> Let go when it turns green.
                  </li>
                  <li>
                    Solve it, then <span className="pointer-fine:hidden">tap anywhere</span>
                    <span className="pointer-coarse:hidden">press any key</span> to stop. Your times show up here.
                  </li>
                </ol>
              ) : (
                <table className="w-full text-sm">
                  <caption className="sr-only">Your solves, newest first</caption>
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-muted text-left">
                      <th className="font-normal py-1">#</th>
                      <th className="font-normal">Time</th>
                      <th className="font-normal">Avg of 5</th>
                      <th className="font-normal sr-only">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {solves
                      .map((s, i) => ({ s, i }))
                      .slice(-30)
                      .reverse()
                      .map(({ s, i }) => (
                        <Fragment key={s.id}>
                          <tr className="border-t border-white/5">
                            <td className="py-1.5 text-muted text-xs">{i + 1}</td>
                            <td>
                              <button
                                className="font-mono py-1.5 pr-2 hover:text-cube-y"
                                onClick={() => setOpenId(openId === s.id ? null : s.id)}
                                aria-expanded={openId === s.id}
                                title="Show the scramble for this solve"
                              >
                                {formatSolve(s)}
                              </button>
                            </td>
                            <td className="font-mono text-muted">{formatTime(averageOf(solves.slice(0, i + 1), 5))}</td>
                            <td className="text-right whitespace-nowrap">
                              <button onClick={() => setPenalty(s.id, "+2")} aria-pressed={s.penalty === "+2"} className={`text-xs px-2.5 py-2 ${s.penalty === "+2" ? "text-[#ff8da1] font-semibold" : "text-muted hover:text-fg"}`}>
                                +2
                              </button>
                              <button onClick={() => setPenalty(s.id, "dnf")} aria-pressed={s.penalty === "dnf"} className={`text-xs px-2.5 py-2 ${s.penalty === "dnf" ? "text-[#ff8da1] font-semibold" : "text-muted hover:text-fg"}`}>
                                DNF
                              </button>
                              <button onClick={() => remove(s.id)} className="text-xs px-2.5 py-2 text-muted hover:text-fg" aria-label={`Delete solve ${i + 1}`}>
                                ✕
                              </button>
                            </td>
                          </tr>
                          {openId === s.id && (
                            <tr>
                              <td colSpan={4} className="pb-3">
                                <div className="rounded-xl bg-white/5 p-2.5 text-xs">
                                  <p className="text-muted">{new Date(s.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</p>
                                  <p className="font-mono mt-1 break-words leading-relaxed">{s.scramble || "No scramble saved"}</p>
                                  {s.scramble && (
                                    <button className="text-cube-y mt-1.5" onClick={() => copy(s.scramble, s.id)}>
                                      {copied === s.id ? "Copied" : "Copy scramble"}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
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
                        offerUndo(`${solves.length} solves deleted`);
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
              {solves.length > 30 && <p className="text-[11px] text-muted mt-3">Showing your latest 30 of {solves.length}.</p>}
              <p className="text-[11px] text-muted mt-3">Tap a time to see its scramble. Saved on this device only.</p>
            </div>
          </aside>
        )}
      </div>

      {undo && !focus && (
        <div role="status" className="fixed z-50 left-1/2 -translate-x-1/2 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6 glass rounded-full pl-4 pr-1.5 py-1.5 flex items-center gap-3 text-sm shadow-xl pop">
          {undo.text}
          <button
            className="rounded-full bg-cube-y text-black font-semibold text-xs px-3.5 py-1.5"
            onClick={() => {
              setSolves(undo.solves);
              setUndo(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
    </main>
  );
}
