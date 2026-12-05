"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CubeView, { type CubeViewHandle } from "./CubeView";
import LastLayerDiagram from "./LastLayerDiagram";
import F2LDiagram from "./F2LDiagram";
import { Icon } from "./ui";
import SiteNav from "./SiteNav";
import { ALGORITHMS, GROUPS, algsInGroup, type AlgGroup, type Algorithm, type Level } from "@/lib/cube/algorithms";
import { applyMoves, invertAlg, parseAlg, solvedState, type CubeState } from "@/lib/cube/model";
import { describeMove, isRotation } from "@/lib/cube/notation";
import { formatGap, isDue, newCard, review, type Deck, type Grade } from "@/lib/srs";
import { useDeck } from "./useDeck";

const SOLVED = solvedState();
const caseOf = (a: Algorithm, pre: string[] = []): CubeState => applyMoves(SOLVED, [...pre, ...invertAlg(parseAlg(a.moves))]);
const diagramFor = (g: AlgGroup): "oll" | "pll" | "f2l" | null =>
  g === "oll-edges" || g === "oll-corners" || g === "oll" ? "oll" : g === "pll-corners" || g === "pll-edges" || g === "pll" ? "pll" : g === "f2l" ? "f2l" : null;

function CaseDiagram({ alg, size, pre }: { alg: Algorithm; size: number; pre?: string[] }) {
  const d = diagramFor(alg.group);
  const st = caseOf(alg, pre);
  if (d === "f2l") return <F2LDiagram state={st} size={size} className="shrink-0" />;
  if (d) return <LastLayerDiagram state={st} mode={d} size={size} className="shrink-0" />;
  return (
    <span className="shrink-0 rounded-xl bg-white/5 grid place-items-center font-mono text-xs text-muted" style={{ width: size, height: size }}>
      {parseAlg(alg.moves).length} moves
    </span>
  );
}

const LEVELS: Level[] = ["Beginner", "Intermediate", "Advanced"];
/** CFOP explained simply, the way you'd tell a 10-year-old. */
const CFOP_STEPS = [
  {
    letter: "C",
    name: "Cross",
    picture: "Build the floor",
    text: "Make a white plus sign on the bottom. It's like building the floor of a house before the walls. Fast cubers plan the whole floor in their head before they even start turning.",
  },
  {
    letter: "F",
    name: "F2L (First 2 Layers)",
    picture: "Bring best friends home",
    text: "Every white corner has a best-friend edge with the same two side colours. Find them, bring them together on top so they click side by side, then slide them home into their gap together. Do that 4 times and two layers are done!",
  },
  {
    letter: "O",
    name: "OLL (Orient Last Layer)",
    picture: "Paint the roof yellow",
    text: "Orient means 'turn to face the right way'. Turn the top pieces so every yellow sticker points up. The yellow shape you see on top (a dot, a line, an L or a cross) tells you which of the 57 recipes to use.",
  },
  {
    letter: "P",
    name: "PLL (Permute Last Layer)",
    picture: "Everyone back to their room",
    text: "Permute means 'swap around'. The top is all yellow, but some pieces are in the wrong rooms. Look at the sides for headlights (two matching corners) and bars (three in a row). They tell you which of the 21 recipes moves everyone home.",
  },
];

function CfopExplainer() {
  return (
    <details open className="group mt-6 glass rounded-3xl p-4 md:p-5">
      <summary className="cursor-pointer list-none flex items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <h2 className="font-semibold text-lg">How CFOP works, in simple words</h2>
        <span className="text-xs text-cube-y shrink-0 group-open:hidden">Show</span>
        <span className="text-xs text-muted shrink-0 hidden group-open:inline">Hide</span>
      </summary>
      <p className="text-sm text-muted mt-1">
        CFOP is the method most speedcubers use. It has four steps, one for each letter. Instead of solving one piece at a time, you solve bigger chunks at once.
      </p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2">
        {CFOP_STEPS.map((c) => (
          <li key={c.letter} className="rounded-2xl bg-white/[0.04] p-3.5 flex gap-3">
            <span className="shrink-0 w-10 h-10 rounded-xl bg-cube-o/20 text-cube-o grid place-items-center font-[family-name:var(--font-display)] text-xl font-bold">{c.letter}</span>
            <span>
              <span className="block font-semibold">{c.name}</span>
              <span className="block text-xs text-cube-o/90 font-semibold mt-0.5">{c.picture}</span>
              <span className="block text-sm text-muted mt-1 leading-relaxed">{c.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted mt-4 leading-relaxed">
        <span className="text-fg font-semibold">Tip for learning:</span> you don&apos;t need all 78 last-layer algorithms on day one. Keep using the 4-look last layer from
        Intermediate, and swap in a new full OLL or PLL each week. Start with F2L: it saves the most moves and it&apos;s all about understanding, not memorising.
      </p>
    </details>
  );
}

const SPEEDS = [650, 380, 200];
const STORE = "rulve:algs:v1";
/** Short section name for the jump chips: "OLL, step 1: yellow cross" -> "Yellow cross", "Full PLL: finish…" -> "Full PLL". */
const chipLabel = (title: string) => {
  const [head, tail] = title.split(": ");
  const t = head.includes("step") && tail ? tail : head;
  return t[0].toUpperCase() + t.slice(1);
};
const levelOf = (a: Algorithm) => GROUPS.find((g) => g.id === a.group)!.level;

function AlgCard({ alg, selected, learned, onSelect, onToggle }: { alg: Algorithm; selected: boolean; learned: boolean; onSelect: () => void; onToggle: () => void }) {
  return (
    <div className={`relative glass rounded-2xl transition ${selected ? "ring-2 ring-cube-y" : "hover:bg-white/8"}`}>
      <button onClick={onSelect} className="w-full h-full text-left p-3.5 pr-12 flex gap-3 rounded-2xl" aria-label={`Watch ${alg.name}`}>
        <CaseDiagram alg={alg} size={78} />
        <span className="min-w-0">
          <span className="block font-semibold">{alg.name}</span>
          <span className="block font-mono text-[12px] text-cube-y/90 mt-0.5 break-words">{alg.moves}</span>
          <span className="block text-xs text-muted mt-1.5 leading-snug">{alg.recognize}</span>
          {alg.tip && <span className="block text-[11px] text-white/50 mt-1 italic">{alg.tip}</span>}
        </span>
      </button>
      <button
        onClick={onToggle}
        aria-pressed={learned}
        aria-label={learned ? `${alg.name}: learned. Tap to unmark` : `Mark ${alg.name} as learned`}
        title={learned ? "Learned. Click to unmark" : "Mark as learned"}
        className={`absolute top-2 right-2 w-9 h-9 rounded-full grid place-items-center ring-1 transition ${
          learned ? "bg-cube-g/25 ring-cube-g/60 text-[#5ee39a]" : "ring-white/15 text-white/25 hover:text-fg hover:ring-white/40"
        }`}
      >
        <Icon.Check width={16} height={16} />
      </button>
    </div>
  );
}

export default function AlgorithmsApp() {
  const cube = useRef<CubeViewHandle>(null);
  const [selected, setSelected] = useState<Algorithm>(() => ALGORITHMS.find((a) => a.id === "sune")!);
  const [level, setLevel] = useState<Level>("Intermediate");
  const moves = useMemo(() => parseAlg(selected.moves), [selected]);
  const start = useMemo(() => caseOf(selected), [selected]);
  const [pos, setPos] = useState(0); // moves already played
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const runId = useRef(0);
  const [query, setQuery] = useState("");
  const [learned, setLearned] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as { learned?: string[] } | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- loading saved data once on mount
      if (saved?.learned) setLearned(saved.learned);
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(STORE, JSON.stringify({ learned }));
  }, [learned, loaded]);
  const { deck, setDeck, loaded: deckLoaded } = useDeck();
  const toggleLearned = (id: string) => {
    const was = learned.includes(id);
    setLearned((l) => (was ? l.filter((x) => x !== id) : [...l, id]));
    // a newly learned algorithm comes back for its first review tomorrow
    setDeck((d) => {
      const next = { ...d };
      if (was) delete next[id];
      else if (!next[id]) next[id] = review(undefined, "good");
      return next;
    });
  };
  // algorithms ticked before reviews existed get a card that's due now
  useEffect(() => {
    if (!loaded || !deckLoaded) return;
    const missing = learned.filter((id) => !deck[id]);
    if (missing.length) setDeck((d) => ({ ...d, ...Object.fromEntries(missing.map((id) => [id, newCard(0)])) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, deckLoaded]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the clock is only read on the client
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const dueAlgs = useMemo(
    () =>
      now
        ? ALGORITHMS.filter((a) => learned.includes(a.id) && isDue(deck[a.id], now)).sort((a, b) => deck[a.id].due - deck[b.id].due)
        : [],
    [learned, deck, now],
  );
  const grade = (id: string, g: Grade) => {
    const t = Date.now();
    setDeck((d) => ({ ...d, [id]: review(d[id], g, t) }));
  };

  const q = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!q) return [];
    const plain = (t: string) => t.toLowerCase().replace(/[\s()]/g, "");
    return ALGORITHMS.filter((a) => a.name.toLowerCase().includes(q) || (a.family ?? "").toLowerCase().includes(q) || plain(a.moves).includes(plain(q)));
  }, [q]);
  const levelAlgs = useMemo(() => ALGORITHMS.filter((a) => levelOf(a) === level), [level]);
  const levelLearned = levelAlgs.filter((a) => learned.includes(a.id)).length;
  const levelGroups = GROUPS.filter((g) => g.level === level);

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
      <SiteNav active="/algorithms" />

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
            <p className="text-xs text-muted mt-2 min-h-[1rem]" aria-live="polite">
              {pos < moves.length ? (
                <>
                  <span className="font-mono font-semibold text-cube-y">{moves[pos]}</span> {describeMove(moves[pos])}
                </>
              ) : (
                "Done. That case is solved."
              )}
            </p>
            <div className="flex items-center gap-2 mt-2">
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
            <div className="hidden md:block mt-4 border-t border-white/8 pt-3">
              <p className="text-xs font-semibold">How to spot it</p>
              <p className="text-xs text-muted mt-1 leading-relaxed">{selected.recognize}</p>
              {selected.tip && <p className="text-xs text-white/50 mt-1 italic">{selected.tip}</p>}
              <button
                onClick={() => toggleLearned(selected.id)}
                aria-pressed={learned.includes(selected.id)}
                className={`btn w-full mt-3 py-2 text-xs ${learned.includes(selected.id) ? "bg-cube-g/20 text-[#5ee39a] ring-1 ring-cube-g/50" : "btn-ghost"}`}
              >
                <Icon.Check width={14} height={14} />
                {learned.includes(selected.id) ? "Learned" : "Mark as learned"}
              </button>
            </div>
          </div>
        </section>

        {/* library */}
        <div className="px-4 md:px-0 pb-28 md:pb-16">
          <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold mt-6 md:mt-2">Algorithms</h1>
          <p className="text-muted text-sm mt-1">Tap any algorithm to watch it solve its case. Tick the ones you know. Yellow is on top, like in the solver.</p>

          <div className="relative mt-4">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or moves, like Sune or R U R'"
              aria-label="Search algorithms"
              className="w-full rounded-2xl bg-black/30 ring-1 ring-white/10 focus:ring-cube-y/60 outline-none px-4 py-3 text-sm placeholder:text-muted"
            />
          </div>

          {q ? (
            <section className="mt-6">
              <h2 className="font-semibold text-lg">
                {results.length} {results.length === 1 ? "match" : "matches"} for &ldquo;{query.trim()}&rdquo;
              </h2>
              {results.length === 0 ? (
                <p className="text-sm text-muted mt-2">
                  Nothing matches. Try a shorter name, or part of the moves.{" "}
                  <button className="text-cube-y" onClick={() => setQuery("")}>
                    Clear the search
                  </button>
                </p>
              ) : (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {results.slice(0, 40).map((a) => (
                    <AlgCard key={a.id} alg={a} selected={a.id === selected.id} learned={learned.includes(a.id)} onSelect={() => select(a)} onToggle={() => toggleLearned(a.id)} />
                  ))}
                </div>
              )}
              {results.length > 40 && <p className="text-xs text-muted mt-3">Showing the first 40. Type more to narrow it down.</p>}
            </section>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-3 gap-1 rounded-2xl bg-black/30 p-1 ring-1 ring-white/8" role="tablist" aria-label="Level">
                {LEVELS.map((l) => (
                  <button
                    key={l}
                    role="tab"
                    aria-selected={level === l}
                    onClick={() => setLevel(l)}
                    className={`rounded-xl py-2 text-sm font-semibold transition ${level === l ? "bg-white/12 ring-1 ring-white/25" : "text-muted hover:text-fg"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>

              <div className="mt-4 flex items-center gap-3">
                <div className="flex-1 h-2 rounded-full bg-white/8 overflow-hidden" aria-hidden>
                  <div className="h-full rounded-full bg-cube-g transition-[width] duration-300" style={{ width: `${(levelLearned / levelAlgs.length) * 100}%` }} />
                </div>
                <p className="text-xs text-muted shrink-0">
                  <span className="text-fg font-semibold">{levelLearned}</span> of {levelAlgs.length} learned
                </p>
              </div>

              {levelGroups.length > 1 && (
                <nav className="mt-4 flex flex-wrap gap-1.5" aria-label="Jump to a section">
                  {levelGroups.map((g) => (
                    <a key={g.id} href={`#${g.id}`} className="text-xs px-3 py-1.5 rounded-full ring-1 ring-white/10 text-muted hover:text-fg hover:ring-white/30">
                      {chipLabel(g.title)} <span className="text-white/40 ml-1">{algsInGroup(g.id).length}</span>
                    </a>
                  ))}
                </nav>
              )}

              {learned.length > 0 && now > 0 && (
                <Review due={dueAlgs} deck={deck} learned={learned} now={now} onGrade={grade} onWatch={select} />
              )}
              {level === "Advanced" && <CfopExplainer />}
              {level !== "Beginner" && <Quiz key={level} level={level} />}

              {levelGroups.map((g) => {
                const algs = algsInGroup(g.id);
                const families = [...new Set(algs.map((a) => a.family ?? ""))];
                const known = algs.filter((a) => learned.includes(a.id)).length;
                return (
                  <section key={g.id} id={g.id} className="mt-10 scroll-mt-[calc(22vh+8rem)] md:scroll-mt-6">
                    <div className="flex items-baseline gap-2">
                      <h2 className="font-semibold text-lg">{g.title}</h2>
                      <span className="text-xs text-muted ml-auto shrink-0">
                        {known}/{algs.length} learned
                      </span>
                    </div>
                    <p className="text-sm text-muted mt-1">{g.about}</p>
                    {families.map((fam) => (
                      <div key={fam}>
                        {fam && <h3 className="mt-5 text-sm font-semibold text-muted">{fam}</h3>}
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          {algs
                            .filter((a) => (a.family ?? "") === fam)
                            .map((a) => (
                              <AlgCard key={a.id} alg={a} selected={a.id === selected.id} learned={learned.includes(a.id)} onSelect={() => select(a)} onToggle={() => toggleLearned(a.id)} />
                            ))}
                        </div>
                      </div>
                    ))}
                  </section>
                );
              })}
            </>
          )}
        </div>
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------------ */
/* Recognition quiz                                                         */
/* ------------------------------------------------------------------------ */

interface QuizSet {
  label: string;
  level: Level;
  mode: "oll" | "pll";
  pool: () => Algorithm[];
  /** the answer buttons */
  options: () => { id: string; label: string }[];
  answerOf: (a: Algorithm) => string;
}
const byAlg = (pool: () => Algorithm[]) => () => pool().map((a) => ({ id: a.id, label: a.name }));
const QUIZ_SETS: QuizSet[] = [
  { label: "OLL corners", level: "Intermediate", mode: "oll", pool: () => algsInGroup("oll-corners"), options: byAlg(() => algsInGroup("oll-corners")), answerOf: (a) => a.id },
  {
    label: "PLL (2-look)",
    level: "Intermediate",
    mode: "pll",
    pool: () => [...algsInGroup("pll-corners"), ...algsInGroup("pll-edges")],
    options: byAlg(() => [...algsInGroup("pll-corners"), ...algsInGroup("pll-edges")]),
    answerOf: (a) => a.id,
  },
  {
    label: "OLL shape family",
    level: "Advanced",
    mode: "oll",
    pool: () => algsInGroup("oll"),
    options: () => [...new Set(algsInGroup("oll").map((a) => a.family!))].map((f) => ({ id: f, label: f })),
    answerOf: (a) => a.family!,
  },
  { label: "All 21 PLLs", level: "Advanced", mode: "pll", pool: () => algsInGroup("pll"), options: byAlg(() => algsInGroup("pll")), answerOf: (a) => a.id },
];
const AUF = ["", "U", "U2", "U'"];

function Quiz({ level }: { level: Level }) {
  const sets = QUIZ_SETS.filter((q) => q.level === level);
  const [set, setSet] = useState<QuizSet | null>(null);
  const [round, setRound] = useState<{ alg: Algorithm; state: CubeState } | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0, streak: 0 });

  const next = useCallback((q: QuizSet) => {
    const algs = q.pool();
    const alg = algs[Math.floor(Math.random() * algs.length)];
    // a random angle before and after, so you learn to spot it from any side
    const pre = AUF[Math.floor(Math.random() * 4)];
    const post = AUF[Math.floor(Math.random() * 4)];
    setRound({ alg, state: applyMoves(caseOf(alg, pre ? [pre] : []), post ? [post] : []) });
    setAnswer(null);
  }, []);

  const start = (q: QuizSet) => {
    setSet(q);
    setScore({ right: 0, total: 0, streak: 0 });
    next(q);
  };

  const pick = (id: string) => {
    if (!round || !set || answer) return;
    setAnswer(id);
    const ok = id === set.answerOf(round.alg);
    setScore((sc) => ({ right: sc.right + (ok ? 1 : 0), total: sc.total + 1, streak: ok ? sc.streak + 1 : 0 }));
  };

  const correct = round && set ? set.answerOf(round.alg) : null;
  const options = set?.options() ?? [];

  return (
    <section className="mt-6 glass rounded-3xl p-4 md:p-5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h2 className="font-semibold text-lg">Recognition quiz</h2>
          <p className="text-xs text-muted">You see a case from the top, at a random angle. Pick the algorithm that solves it.</p>
        </div>
        {set && (
          <button className="text-xs text-muted hover:text-fg underline" onClick={() => setSet(null)}>
            End quiz
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {sets.map((q) => (
          <button
            key={q.label}
            onClick={() => start(q)}
            aria-pressed={set === q}
            className={`btn px-4 py-2.5 text-sm ${set === q ? "bg-cube-y/15 text-cube-y ring-1 ring-cube-y/50" : "btn-ghost"}`}
          >
            {set ? q.label : `Start: ${q.label}`}
            <span className="text-xs font-normal opacity-70">{q.pool().length} cases</span>
          </button>
        ))}
      </div>

      {set && round && (
        <div className="mt-4 grid sm:grid-cols-[auto_1fr] gap-4 items-start fade-up" key={`${round.alg.id}-${score.total}`}>
          <div className="flex flex-col items-center gap-2">
            <LastLayerDiagram state={round.state} mode={set.mode} size={140} />
            <p className="text-[11px] text-muted font-mono">
              {score.right}/{score.total} · streak {score.streak}
              {score.streak >= 5 ? " 🔥" : ""}
            </p>
          </div>
          <div>
            <p className="text-sm mb-2">{set.label === "OLL shape family" ? "Which family does this shape belong to?" : "Which algorithm solves this?"}</p>
            <div className={`grid gap-1.5 ${options.length > 8 ? "grid-cols-3" : "grid-cols-2"}`}>
              {options.map((o) => {
                const isAnswer = answer && o.id === correct;
                const isWrongPick = answer === o.id && o.id !== correct;
                return (
                  <button
                    key={o.id}
                    onClick={() => pick(o.id)}
                    disabled={!!answer}
                    className={`text-left rounded-xl px-2.5 py-2 ring-1 transition ${options.length > 8 ? "text-xs" : "text-sm"} ${
                      isAnswer ? "bg-cube-g/25 ring-cube-g" : isWrongPick ? "bg-[#ff3b5c]/20 ring-[#ff3b5c]" : "bg-white/5 ring-white/10 hover:bg-white/10"
                    }`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
            {answer && (
              <div className="mt-3 text-sm fade-up">
                <p className={answer === correct ? "text-[#5ee39a]" : "text-[#ff8da1]"}>
                  {answer === correct ? "Correct!" : `It's ${options.find((o) => o.id === correct)?.label}.`}
                  {set.mode === "oll" && set.level === "Advanced" ? ` (${round.alg.name})` : ""}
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

/* ------------------------------------------------------------------------ */
/* Spaced-repetition review                                                 */
/* ------------------------------------------------------------------------ */

const GRADES: { id: Grade; label: string; cls: string }[] = [
  { id: "again", label: "Forgot", cls: "bg-[#ff3b5c]/15 ring-[#ff3b5c]/50 text-[#ff8da1]" },
  { id: "hard", label: "Hard", cls: "bg-cube-o/15 ring-cube-o/40 text-cube-o" },
  { id: "good", label: "Good", cls: "bg-cube-g/15 ring-cube-g/40 text-[#5ee39a]" },
  { id: "easy", label: "Easy", cls: "bg-cube-b/20 ring-cube-b/50 text-[#8db4ff]" },
];

function Review({
  due,
  deck,
  learned,
  now,
  onGrade,
  onWatch,
}: {
  due: Algorithm[];
  deck: Deck;
  learned: string[];
  now: number;
  onGrade: (id: string, g: Grade) => void;
  onWatch: (a: Algorithm) => void;
}) {
  /** the cards of this sitting, fixed when it starts so graded ones don't jump back in */
  const [queue, setQueue] = useState<{ algs: Algorithm[]; at: number; pre: string } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [doneCount, setDoneCount] = useState(0);

  const start = () => {
    setQueue({ algs: due, at: 0, pre: AUF[Math.floor(Math.random() * 4)] });
    setRevealed(false);
    setDoneCount(0);
  };
  const card = queue?.algs[queue.at];
  const nextDue = Math.min(...learned.map((id) => deck[id]?.due ?? Infinity));

  if (!queue || !card) {
    return (
      <section className="mt-6 glass rounded-3xl p-4 md:p-5 flex items-center gap-4 flex-wrap">
        <div className="flex-1 min-w-[14rem]">
          <h2 className="font-semibold text-lg">Review</h2>
          <p className="text-xs text-muted mt-0.5 leading-relaxed">
            {queue && doneCount
              ? `Nice, ${doneCount} reviewed. `
              : ""}
            {due.length
              ? `${due.length} of your ${learned.length} learned algorithms ${due.length === 1 ? "is" : "are"} ready for a quick check, so you don't forget them.`
              : `All caught up.${Number.isFinite(nextDue) ? ` Your next review is in ${formatGap(Math.max(0, nextDue - now))}.` : ""} Algorithms you tick come back just before you'd forget them.`}
          </p>
        </div>
        {due.length > 0 && (
          <button className="btn btn-primary px-5 py-2.5 text-sm" onClick={start}>
            Review {due.length} now
          </button>
        )}
      </section>
    );
  }

  const d = diagramFor(card.group);
  const advance = (g: Grade) => {
    onGrade(card.id, g);
    setDoneCount((n) => n + 1);
    setRevealed(false);
    setQueue((q) => q && { ...q, at: q.at + 1, pre: AUF[Math.floor(Math.random() * 4)] });
  };
  return (
    <section className="mt-6 glass rounded-3xl p-4 md:p-5" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold text-lg">Review</h2>
        <span className="text-xs text-muted font-mono">
          {queue.at + 1}/{queue.algs.length}
        </span>
        <button className="text-xs text-muted hover:text-fg underline" onClick={() => setQueue(null)}>
          Stop
        </button>
      </div>
      <div key={card.id} className="mt-3 grid sm:grid-cols-[auto_1fr] gap-4 items-start fade-up">
        <div className="flex justify-center">
          {d ? (
            <CaseDiagram alg={card} size={130} pre={d === "f2l" ? [] : queue.pre ? [queue.pre] : []} />
          ) : (
            <span className="w-[130px] h-[130px] rounded-2xl bg-white/5 grid place-items-center text-center p-3 text-sm font-semibold">{card.name}</span>
          )}
        </div>
        <div>
          <p className="text-sm">
            {d ? "Which algorithm solves this case? Do it on your cube, or say the moves in your head." : "Can you do this algorithm from memory?"}
          </p>
          {!d && <p className="text-xs text-muted mt-1">{card.recognize}</p>}
          {!revealed ? (
            <button className="btn btn-primary px-5 py-2.5 mt-3 text-sm" onClick={() => setRevealed(true)}>
              Show the answer
            </button>
          ) : (
            <div className="mt-3 fade-up">
              <p className="text-sm">
                <span className="font-semibold">{card.name}</span> <span className="font-mono text-cube-y/90 text-xs break-words">{card.moves}</span>
              </p>
              <button className="text-xs text-cube-y mt-1" onClick={() => onWatch(card)}>
                Watch it on the 3D cube
              </button>
              <p className="text-xs text-muted mt-3">How well did you know it?</p>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {GRADES.map((g) => (
                  <button key={g.id} onClick={() => advance(g.id)} className={`rounded-xl ring-1 px-1 py-2 text-xs font-semibold ${g.cls}`}>
                    {g.label}
                    <span className="block text-[10px] font-normal opacity-75">{formatGap(review(deck[card.id], g.id, now).due - now)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
