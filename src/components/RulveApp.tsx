"use client";

import { useEffect, useState } from "react";
import InputScreen, { emptyEditor } from "./InputScreen";
import SolvePlayer from "./SolvePlayer";
import { Logo } from "./ui";
import { solveBeginner, type Solution } from "@/lib/cube/beginner";
import { stateToString, type CubeState } from "@/lib/cube/model";

const STORE = "rulve:v1";

interface Saved {
  editor: string;
  mirrored: boolean;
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
  const [editor, setEditor] = useState<CubeState>(() => emptyEditor(false));
  const [solving, setSolving] = useState<{ start: CubeState; solution: Solution } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [autoDemo, setAutoDemo] = useState(false);

  // restore the last cube (client only)
  useEffect(() => {
    const saved = load();
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from localStorage */
    if (saved) {
      setMirrored(saved.mirrored);
      setEditor(Uint8Array.from(saved.editor, Number));
    }
    if (window.location.hash === "#demo") {
      setAutoDemo(true);
      history.replaceState(null, "", window.location.pathname);
    }
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORE, JSON.stringify({ editor: stateToString(editor), mirrored } satisfies Saved));
  }, [editor, mirrored, ready]);

  const startSolve = (s: CubeState) => {
    try {
      setSolving({ start: s, solution: solveBeginner(s) });
      setError(null);
      window.scrollTo({ top: 0 });
    } catch (e) {
      console.error(e);
      setError("Something went wrong while solving this cube. Please double-check the stickers.");
    }
  };

  return (
    <main className={`flex flex-col ${solving ? "flex-none h-[100dvh] overflow-hidden" : "flex-1 min-h-[100dvh]"}`}>
      <header className="w-full mx-auto max-w-6xl px-4 md:px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between">
        <Logo />
        <span className="text-[11px] font-semibold rounded-full px-2.5 py-1 bg-cube-g/15 text-[#5ee39a] ring-1 ring-cube-g/30">
          Beginner method
        </span>
      </header>
      {error && (
        <p className="mx-4 mb-2 rounded-xl bg-[#ff3b5c]/10 ring-1 ring-[#ff3b5c]/40 p-3 text-sm" role="alert">
          {error}
        </p>
      )}
      {!ready ? (
        <div className="flex-1 grid place-items-center text-muted text-sm">Loading…</div>
      ) : solving ? (
        <SolvePlayer key={stateToString(solving.start)} start={solving.start} solution={solving.solution} onExit={() => setSolving(null)} />
      ) : (
        <InputScreen
          editor={editor}
          mirrored={mirrored}
          onChange={setEditor}
          onMirroredChange={setMirrored}
          onSolve={startSolve}
          autoDemo={autoDemo}
        />
      )}
    </main>
  );
}
