"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import CubeNet from "./CubeNet";
import SiteNav from "./SiteNav";
import TimesChart from "./TimesChart";
import { StartHint, StopHint } from "./TimerPad";
import { useSpeedTimer } from "./useSpeedTimer";
import { applyMoves, randomScramble, solvedState } from "@/lib/cube/model";
import { randomScrambleRS, warmSolver } from "@/lib/solver/client";
import Link from "next/link";
import { averageOf, bestAverage, bestSingle, formatAverage, formatSolve, formatTime, mean, result, type Penalty, type Solve } from "@/lib/timer/stats";

const STORE = "rulve:timer:v1";
const MAX_SOLVES = 1000;

interface Session {
  id: string;
  name: string;
  solves: Solve[];
}

interface Saved {
  sessions: Session[];
  current: string;
  inspection: boolean;
}

/** v1 kept one flat list of solves; it becomes the first session. */
type SavedV1 = { solves?: Solve[]; inspection?: boolean };

const freshSession = (name: string): Session => ({ id: crypto.randomUUID(), name, solves: [] });

/** Avg-of-N tiles: value plus a hint with the best one or how many solves are still needed. */
const avgStat = (solves: Solve[], n: number) => ({
  label: `Avg of ${n}`,
  value: formatAverage(averageOf(solves, n)),
  hint: solves.length < n ? `${n - solves.length} more to go` : `best ${formatAverage(bestAverage(solves, n))}`,
});

/** Fetch an official-style scramble, falling back to random moves if the worker fails. */
async function getScramble(): Promise<string[]> {
  try {
    return await randomScrambleRS();
  } catch {
    return randomScramble(20);
  }
}

export default function TimerApp() {
  const [sessions, setSessions] = useState<Session[]>(() => [{ id: "main", name: "Main", solves: [] }]);
  const [currentId, setCurrentId] = useState("main");
  const session = sessions.find((x) => x.id === currentId) ?? sessions[0];
  const solves = session.solves;
  /** update the solves of one session (the current one by default) */
  const setSolves = useCallback(
    (u: Solve[] | ((s: Solve[]) => Solve[]), id: string = session.id) =>
      setSessions((ss) => ss.map((x) => (x.id === id ? { ...x, solves: typeof u === "function" ? u(x.solves) : u } : x))),
    [session.id],
  );
  /** naming a new session or renaming the current one */
  const [naming, setNaming] = useState<{ mode: "new" | "rename"; value: string } | null>(null);
  const [confirmDropSession, setConfirmDropSession] = useState(false);
  const [inspection, setInspection] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [scramble, setScramble] = useState<string[] | null>(null);
  const next = useRef<Promise<string[]> | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [newBest, setNewBest] = useState(false);
  /** the solve just timed; the big display and its +2/DNF buttons belong to it (and vanish if it's deleted) */
  const [doneId, setDoneId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  /** the solves as they were before the last delete, so it can be undone */
  const [undo, setUndo] = useState<{ sessionId: string; solves: Solve[]; text: string } | null>(null);
  const undoTimer = useRef<number | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as (Saved & SavedV1) | null;
      if (saved) {
        const list = Array.isArray(saved.sessions) && saved.sessions.length ? saved.sessions : [{ id: "main", name: "Main", solves: saved.solves ?? [] }];
        // eslint-disable-next-line react-hooks/set-state-in-effect -- loading saved data once on mount
        setSessions(list);
        setCurrentId(list.some((x) => x.id === saved.current) ? saved.current : list[0].id);
        setInspection(!!saved.inspection);
      }
    } catch {}
    setLoaded(true);
    warmSolver();
    getScramble().then(setScramble);
    next.current = getScramble();
  }, []);

  useEffect(() => {
    if (loaded)
      localStorage.setItem(
        STORE,
        JSON.stringify({ sessions: sessions.map((x) => ({ ...x, solves: x.solves.slice(-MAX_SOLVES) })), current: session.id, inspection } satisfies Saved),
      );
  }, [sessions, session.id, inspection, loaded]);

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
      setDoneId(solve.id);
      setSolves((s) => [...s, solve]);
      newScramble();
    },
    [scramble, newScramble, solves, setSolves],
  );

  const timer = useSpeedTimer({ inspection, onDone, enabled: !!scramble && !confirmClear && !naming });
  const focus = timer.phase !== "idle" && timer.phase !== "stopped";

  const setPenalty = (id: string, p: Penalty) => setSolves((s) => s.map((x) => (x.id === id ? { ...x, penalty: x.penalty === p ? "ok" : p } : x)));
  const offerUndo = (text: string) => {
    setUndo({ sessionId: session.id, solves, text });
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
  const last = solves.find((x) => x.id === doneId);

  const stats = useMemo(
    () => [
      { label: "Best", value: formatTime(bestSingle(solves)), hint: "fastest solve" },
      avgStat(solves, 5),
      avgStat(solves, 12),
      { label: "Mean", value: formatAverage(mean(solves)), hint: `${solves.length} ${solves.length === 1 ? "solve" : "solves"}` },
      avgStat(solves, 50),
      avgStat(solves, 100),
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
  if (timer.phase === "stopped") big = last ? formatSolve(last) : formatTime(0);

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
            <SessionBar
              sessions={sessions}
              current={session}
              naming={naming}
              setNaming={setNaming}
              confirmDrop={confirmDropSession}
              setConfirmDrop={setConfirmDropSession}
              onPick={(id) => {
                setCurrentId(id);
                setConfirmClear(false);
              }}
              onCreate={(name) => {
                const s = freshSession(name);
                setSessions((ss) => [...ss, s]);
                setCurrentId(s.id);
              }}
              onRename={(name) => setSessions((ss) => ss.map((x) => (x.id === session.id ? { ...x, name } : x)))}
              onDrop={() => {
                const rest = sessions.filter((x) => x.id !== session.id);
                setSessions(rest);
                setCurrentId(rest[0].id);
              }}
            />
            <div className="grid grid-cols-3 md:grid-cols-2 gap-2">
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
                  <dd className="inline">The same idea over your last 12 solves. Avg of 50 and 100 show how steady you are over a long practice.</dd>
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
                            <td className="font-mono text-muted">{formatAverage(averageOf(solves.slice(0, i + 1), 5))}</td>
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
                                    <div className="flex gap-4 mt-1.5">
                                      <button className="text-cube-y" onClick={() => copy(s.scramble, s.id)}>
                                        {copied === s.id ? "Copied" : "Copy scramble"}
                                      </button>
                                      <Link className="text-cube-y" href={`/solve?scramble=${encodeURIComponent(s.scramble)}`}>
                                        Show me a solution
                                      </Link>
                                    </div>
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
                    <span>Delete all {solves.length} solves in {session.name}?</span>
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
                    Clear this session
                  </button>
                ))}
              {solves.length > 30 && <p className="text-[11px] text-muted mt-3">Showing your latest 30 of {solves.length}.</p>}
              <p className="text-[11px] text-muted mt-3">
                Tap a time to see its scramble. Saved on this device only:{" "}
                <Link href="/#backup" className="text-cube-y">
                  back up or move to another device
                </Link>
                .
              </p>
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
              setSolves(undo.solves, undo.sessionId);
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

function SessionBar({
  sessions,
  current,
  naming,
  setNaming,
  confirmDrop,
  setConfirmDrop,
  onPick,
  onCreate,
  onRename,
  onDrop,
}: {
  sessions: Session[];
  current: Session;
  naming: { mode: "new" | "rename"; value: string } | null;
  setNaming: (n: { mode: "new" | "rename"; value: string } | null) => void;
  confirmDrop: boolean;
  setConfirmDrop: (v: boolean) => void;
  onPick: (id: string) => void;
  onCreate: (name: string) => void;
  onRename: (name: string) => void;
  onDrop: () => void;
}) {
  const submit = () => {
    if (!naming) return;
    const name = naming.value.trim().slice(0, 30);
    if (!name) return;
    if (naming.mode === "new") onCreate(name);
    else onRename(name);
    setNaming(null);
  };
  if (naming)
    return (
      <form
        className="glass rounded-2xl p-3 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          autoFocus
          value={naming.value}
          onChange={(e) => setNaming({ ...naming, value: e.target.value })}
          onKeyDown={(e) => e.key === "Escape" && setNaming(null)}
          maxLength={30}
          placeholder="Session name, like One-handed"
          aria-label={naming.mode === "new" ? "Name of the new session" : "New name for this session"}
          className="flex-1 min-w-0 rounded-xl bg-black/30 ring-1 ring-white/10 focus:ring-cube-y/60 outline-none px-3 py-2 text-sm"
        />
        <button type="submit" className="btn btn-primary px-3.5 py-2 text-xs" disabled={!naming.value.trim()}>
          {naming.mode === "new" ? "Create" : "Save"}
        </button>
        <button type="button" className="text-xs text-muted px-1" onClick={() => setNaming(null)}>
          Cancel
        </button>
      </form>
    );
  return (
    <div className="glass rounded-2xl p-3">
      <div className="flex items-center gap-2">
        <label className="text-xs text-muted shrink-0" htmlFor="timer-session">
          Session
        </label>
        <select
          id="timer-session"
          value={current.id}
          onChange={(e) => {
            setConfirmDrop(false);
            onPick(e.target.value);
          }}
          className="flex-1 min-w-0 rounded-xl bg-black/30 ring-1 ring-white/10 px-2.5 py-2 text-sm"
        >
          {sessions.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} ({x.solves.length})
            </option>
          ))}
        </select>
        <button className="btn btn-ghost px-3 py-2 text-xs shrink-0" onClick={() => setNaming({ mode: "new", value: "" })}>
          + New
        </button>
      </div>
      <div className="flex items-center gap-4 mt-2 text-xs">
        {confirmDrop ? (
          <>
            <span>
              Delete {current.name} and its {current.solves.length} solves?
            </span>
            <button
              className="text-[#ff8da1] font-semibold"
              onClick={() => {
                onDrop();
                setConfirmDrop(false);
              }}
            >
              Yes, delete
            </button>
            <button className="text-muted" onClick={() => setConfirmDrop(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            <button className="text-muted hover:text-fg" onClick={() => setNaming({ mode: "rename", value: current.name })}>
              Rename
            </button>
            {sessions.length > 1 && (
              <button className="text-muted hover:text-fg" onClick={() => setConfirmDrop(true)}>
                Delete session
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
