"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import CubeView, { EMPTY, type CubeViewHandle } from "./CubeView";
import dynamic from "next/dynamic";
import { Icon } from "./ui";
import type { ScanResult } from "@/lib/scan/classify";
import type { Method } from "@/lib/cube/beginner";

const ScanModal = dynamic(() => import("./ScanModal"), { ssr: false });
import {
  COLOR_HEX,
  COLOR_IDS,
  COLOR_NAMES,
  DEFAULT_SCHEME,
  MIRRORED_SCHEME,
  ORANGE,
  RED,
  SLOTS,
  applyMoves,
  centerSlot,
  faceIndex,
  randomScramble,
  solvedState,
  type ColorId,
  type CubeState,
  type Face,
} from "@/lib/cube/model";
import { validateCube, type ValidationIssue } from "@/lib/cube/validate";
import { scrambledCube } from "@/lib/cube/scramble";
import { FACE_LABEL, FACE_ORDER, neighbours } from "@/lib/cube/faces";

const ORDER = FACE_ORDER;

export function emptyEditor(mirrored: boolean): CubeState {
  const s = new Uint8Array(54).fill(EMPTY);
  const scheme = mirrored ? MIRRORED_SCHEME : DEFAULT_SCHEME;
  for (const f of ORDER) s[centerSlot(f)] = scheme[f];
  return s;
}

const cname = (c: number) => COLOR_NAMES[c as ColorId];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

interface Props {
  editor: CubeState;
  mirrored: boolean;
  onChange: (s: CubeState) => void;
  onMirroredChange: (m: boolean) => void;
  onSolve: (s: CubeState) => void;
  autoDemo?: boolean;
  method: Method;
  onMethodChange: (m: Method) => void;
  notice?: string | null;
  onDismissNotice?: () => void;
}

export default function InputScreen({ editor, mirrored, onChange, onMirroredChange, onSolve, autoDemo, method, onMethodChange, notice, onDismissNotice }: Props) {
  const [face, setFace] = useState<Face>("F");
  const [brush, setBrush] = useState<ColorId>(2);
  const [issues, setIssues] = useState<ValidationIssue[] | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const cube = useRef<CubeViewHandle>(null);
  const painting = useRef(false);
  const [scanOpen, setScanOpen] = useState(false);
  /** stickers the camera wasn't sure about; cleared as the user touches them */
  const [uncertain, setUncertain] = useState<Set<number>>(() => new Set());
  const [typing, setTyping] = useState(false);
  const [scrambleText, setScrambleText] = useState("");
  const [scrambleError, setScrambleError] = useState<string | null>(null);
  const applyScramble = () => {
    const r = scrambledCube(scrambleText, mirrored);
    if (!r.ok) return setScrambleError(r.error);
    onChange(r.state);
    setIssues(null);
    setUncertain(new Set());
    setScrambleError(null);
    setTyping(false);
    setFace("F");
  };

  useEffect(() => {
    cube.current?.focusFace(face);
  }, [face]);

  const center = (f: Face) => editor[centerSlot(f)];
  const nb = neighbours(face);
  const badSlots = useMemo(() => new Set(issues?.flatMap((i) => i.slots) ?? []), [issues]);
  const counts = useMemo(() => {
    const c = [0, 0, 0, 0, 0, 0];
    for (const v of editor) if (v !== EMPTY) c[v]++;
    return c;
  }, [editor]);
  const filled = editor.filter((v) => v !== EMPTY).length;
  const faceDone = (f: Face) => {
    const b = faceIndex(f) * 9;
    for (let i = 0; i < 9; i++) if (editor[b + i] === EMPTY) return false;
    return true;
  };

  const paint = (slot: number) => {
    if (slot % 9 === 4) return;
    if (editor[slot] !== brush) {
      const next = editor.slice();
      next[slot] = brush;
      onChange(next);
      if (issues) setIssues(null);
    }
    // painting a flagged sticker (even with the same colour) confirms it
    if (uncertain.has(slot)) {
      const u = new Set(uncertain);
      u.delete(slot);
      setUncertain(u);
    }
  };

  const cellFromPoint = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const v = el?.closest<HTMLElement>("[data-slot]")?.dataset.slot;
    return v === undefined ? -1 : Number(v);
  };

  const randomize = () => {
    onChange(applyMoves(solvedState(mirrored ? MIRRORED_SCHEME : DEFAULT_SCHEME), randomScramble(25)));
    setIssues(null);
    setUncertain(new Set());
  };

  const clear = () => {
    onChange(emptyEditor(mirrored));
    setIssues(null);
    setUncertain(new Set());
    setFace("F");
  };

  const onScanned = (r: ScanResult) => {
    if (r.mirrored !== mirrored) onMirroredChange(r.mirrored);
    onChange(r.state);
    setUncertain(new Set(r.uncertain));
    setIssues(null);
    setScanOpen(false);
    setFace(r.uncertain.length ? SLOTS[r.uncertain[0]].face : "F");
  };

  const setMirror = (m: boolean) => {
    const next = editor.slice();
    // swap the red and orange centres wherever they are (the cube may be held turned, e.g. after "my cube doesn't match")
    if (m !== mirrored)
      for (const f of ORDER) {
        const c = next[centerSlot(f)];
        if (c === RED || c === ORANGE) next[centerSlot(f)] = c === RED ? ORANGE : RED;
      }
    onMirroredChange(m);
    onChange(next);
    setIssues(null);
  };

  const trySolve = () => {
    const empties = SLOTS.filter((s) => editor[s.index] === EMPTY).map((s) => s.index);
    let found: ValidationIssue[] | null = null;
    if (empties.length) {
      found = [{ message: `${empties.length} sticker${empties.length > 1 ? "s are" : " is"} still empty.`, slots: empties }];
    } else {
      const r = validateCube(editor);
      if (r.ok) return onSolve(editor);
      found = r.issues;
    }
    setIssues(found);
    setShakeKey((k) => k + 1);
    const firstSlot = found.flatMap((i) => i.slots)[0];
    if (firstSlot !== undefined) setFace(SLOTS[firstSlot].face);
  };

  // "Try a random cube" from the landing page
  const demoDone = useRef(false);
  useEffect(() => {
    if (autoDemo && !demoDone.current) {
      demoDone.current = true;
      randomize();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDemo]);

  const faceBase = faceIndex(face) * 9;
  const faceIdx = ORDER.indexOf(face);
  const leftOnFace = Array.from({ length: 9 }, (_, i) => editor[faceBase + i]).filter((v) => v === EMPTY).length;
  /** the next face that still has empty stickers (or simply the next one) */
  const nextFace = () => {
    for (let k = 1; k <= 6; k++) {
      const f = ORDER[(faceIdx + k) % 6];
      if (!faceDone(f)) return setFace(f);
    }
    setFace(ORDER[(faceIdx + 1) % 6]);
  };

  const palette = (dock: boolean) => (
    <div className="grid grid-cols-6 gap-2">
      {COLOR_IDS.map((c) => (
        <button
          key={c}
          onClick={() => setBrush(c)}
          className={`relative rounded-xl flex items-end justify-center pb-1 transition ${dock ? "h-11" : "aspect-square"} ${
            brush === c ? "ring-[3px] ring-white scale-105" : "ring-1 ring-white/15 hover:scale-105"
          }`}
          style={{ background: COLOR_HEX[c] }}
          aria-label={`Paint ${cname(c)}`}
          aria-pressed={brush === c}
        >
          <span className={`text-[10px] font-mono font-semibold rounded px-1 ${counts[c] > 9 ? "bg-[#ff3b5c] text-white" : "bg-black/45 text-white"}`}>{counts[c]}/9</span>
        </button>
      ))}
    </div>
  );

  // method + solve + shortcuts: under the 3D cube on desktop, at the end of the editor on phones
  const actions = (wide: boolean) => (
    <>
        <div className={`grid ${wide ? "grid-cols-4" : "grid-cols-2"} gap-1 rounded-2xl bg-black/30 p-1 ring-1 ring-white/8`} role="radiogroup" aria-label="Solving method">
          {(
            [
              { id: "beginner", name: "Beginner", sub: "Layer by layer" },
              { id: "intermediate", name: "Intermediate", sub: "4-look last layer" },
              { id: "advanced", name: "Advanced", sub: "Full CFOP" },
              { id: "master", name: "Master", sub: "Shortest (~20 moves)" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              role="radio"
              aria-checked={method === m.id}
              onClick={() => onMethodChange(m.id)}
              className={`rounded-xl px-3 py-2 text-left transition ${method === m.id ? "bg-white/12 ring-1 ring-white/25" : "hover:bg-white/5"}`}
            >
              <span className="block text-sm font-semibold">{m.name}</span>
              <span className="block text-[11px] text-muted">{m.sub}</span>
            </button>
          ))}
        </div>

        {wide && (
          <button className="btn btn-primary w-full py-4 text-base" onClick={trySolve}>
            Solve my cube →
          </button>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <button className="text-muted hover:text-fg inline-flex items-center gap-1.5" onClick={randomize}>
            <Icon.Shuffle width={15} height={15} /> Random cube
          </button>
          <button className="text-muted hover:text-fg inline-flex items-center gap-1.5" onClick={clear}>
            <Icon.Eraser width={15} height={15} /> Clear all
          </button>
          <button className="text-muted hover:text-fg inline-flex items-center gap-1.5" onClick={() => setTyping((t) => !t)} aria-expanded={typing}>
            <span className="font-mono text-[13px] leading-none" aria-hidden>
              R U
            </span>{" "}
            Type a scramble
          </button>
          <label className="text-muted inline-flex items-center gap-2 ml-auto cursor-pointer">
            <input type="checkbox" checked={mirrored} onChange={(e) => setMirror(e.target.checked)} className="accent-[var(--cube-y)]" />
            Red is on the right
          </label>
        </div>
        <p className="text-[11px] text-muted -mt-2">
          Standard cubes: yellow on top + green in front puts <b className="text-cube-o">orange</b> on the right. If yours has red there, tick the box.
        </p>
        {typing && (
          <form
            className="fade-up rounded-2xl bg-black/30 ring-1 ring-white/8 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              applyScramble();
            }}
          >
            <label className="block text-xs text-muted mb-2">
              Mixed your cube with a known scramble (from a timer or a competition)? Type it here. It&apos;s done on a solved cube held with yellow on top and green in front.
              <input
                value={scrambleText}
                onChange={(e) => {
                  setScrambleText(e.target.value);
                  setScrambleError(null);
                }}
                placeholder="R U R' U' F2 D L2 …"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="mt-2 w-full rounded-xl bg-black/40 ring-1 ring-white/10 focus:ring-cube-y/60 outline-none px-3 py-2.5 font-mono text-sm text-fg"
              />
            </label>
            {scrambleError && (
              <p className="text-xs text-[#ff8da1] mb-2" role="alert">
                {scrambleError}
              </p>
            )}
            <button type="submit" className="btn btn-primary w-full py-2.5 text-sm" disabled={!scrambleText.trim()}>
              Fill in my cube
            </button>
          </form>
        )}
    </>
  );

  return (
    <div className="flex-1 w-full mx-auto max-w-6xl md:grid md:grid-cols-[1fr_440px] md:gap-6 md:px-5 md:pb-6">
      <div className="md:flex md:flex-col md:gap-4 md:sticky md:top-4 md:self-start">
        {/* 3D preview */}
        <div className="relative h-[17vh] min-h-[132px] md:h-[min(52vh,520px)] md:min-h-[320px]">
          <CubeView ref={cube} state={editor} highlight={badSlots.size ? [...badSlots] : null} className="absolute inset-0" />
          <div className="hidden md:block absolute left-4 bottom-3 text-[11px] text-muted pointer-events-none">Drag to look around</div>
          <div className="absolute right-4 bottom-3 text-[11px] font-mono text-muted pointer-events-none">{filled}/54</div>
        </div>
        <div className="hidden md:flex flex-col gap-4 glass rounded-3xl p-5">{actions(true)}</div>
      </div>

      {/* editor panel */}
      <div className="glass md:rounded-3xl rounded-t-3xl px-4 pt-4 pb-[calc(12rem+env(safe-area-inset-bottom))] md:p-5 flex flex-col gap-3 md:gap-4">
        <div className="flex items-center justify-between gap-3 md:block">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-xl font-bold whitespace-nowrap">Enter your cube</h1>
            <p className="hidden md:block text-sm text-muted mt-0.5">Scan it with your camera, or copy each face by hand: pick a colour, then tap or drag over the squares.</p>
          </div>
          {/* .btn sets its own display, so the show/hide classes go on a wrapper */}
          <div className="md:hidden shrink-0">
            <button onClick={() => setScanOpen(true)} className="btn px-3.5 h-11 text-[13px] whitespace-nowrap bg-gradient-to-r from-cube-b/30 to-cube-g/25 ring-1 ring-white/15">
              <Icon.Camera width={18} height={18} /> Scan with camera
            </button>
          </div>
        </div>

        <div className="hidden md:block">
          <button
            onClick={() => setScanOpen(true)}
            className="btn w-full py-3.5 text-[15px] bg-gradient-to-r from-cube-b/30 to-cube-g/25 ring-1 ring-white/15 hover:ring-white/30"
          >
            <Icon.Camera width={20} height={20} /> Scan with camera
          </button>
        </div>

        {notice && (
          <div className="fade-up -mt-1 text-xs rounded-xl bg-cube-y/10 ring-1 ring-cube-y/30 p-2.5 flex gap-2 items-start" role="status">
            <p className="flex-1 leading-relaxed">{notice}</p>
            {onDismissNotice && (
              <button className="text-muted hover:text-fg shrink-0 -m-1 p-1" onClick={onDismissNotice} aria-label="Dismiss">
                <Icon.Close width={14} height={14} />
              </button>
            )}
          </div>
        )}

        {uncertain.size > 0 && (
          <p className="fade-up -mt-1 text-xs rounded-xl bg-white/5 ring-1 ring-white/10 p-2.5">
            📷 Scanned! Double-check the <b>{uncertain.size}</b> sticker{uncertain.size > 1 ? "s" : ""} marked <b>?</b> — tap one with the right colour to confirm it.
          </p>
        )}

        {/* face tabs */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 py-1">
          {ORDER.map((f) => {
            const b = faceIndex(f) * 9;
            const active = f === face;
            return (
              <button
                key={f}
                onClick={() => setFace(f)}
                className={`shrink-0 flex flex-col items-center gap-1 rounded-xl p-1.5 transition ${active ? "bg-white/12 ring-2 ring-white/70" : "bg-white/4 hover:bg-white/8"}`}
                aria-label={`${FACE_LABEL[f]} face (${cname(center(f))} centre)`}
              >
                <span className="grid grid-cols-3 gap-[2px]">
                  {Array.from({ length: 9 }, (_, i) => (
                    <span
                      key={i}
                      className="w-[9px] h-[9px] rounded-[2px]"
                      style={{ background: editor[b + i] === EMPTY ? "#2a2f3c" : COLOR_HEX[editor[b + i] as ColorId] }}
                    />
                  ))}
                </span>
                <span className="text-[10px] text-muted flex items-center gap-0.5">
                  {[...uncertain].some((i) => SLOTS[i].face === f) ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-cube-y" aria-label="has stickers to check" />
                  ) : (
                    faceDone(f) && <Icon.Check width={10} height={10} className="text-[#5ee39a]" />
                  )}
                  {cap(cname(center(f)))}
                </span>
              </button>
            );
          })}
        </div>

        {/* hold instruction */}
        <div key={face} className="fade-up rounded-2xl bg-black/30 ring-1 ring-white/8 p-2.5 md:p-3 text-[13px] md:text-sm flex gap-3 items-center">
          <span className="w-7 h-7 md:w-8 md:h-8 rounded-lg shrink-0 ring-1 ring-white/20" style={{ background: COLOR_HEX[center(face) as ColorId] }} />
          <p className="flex-1 leading-snug">
            Hold <b>{cname(center(face))}</b> centre facing you, with <b>{cname(center(nb.top))}</b> centre on top.
          </p>
          <span className="shrink-0 text-right text-[11px] text-muted leading-tight">
            Face {faceIdx + 1} of 6
            <span className={`block font-semibold ${leftOnFace ? "text-fg" : "text-[#5ee39a]"}`}>{leftOnFace ? `${leftOnFace} left` : "Done"}</span>
          </span>
        </div>

        {issues && (
          <div className="fade-up rounded-2xl bg-[#ff3b5c]/10 ring-1 ring-[#ff3b5c]/40 p-3 text-sm space-y-1" role="alert">
            {issues.slice(0, 3).map((i, k) => (
              <p key={k}>⚠️ {i.message}</p>
            ))}
            {issues.some((i) => i.slots.length) && <p className="text-xs text-muted">The problem stickers are outlined in red.</p>}
          </div>
        )}

        {/* the grid with neighbour hints */}
        <div className="flex justify-center">
          <div className="grid grid-cols-[14px_auto_14px] grid-rows-[14px_auto_14px] gap-1.5 items-center justify-items-center">
            <span />
            <NeighbourBar color={center(nb.top)} horizontal />
            <span />
            <NeighbourBar color={center(nb.left)} />
            <div
              key={shakeKey}
              className={`grid grid-cols-3 gap-1.5 p-2 rounded-2xl bg-black/50 ring-1 ring-white/10 touch-none select-none ${shakeKey ? "shake" : ""}`}
              onPointerDown={(e) => {
                painting.current = true;
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                const s = cellFromPoint(e.clientX, e.clientY);
                if (s >= 0) paint(s);
              }}
              onPointerMove={(e) => {
                if (!painting.current) return;
                const s = cellFromPoint(e.clientX, e.clientY);
                if (s >= 0) paint(s);
              }}
              onPointerUp={() => (painting.current = false)}
              onPointerCancel={() => (painting.current = false)}
            >
              {Array.from({ length: 9 }, (_, cell) => {
                const slot = faceBase + cell;
                const v = editor[slot];
                const isCenter = cell === 4;
                return (
                  <button
                    type="button"
                    key={cell}
                    data-slot={slot}
                    // pointer painting is handled by the grid (so you can drag); this is for keyboard and switch users
                    onClick={(e) => e.detail === 0 && paint(slot)}
                    aria-disabled={isCenter || undefined}
                    aria-label={
                      isCenter ? `Centre, ${cname(v)}, can't be changed` : `Sticker ${cell + 1}, ${v === EMPTY ? "empty" : cname(v)}. Paint ${cname(brush)}`
                    }
                    className={`w-[clamp(54px,17vw,78px)] aspect-square rounded-xl flex items-center justify-center transition-[background,transform] duration-150 focus-visible:outline-3 focus-visible:outline-white focus-visible:outline-offset-2 ${
                      isCenter ? "cursor-default" : "cursor-pointer active:scale-95"
                    } ${badSlots.has(slot) ? "error-ring" : uncertain.has(slot) ? "outline-2 outline-dashed outline-white outline-offset-2" : ""}`}
                    style={{
                      background: v === EMPTY ? "repeating-linear-gradient(45deg,#232836,#232836 6px,#1c202b 6px,#1c202b 12px)" : COLOR_HEX[v as ColorId],
                      boxShadow: v === EMPTY ? undefined : "inset 0 -4px 0 rgba(0,0,0,.18), inset 0 2px 0 rgba(255,255,255,.35)",
                    }}
                  >
                    {isCenter && <Icon.Lock width={16} height={16} className="text-black/40" />}
                    {!isCenter && uncertain.has(slot) && (
                      <span className="text-lg font-bold text-black/55 pointer-events-none">?</span>
                    )}
                  </button>
                );
              })}
            </div>
            <NeighbourBar color={center(nb.right)} />
            <span />
            <NeighbourBar color={center(nb.bottom)} horizontal />
            <span />
          </div>
        </div>

        {/* palette + face buttons: in the panel on desktop, in the bottom dock on phones */}
        <div className="hidden md:block">{palette(false)}</div>
        <div className="hidden md:flex gap-2">
          <button className="btn btn-ghost px-3 py-3 flex-1 text-sm" onClick={() => setFace(ORDER[(faceIdx + 5) % 6])}>
            <Icon.Prev width={16} height={16} /> Prev face
          </button>
          <button className="btn btn-ghost px-3 py-3 flex-1 text-sm" onClick={() => setFace(ORDER[(faceIdx + 1) % 6])}>
            Next face <Icon.Next width={16} height={16} />
          </button>
        </div>

        <div className="md:hidden flex flex-col gap-4">{actions(false)}</div>
      </div>

      {/* phone dock: colours and the next action stay within thumb reach while painting */}
      <div className="md:hidden fixed inset-x-0 z-30 bottom-[calc(3.35rem+env(safe-area-inset-bottom))] border-t border-white/10 bg-bg/90 backdrop-blur-xl px-3 pt-2 pb-3 flex flex-col gap-2">
        {palette(true)}
        <div className="flex gap-2">
          <button className="btn btn-ghost w-12 h-11 shrink-0" onClick={() => setFace(ORDER[(faceIdx + 5) % 6])} aria-label="Previous face">
            <Icon.Prev width={18} height={18} />
          </button>
          {filled === 54 ? (
            <button className="btn btn-primary flex-1 h-11 text-base" onClick={trySolve}>
              Solve my cube →
            </button>
          ) : (
            <button className={`btn flex-1 h-11 text-sm ${leftOnFace === 0 ? "btn-primary" : "btn-ghost"}`} onClick={nextFace}>
              {leftOnFace === 0 ? "Next face" : `Next face · ${54 - filled} stickers to go`} <Icon.Next width={16} height={16} />
            </button>
          )}
        </div>
      </div>

      {scanOpen && (
        <ScanModal
          centers={{ U: center("U"), R: center("R"), F: center("F"), D: center("D"), L: center("L"), B: center("B") } as Record<Face, ColorId>}
          mirrored={mirrored}
          onClose={() => setScanOpen(false)}
          onDone={onScanned}
        />
      )}
    </div>
  );
}

function NeighbourBar({ color, horizontal }: { color: number; horizontal?: boolean }) {
  return (
    <span
      title={`${cname(color)} side`}
      className={`rounded-full opacity-90 ${horizontal ? "h-[6px] w-3/4" : "w-[6px] h-3/4"}`}
      style={{ background: COLOR_HEX[color as ColorId] }}
    />
  );
}
