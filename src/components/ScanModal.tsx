"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HoldDiagram, Icon } from "./ui";
import {
  COLOR_HEX,
  COLOR_NAMES,
  faceIndex,
  type ColorId,
  type Face,
} from "@/lib/cube/model";
import { FACE_ORDER, neighbours } from "@/lib/cube/faces";
import {
  guessColor,
  maxDelta,
  sameFamily,
  sampleCells,
  type RGB,
} from "@/lib/scan/color";
import { classifyCube, type ScanResult } from "@/lib/scan/classify";

const SAMPLE_SIZE = 96; // px of the cropped face we analyse
const GUIDE = 0.7; // guide square, as a fraction of the shorter visible side
const TICK_MS = 110;
const STILL_DELTA = 24; // max colour change between ticks to count as "holding still"
const STILL_TICKS = 8; // ~0.9 s of holding still triggers auto-capture
const MOVED_DELTA = 45; // after a capture, the view must change this much before auto-capture re-arms
const TIPS_SEEN = "rulve:scan:tips:v1";

type Status = "starting" | "live" | "error" | "review";

interface Props {
  centers: Record<Face, ColorId>;
  mirrored: boolean;
  onClose: () => void;
  onDone: (r: ScanResult) => void;
}

const cname = (c: number) => COLOR_NAMES[c as ColorId];

export default function ScanModal({
  centers,
  mirrored,
  onClose,
  onDone,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  /** bumped on every start and stop, so a camera that opens after the scanner closed is shut right away */
  const camGen = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  /** side of the guide square in video pixels (shared by the overlay and the sampler) */
  const sideRef = useRef(0);

  const [status, setStatus] = useState<Status>("starting");
  const [error, setError] = useState("");
  const [faceIdx, setFaceIdx] = useState(0);
  const [captures, setCaptures] = useState<(RGB[] | null)[]>(() =>
    Array(6).fill(null),
  );
  const [live, setLive] = useState<RGB[] | null>(null);
  const [still, setStill] = useState(0);
  const [auto, setAuto] = useState(true);
  const [guidePx, setGuidePx] = useState(0);
  const [flash, setFlash] = useState(0);
  const [torch, setTorch] = useState<{ available: boolean; on: boolean }>({
    available: false,
    on: false,
  });
  const [result, setResult] = useState<ScanResult | null>(null);
  /** the "how to scan" screen: shown before the first scan ever, and from the ? button */
  const [tips, setTips] = useState(() => {
    try {
      return !localStorage.getItem(TIPS_SEEN);
    } catch {
      return false;
    }
  });
  /** the camera (and its permission prompt) only starts once the tips have been read */
  const [started, setStarted] = useState(!tips);
  const [saved, setSaved] = useState<{ key: number; color: ColorId; count: number } | null>(null);
  /** false right after a capture, until the camera sees something new (you're turning the cube) */
  const [armed, setArmed] = useState(true);

  const face = FACE_ORDER[faceIdx];
  const expected = centers[face] as ColorId;
  const top = centers[neighbours(face).top] as ColorId;
  const guesses = live?.map(guessColor) ?? null;
  const centerOk = guesses ? sameFamily(guesses[4], expected) : false;

  /* camera ------------------------------------------------------------- */
  const stopCamera = useCallback(() => {
    camGen.current++;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const startCamera = useCallback(async () => {
    const gen = ++camGen.current;
    setStatus("starting");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        window.isSecureContext
          ? "This browser can't use the camera."
          : "The camera only works over a secure (https) connection.",
      );
      setStatus("error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      const video = videoRef.current;
      // closed (or restarted) while the permission prompt was open
      if (gen !== camGen.current || !video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;
      video.srcObject = stream;
      await video.play().catch(() => {});
      const track = stream.getVideoTracks()[0];
      const caps = (track.getCapabilities?.() ??
        {}) as MediaTrackCapabilities & { torch?: boolean };
      setTorch({ available: !!caps.torch, on: false });
      setStatus("live");
    } catch (e) {
      if (gen !== camGen.current) return;
      const name = (e as DOMException)?.name;
      setError(
        name === "NotAllowedError"
          ? "Camera permission was denied. Allow camera access in your browser settings, then try again."
          : name === "NotFoundError" || name === "OverconstrainedError"
            ? "No camera was found on this device."
            : "Couldn't start the camera. Is another app using it?",
      );
      setStatus("error");
    }
  }, []);

  // keep the page behind from scrolling while the scanner is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    if (!started) return;
    // the camera is an external system: starting it is exactly what effects are for
    // eslint-disable-next-line react-hooks/set-state-in-effect
    startCamera();
    return stopCamera;
  }, [started, startCamera, stopCamera]);

  const closeTips = () => {
    try {
      localStorage.setItem(TIPS_SEEN, "1");
    } catch {}
    setTips(false);
    setStarted(true);
  };

  // the "face saved" note fades by itself
  useEffect(() => {
    if (!saved) return;
    const id = window.setTimeout(() => setSaved(null), 1600);
    return () => window.clearTimeout(id);
  }, [saved]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const on = !torch.on;
    try {
      await track.applyConstraints({
        advanced: [{ torch: on } as MediaTrackConstraintSet],
      });
      setTorch({ available: true, on });
    } catch {
      setTorch({ available: false, on: false });
    }
  };

  /* guide square size on screen (video is shown with object-fit: cover) */
  useEffect(() => {
    const stage = stageRef.current;
    const video = videoRef.current;
    if (!stage || !video) return;
    const measure = () => {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) return;
      // object-fit: cover crops the video, so fit the square inside the part that's visible
      const scale = Math.max(stage.clientWidth / vw, stage.clientHeight / vh);
      const visible = Math.min(
        vw,
        vh,
        stage.clientWidth / scale,
        stage.clientHeight / scale,
      );
      sideRef.current = visible * GUIDE;
      setGuidePx(sideRef.current * scale);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    video.addEventListener("loadedmetadata", measure);
    measure();
    return () => {
      ro.disconnect();
      video.removeEventListener("loadedmetadata", measure);
    };
  }, [status]);

  /* capture --------------------------------------------------------------- */
  const loop = useRef({
    prev: null as RGB[] | null,
    still: 0,
    armed: true,
    lastCapture: null as RGB[] | null,
  });

  const finish = useCallback(
    (all: RGB[][]) => {
      const samples: RGB[] = new Array(54);
      FACE_ORDER.forEach((f, i) =>
        all[i].forEach((rgb, cell) => (samples[faceIndex(f) * 9 + cell] = rgb)),
      );
      setResult(classifyCube(samples, mirrored));
      setStatus("review");
      stopCamera();
    },
    [mirrored, stopCamera],
  );

  const capture = useCallback(
    (samples: RGB[]) => {
      setFlash((n) => n + 1);
      navigator.vibrate?.(30);
      loop.current.armed = false;
      setArmed(false);
      loop.current.lastCapture = samples;
      loop.current.still = 0;
      setStill(0);
      const next = captures.slice();
      next[faceIdx] = samples;
      setCaptures(next);
      setSaved({ key: Date.now(), color: expected, count: next.filter(Boolean).length });
      const after = next.findIndex((c, i) => !c && i > faceIdx);
      const missing = after >= 0 ? after : next.findIndex((c) => !c);
      if (missing < 0) setTimeout(() => finish(next as RGB[][]), 250);
      else setFaceIdx(missing);
    },
    [captures, faceIdx, finish, expected],
  );

  // sampling loop
  const state = useRef({ auto: auto && !tips, expected, capture });
  useEffect(() => {
    state.current = { auto: auto && !tips, expected, capture };
  });
  useEffect(() => {
    if (status !== "live") return;
    const video = videoRef.current!;
    if (!canvasRef.current) {
      canvasRef.current = document.createElement("canvas");
      canvasRef.current.width = canvasRef.current.height = SAMPLE_SIZE;
    }
    const ctx = canvasRef.current.getContext("2d", {
      willReadFrequently: true,
    })!;
    const id = window.setInterval(() => {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const side = sideRef.current;
      if (!vw || !vh || !side || video.readyState < 2) return;
      ctx.drawImage(
        video,
        (vw - side) / 2,
        (vh - side) / 2,
        side,
        side,
        0,
        0,
        SAMPLE_SIZE,
        SAMPLE_SIZE,
      );
      const samples = sampleCells(
        ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data,
        SAMPLE_SIZE,
      );
      const L = loop.current;
      L.still =
        L.prev && maxDelta(samples, L.prev) < STILL_DELTA ? L.still + 1 : 0;
      L.prev = samples;
      if (
        !L.armed &&
        (!L.lastCapture || maxDelta(samples, L.lastCapture) > MOVED_DELTA)
      )
        L.armed = true;
      setLive(samples);
      setArmed(L.armed);
      setStill(L.armed ? Math.min(1, L.still / STILL_TICKS) : 0);
      const s = state.current;
      const centerMatches = sameFamily(guessColor(samples[4]), s.expected);
      if (s.auto && L.armed && L.still >= STILL_TICKS && centerMatches)
        s.capture(samples);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [status]);

  const manualCapture = () => live && capture(live);

  const restart = () => {
    setCaptures(Array(6).fill(null));
    setFaceIdx(0);
    loop.current.armed = true;
    loop.current.lastCapture = null;
    setResult(null);
    startCamera();
  };

  // one clear line of guidance, shown right under the square
  const guide: { text: string; tone: "plain" | "bad" | "good" } =
    !guesses
      ? { text: "Fit one face inside the square", tone: "plain" }
      : !armed
        ? { text: `Saved. Now turn to the ${cname(expected)} face`, tone: "plain" }
        : !centerOk
        ? { text: `That's the ${cname(guesses[4])} face. Turn to ${cname(expected)}.`, tone: "bad" }
        : auto
          ? { text: still > 0 ? "Hold still…" : "Good. Now hold it still", tone: "good" }
          : { text: "Looks good. Tap the white button", tone: "good" };

  const retake = (i: number) => {
    setCaptures((prev) => {
      const next = prev.slice();
      next[i] = null;
      return next;
    });
    setFaceIdx(i);
    loop.current.armed = true;
    loop.current.lastCapture = null;
    if (status === "review") {
      setResult(null);
      startCamera();
    }
  };

  /* render ---------------------------------------------------------------- */
  return (
    <div
      className="fixed inset-0 z-50 bg-black flex flex-col text-fg"
      role="dialog"
      aria-modal="true"
      aria-label="Scan your cube"
    >
      {/* top bar */}
      <div className="flex items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 bg-gradient-to-b from-black to-black/0 relative z-10">
        <button
          onClick={onClose}
          className="btn btn-ghost w-10 h-10 shrink-0"
          aria-label="Close scanner"
        >
          <Icon.Close width={18} height={18} />
        </button>
        <div className="flex-1 flex justify-center gap-1.5">
          {FACE_ORDER.map((f, i) => {
            const cap = captures[i];
            const active = status !== "review" && i === faceIdx;
            return (
              <button
                key={f}
                onClick={() => (cap ? retake(i) : setFaceIdx(i))}
                className={`rounded-lg p-1.5 transition ${active ? "bg-white/15 ring-2 ring-white" : "bg-white/5"}`}
                aria-label={`${cname(centers[f])} face${cap ? " (captured, tap to rescan)" : ""}`}
              >
                {cap ? (
                  <span className="grid grid-cols-3 gap-px">
                    {cap.map((rgb, k) => (
                      <span
                        key={k}
                        className="w-[7px] h-[7px] rounded-[1px]"
                        style={{ background: `rgb(${rgb.join(",")})` }}
                      />
                    ))}
                  </span>
                ) : (
                  <span
                    className="block w-[23px] h-[23px] rounded-md opacity-50"
                    style={{ background: COLOR_HEX[centers[f] as ColorId] }}
                  />
                )}
              </button>
            );
          })}
        </div>
        {torch.available && status === "live" ? (
          <button
            onClick={toggleTorch}
            className={`btn w-10 h-10 shrink-0 ${torch.on ? "bg-cube-y text-black" : "btn-ghost"}`}
            aria-label={torch.on ? "Turn the light off" : "Turn the light on"}
            aria-pressed={torch.on}
            title="Phone light"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M8 3h8l-1.5 5v10a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2V8L8 3Z" />
              <path d="M12 11v3" />
            </svg>
          </button>
        ) : (
          <span className="w-10" />
        )}
      </div>

      {status === "review" && result ? (
        <Review
          result={result}
          mirroredBefore={mirrored}
          onRescan={retake}
          onRestart={restart}
          onUse={() => onDone(result)}
        />
      ) : (
        <>
          {/* camera stage */}
          <div
            ref={stageRef}
            className="relative flex-1 min-h-0 overflow-hidden -mt-16"
          >
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="absolute inset-0 w-full h-full object-cover"
            />
            {status === "live" && guidePx > 0 && (
              <div
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-3xl"
                style={{
                  width: guidePx,
                  height: guidePx,
                  boxShadow: "0 0 0 200vmax rgba(0,0,0,0.5)",
                }}
              >
                <div className="absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({ length: 9 }, (_, i) => (
                    <div
                      key={i}
                      className="border border-white/35 flex items-center justify-center"
                    >
                      {guesses && (
                        <span
                          className={`rounded-full ring-2 ring-black/40 shadow-lg transition-colors duration-200 ${i === 4 ? "w-7 h-7" : "w-5 h-5"}`}
                          style={{ background: COLOR_HEX[guesses[i]] }}
                        />
                      )}
                    </div>
                  ))}
                </div>
                {/* corner brackets */}
                {[
                  "top-0 left-0 border-t-4 border-l-4 rounded-tl-3xl",
                  "top-0 right-0 border-t-4 border-r-4 rounded-tr-3xl",
                  "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-3xl",
                  "bottom-0 right-0 border-b-4 border-r-4 rounded-br-3xl",
                ].map((c) => (
                  <span
                    key={c}
                    className={`absolute w-10 h-10 transition-colors ${c} ${centerOk ? "border-cube-y" : "border-white/80"}`}
                  />
                ))}
                {/* where the top colour should be */}
                <span
                  className="absolute -top-7 left-1/2 -translate-x-1/2 text-[11px] font-semibold px-2 py-0.5 rounded-full text-black whitespace-nowrap"
                  style={{ background: COLOR_HEX[top] }}
                >
                  ↑ {cname(top)} side up
                </span>
              </div>
            )}
            {status === "live" && guidePx > 0 && !tips && (
              <p
                aria-live="polite"
                className={`absolute left-1/2 -translate-x-1/2 max-w-[92%] text-center text-sm font-semibold px-4 py-2 rounded-full shadow-lg ${
                  guide.tone === "bad" ? "bg-[#ff3b5c] text-white" : guide.tone === "good" ? "bg-cube-y text-black" : "bg-black/75 text-white"
                }`}
                style={{ top: `calc(50% + ${guidePx / 2 + 14}px)` }}
              >
                {guide.text}
              </p>
            )}
            {saved && status !== "review" && (
              <p
                key={saved.key}
                className="pop absolute left-1/2 -translate-x-1/2 top-[calc(4.5rem+env(safe-area-inset-top))] inline-flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-full bg-[#0e1119] ring-1 ring-white/20 shadow-lg whitespace-nowrap"
              >
                <span className="w-5 h-5 rounded-full bg-cube-g grid place-items-center text-black">
                  <Icon.Check width={13} height={13} />
                </span>
                {cname(saved.color)[0].toUpperCase() + cname(saved.color).slice(1)} face saved · {saved.count} of 6
              </p>
            )}
            <div
              key={flash}
              className={
                flash
                  ? "absolute inset-0 bg-white pointer-events-none camera-flash"
                  : "hidden"
              }
            />
            {status === "starting" && (
              <div className="absolute inset-0 grid place-items-center text-muted text-sm">
                Starting camera…
              </div>
            )}
            {status === "error" && (
              <div className="absolute inset-0 grid place-items-center p-6">
                <div className="glass rounded-3xl p-5 max-w-sm text-center">
                  <Icon.Camera
                    width={28}
                    height={28}
                    className="mx-auto text-muted"
                  />
                  <p className="mt-3 text-sm">{error}</p>
                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      className="btn btn-primary py-3"
                      onClick={startCamera}
                    >
                      Try again
                    </button>
                    <button className="btn btn-ghost py-3" onClick={onClose}>
                      Enter colours by hand
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* instructions + controls */}
          <div className="relative z-10 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black via-black to-black/0 -mt-10">
            <div className="max-w-lg mx-auto">
              <div key={face} className="fade-up flex items-center gap-3">
                <HoldDiagram
                  top={top}
                  front={expected}
                  right={centers[neighbours(face).right]}
                  size={52}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-muted">Face {faceIdx + 1} of 6</p>
                  <p className="text-base leading-snug">
                    Show the{" "}
                    <b style={{ color: COLOR_HEX[expected] }}>
                      {cname(expected)}
                    </b>{" "}
                    centre,{" "}
                    <b style={{ color: COLOR_HEX[top] }}>{cname(top)}</b> on top
                  </p>
                </div>
                <button
                  onClick={() => setTips(true)}
                  className="btn btn-ghost w-11 h-11 shrink-0"
                  aria-label="How to scan"
                >
                  <Icon.Help width={18} height={18} />
                </button>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <button
                  onClick={() => setAuto((a) => !a)}
                  className={`w-[92px] min-h-11 text-xs font-semibold rounded-full px-3 py-2 leading-tight ${auto ? "bg-cube-y/20 text-cube-y" : "bg-white/10 text-muted"}`}
                  aria-pressed={auto}
                  title="Take the picture by itself when you hold the cube still"
                >
                  Auto capture
                  <span className="block font-normal opacity-80">{auto ? "on" : "off"}</span>
                </button>
                <button
                  onClick={manualCapture}
                  disabled={status !== "live" || !live}
                  className="relative w-[74px] h-[74px] rounded-full grid place-items-center disabled:opacity-40 active:scale-95 transition"
                  aria-label="Capture this face"
                >
                  <svg
                    className="absolute inset-0 -rotate-90"
                    viewBox="0 0 74 74"
                    aria-hidden
                  >
                    <circle
                      cx="37"
                      cy="37"
                      r="34"
                      fill="none"
                      stroke="rgba(255,255,255,0.25)"
                      strokeWidth="4"
                    />
                    <circle
                      cx="37"
                      cy="37"
                      r="34"
                      fill="none"
                      stroke="var(--cube-y)"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 34}
                      strokeDashoffset={
                        2 * Math.PI * 34 * (1 - (auto && centerOk ? still : 0))
                      }
                      style={{ transition: "stroke-dashoffset 0.12s linear" }}
                    />
                  </svg>
                  <span className="w-[58px] h-[58px] rounded-full bg-white" />
                </button>
                <button
                  onClick={() => faceIdx > 0 && retake(faceIdx - 1)}
                  disabled={faceIdx === 0}
                  className="w-[92px] min-h-11 text-xs font-semibold rounded-full px-3 py-2 leading-tight bg-white/10 text-fg disabled:opacity-30"
                >
                  Redo
                  <span className="block font-normal opacity-80">last face</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {tips && (
        <div className="absolute inset-0 z-20 bg-[#06080e] overflow-y-auto">
          <div className="min-h-full max-w-md mx-auto px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col">
            <div className="flex items-center justify-between">
              <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">How to scan</h2>
              <button onClick={started ? () => setTips(false) : onClose} className="btn btn-ghost w-10 h-10" aria-label={started ? "Back to the camera" : "Close scanner"}>
                <Icon.Close width={18} height={18} />
              </button>
            </div>
            <p className="text-sm text-muted mt-1">It takes about a minute. You show the camera each of the 6 faces, one at a time.</p>
            <ol className="mt-5 space-y-4 flex-1">
              {[
                ["Find good light", "A bright room works best. Avoid a lamp shining straight onto the stickers, because glare hides the colour."],
                ["Start with green, yellow on top", "Hold the cube so the green centre faces the camera and the yellow centre points up. The app tells you which face comes next."],
                ["Fill the square", "Move the cube until one face fills the square on screen, lined up with the grid."],
                ["Hold still", "The picture is taken by itself after about a second. You'll feel a short buzz, then turn to the next face."],
                ["Check at the end", "You'll see all 6 faces. Tap any face to scan it again."],
              ].map(([title, text], i) => (
                <li key={title} className="flex gap-3.5">
                  <span className="shrink-0 w-8 h-8 rounded-full bg-cube-y text-black font-bold grid place-items-center">{i + 1}</span>
                  <span>
                    <span className="block font-semibold">{title}</span>
                    <span className="block text-sm text-muted leading-relaxed mt-0.5">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
            <button className="btn btn-primary w-full py-4 text-base mt-6" onClick={closeTips}>
              {started ? "Back to the camera" : "Start scanning"}
            </button>
            {!started && <p className="text-xs text-muted text-center mt-3">Your browser will ask to use the camera. Nothing is recorded or uploaded.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

const NET: (Face | null)[][] = [
  [null, "U", null, null],
  ["L", "F", "R", "B"],
  [null, "D", null, null],
];

function Review({
  result,
  mirroredBefore,
  onRescan,
  onRestart,
  onUse,
}: {
  result: ScanResult;
  mirroredBefore: boolean;
  onRescan: (i: number) => void;
  onRestart: () => void;
  onUse: () => void;
}) {
  const unsure = new Set(result.uncertain);
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] fade-up">
      <div className="max-w-md mx-auto">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold mt-2">
          {result.valid ? "Got it! 🎉" : "Almost there"}
        </h2>
        <p className="text-sm text-muted mt-1">
          {result.valid
            ? unsure.size
              ? `The cube checks out. ${unsure.size} sticker${unsure.size > 1 ? "s were" : " was"} hard to read — they're marked with ? so you can double-check.`
              : "Every sticker was read clearly and the cube checks out."
            : "Some colours don't add up to a real cube. Fix the stickers marked ? in the editor, or tap a face to rescan it."}
        </p>
        {result.mirrored !== mirroredBefore && (
          <p className="text-xs mt-2 rounded-xl bg-cube-b/15 ring-1 ring-cube-b/30 p-2.5">
            Your cube has <b>{result.mirrored ? "red" : "orange"}</b> on the
            right, so we switched the colour scheme to match.
          </p>
        )}

        <div className="mt-5 grid grid-cols-4 gap-1.5 w-full">
          {NET.flat().map((f, k) =>
            f ? (
              <button
                key={k}
                onClick={() => onRescan(FACE_ORDER.indexOf(f))}
                className="grid grid-cols-3 gap-[2px] p-1 rounded-lg bg-white/5 hover:bg-white/10 transition"
                aria-label={`Rescan ${COLOR_NAMES[result.state[faceIndex(f) * 9 + 4] as ColorId]} face`}
              >
                {Array.from({ length: 9 }, (_, cell) => {
                  const slot = faceIndex(f) * 9 + cell;
                  return (
                    <span
                      key={cell}
                      className={`aspect-square rounded-[3px] grid place-items-center text-[10px] font-bold text-black/70 ${unsure.has(slot) ? "ring-2 ring-white ring-offset-1 ring-offset-black" : ""}`}
                      style={{
                        background: COLOR_HEX[result.state[slot] as ColorId],
                      }}
                    >
                      {unsure.has(slot) ? "?" : ""}
                    </span>
                  );
                })}
              </button>
            ) : (
              <span key={k} />
            ),
          )}
        </div>
        <p className="text-[11px] text-muted mt-2 text-center">
          Tap a face to scan it again.
        </p>

        <button
          className="btn btn-primary w-full py-4 mt-5 text-base"
          onClick={onUse}
        >
          {result.valid ? "Use these colours →" : "Fix in the editor →"}
        </button>
        <button className="btn btn-ghost w-full py-3 mt-2 text-sm" onClick={onRestart}>
          Scan all 6 faces again
        </button>
      </div>
    </div>
  );
}
