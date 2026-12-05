"use client";

import SiteNav from "./SiteNav";
import { masterSolution } from "@/lib/cube/master";
import { solveShortest, warmSolver } from "@/lib/solver/client";
import { useEffect, useState } from "react";
import InputScreen, { emptyEditor } from "./InputScreen";
import { scrambledCube } from "@/lib/cube/scramble";
import SolvePlayer from "./SolvePlayer";
import { Logo } from "./ui";
import { solve, type Method, type Solution } from "@/lib/cube/beginner";
import { stateToString, type CubeState } from "@/lib/cube/model";

const STORE = "rulve:v1";

interface Saved {
  editor: string;
  mirrored: boolean;
  method?: Method;
}

function load(): Saved | null {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return null;
    const v = JSON.parse(raw) as Saved;
    return /^[0-6]{54}$/.test(v.editor) ? v : null;
  } catch {
    return null;
  }
}

export default function RulveApp() {
  const [mirrored, setMirrored] = useState(false);
  const [method, setMethod] = useState<Method>("beginner");
  const [editor, setEditor] = useState<CubeState>(() => emptyEditor(false));
  const [solving, setSolving] = useState<{ start: CubeState; solution: Solution } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [autoDemo, setAutoDemo] = useState(false);
  /** a message shown above the editor, e.g. after "my cube doesn't match" */
  const [notice, setNotice] = useState<string | null>(null);

  // restore the last cube (client only)
  useEffect(() => {
    const saved = load();
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from localStorage */
    if (saved) {
      setMirrored(saved.mirrored);
      if (saved.method && ["beginner", "intermediate", "advanced", "master"].includes(saved.method)) setMethod(saved.method);
      setEditor(Uint8Array.from(saved.editor, Number));
    }
    // a level card on the home page links here with ?method=…
    const params = new URLSearchParams(window.location.search);
    const wanted = params.get("method");
    if (wanted && ["beginner", "intermediate", "advanced", "master"].includes(wanted)) setMethod(wanted as Method);
    // the timer links here with ?scramble=… ("show me a solution")
    const scramble = params.get("scramble");
    if (scramble) {
      const r = scrambledCube(scramble, saved?.mirrored ?? false);
      if (r.ok) {
        setEditor(r.state);
        setNotice(`Filled in from the scramble ${scramble.trim()}. Pick a method and press Solve.`);
      }
    }
    if (window.location.hash === "#demo" || wanted || scramble) {
      if (window.location.hash === "#demo") setAutoDemo(true);
      history.replaceState(null, "", window.location.pathname);
    }
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORE, JSON.stringify({ editor: stateToString(editor), mirrored, method } satisfies Saved));
  }, [editor, mirrored, method, ready]);

  const [thinking, setThinking] = useState(false);
  useEffect(() => {
    if (method === "master") warmSolver();
  }, [method]);

  const startSolve = async (s: CubeState) => {
    try {
      let solution: Solution;
      if (method === "master") {
        setThinking(true);
        let moves: string[];
        try {
          moves = await solveShortest(s);
        } catch (e) {
          console.error(e);
          setError("This device couldn't find the shortest solution. Try again, or pick the Advanced method.");
          return;
        }
        solution = masterSolution(s, moves, solve(s, "advanced").moveCount);
      } else solution = solve(s, method);
      setSolving({ start: s, solution });
      setError(null);
      setNotice(null);
      window.scrollTo({ top: 0 });
    } catch (e) {
      console.error(e);
      setError("Something went wrong while solving this cube. Please double-check the stickers.");
    } finally {
      setThinking(false);
    }
  };

  const shown = solving?.solution.method ?? method;
  const badge = (
    <span
      className={`text-[11px] font-semibold rounded-full px-2.5 py-1 ring-1 ${
        {
          beginner: "bg-cube-g/15 text-[#5ee39a] ring-cube-g/30",
          intermediate: "bg-cube-y/15 text-cube-y ring-cube-y/30",
          advanced: "bg-cube-o/15 text-cube-o ring-cube-o/30",
          master: "bg-cube-r/20 text-[#ff8da1] ring-cube-r/40",
        }[shown]
      }`}
    >
      {{ beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", master: "Master" }[shown]}
    </span>
  );

  return (
    <main className={`flex flex-col ${solving ? "flex-none h-[100dvh] overflow-hidden" : "flex-1 min-h-[100dvh]"}`}>
      {solving ? (
        <header className="w-full mx-auto max-w-6xl lg:max-w-[88rem] px-4 md:px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between">
          <Logo />
          {badge}
        </header>
      ) : (
        <SiteNav active="/solve">{badge}</SiteNav>
      )}
      {error && (
        <p className="mx-4 mb-2 rounded-xl bg-[#ff3b5c]/10 ring-1 ring-[#ff3b5c]/40 p-3 text-sm" role="alert">
          {error}
        </p>
      )}
      {!ready ? (
        <div className="flex-1 grid place-items-center text-muted text-sm">Loading…</div>
      ) : solving ? (
        <SolvePlayer
          key={stateToString(solving.start)}
          start={solving.start}
          solution={solving.solution}
          onExit={() => setSolving(null)}
          onMismatch={(state, done) => {
            setEditor(state);
            setSolving(null);
            setNotice(
              `We filled in where your cube should be after ${done} ${done === 1 ? "move" : "moves"}. Hold it the same way, fix any stickers that look different on your cube (or scan it again), then press Solve to get a new solution from there.`,
            );
            window.scrollTo({ top: 0 });
          }}
        />
      ) : (
        <InputScreen
          editor={editor}
          mirrored={mirrored}
          onChange={setEditor}
          onMirroredChange={setMirrored}
          method={method}
          onMethodChange={setMethod}
          onSolve={startSolve}
          notice={notice}
          onDismissNotice={() => setNotice(null)}
          autoDemo={autoDemo}
        />
      )}
      {thinking && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-bg/80 backdrop-blur-sm" role="status">
          <div className="text-center px-8">
            <div className="mx-auto w-12 h-12 rounded-full border-4 border-white/10 border-t-cube-y animate-spin" />
            <p className="mt-4 font-semibold">Looking millions of moves ahead…</p>
            <p className="text-sm text-muted mt-1">The computer is searching for the shortest solution.</p>
          </div>
        </div>
      )}
    </main>
  );
}
