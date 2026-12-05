"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { COLOR_HEX, FACE_NORMAL, SLOTS, applyMove, parseMove, type CubeState, type Face } from "@/lib/cube/model";

export const EMPTY = 6;
const EMPTY_HEX = "#3b4152";

export interface CubeViewHandle {
  /** Animate one move. Resolves when the turn has finished. */
  animate(token: string, ms?: number): Promise<void>;
  /** Finish any running animation immediately and drop queued ones. */
  stop(): void;
  /** Swing the camera to look straight at a face (null = default 3/4 view). */
  focusFace(face: Face | null): void;
}

interface Props {
  /** 54 colour ids; 6 = not filled in yet */
  state: Uint8Array;
  /** slots to emphasise; everything else is dimmed */
  highlight?: number[] | null;
  autoRotate?: boolean;
  /** allow orbiting with mouse / touch */
  interactive?: boolean;
  className?: string;
  ref?: Ref<CubeViewHandle>;
}

interface Anim {
  token: string;
  ms: number;
  resolve: () => void;
  start: number;
  axis: 0 | 1 | 2;
  angle: number;
  cubies: THREE.Object3D[];
  /** when the turn finished on screen; the cubies stay turned until the parent's new state arrives */
  doneAt: number | null;
}

const DEFAULT_DIR = new THREE.Vector3(0.62, 0.55, 1).normalize();
const AXES = ["x", "y", "z"] as const;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function faceDir(face: Face | null): THREE.Vector3 {
  if (!face) return DEFAULT_DIR.clone();
  const n = new THREE.Vector3(...FACE_NORMAL[face]);
  // a little tilt keeps the orientation readable (U shows the back at the top, D shows the front at the top)
  if (face === "U") return new THREE.Vector3(0, 1, 0.28).normalize();
  if (face === "D") return new THREE.Vector3(0, -1, 0.28).normalize();
  return n.add(new THREE.Vector3(0, 0.18, 0)).normalize();
}

function roundedSquare(size: number, r: number) {
  const h = size / 2;
  const s = new THREE.Shape();
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h);
  s.quadraticCurveTo(h, -h, h, -h + r);
  s.lineTo(h, h - r);
  s.quadraticCurveTo(h, h, h - r, h);
  s.lineTo(-h + r, h);
  s.quadraticCurveTo(-h, h, -h, h - r);
  s.lineTo(-h, -h + r);
  s.quadraticCurveTo(-h, -h, -h + r, -h);
  return new THREE.ShapeGeometry(s, 6);
}

export default function CubeView({ state, highlight, autoRotate = false, interactive = true, className, ref }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const api = useRef<{
    setTarget(s: Uint8Array): void;
    setHighlight(h: number[] | null | undefined): void;
    setAutoRotate(v: boolean): void;
    handle: CubeViewHandle;
  } | null>(null);
  const initial = useRef({ state, highlight, autoRotate, interactive });

  useImperativeHandle(
    ref,
    () => ({
      animate: (t, ms) => api.current?.handle.animate(t, ms) ?? Promise.resolve(),
      stop: () => api.current?.handle.stop(),
      focusFace: (f) => api.current?.handle.focusFace(f),
    }),
    [],
  );

  useEffect(() => {
    const host = hostRef.current!;
    const init = initial.current;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTex = pmrem.fromScene(room, 0.04).texture;
    room.dispose(); // only needed to bake the lighting
    scene.environment = envTex;
    scene.environmentIntensity = 0.35;

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.copy(DEFAULT_DIR).multiplyScalar(9);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x334466, 0.75));
    const key = new THREE.DirectionalLight(0xffffff, 1.05);
    key.position.set(4, 8, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x88aaff, 0.35);
    rim.position.set(-6, -2, -5);
    scene.add(rim);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.rotateSpeed = 0.8;
    controls.enabled = init.interactive;
    controls.autoRotate = init.autoRotate;
    controls.autoRotateSpeed = 1.2;

    /* cube --------------------------------------------------------------- */
    const root = new THREE.Group();
    scene.add(root);
    const pivot = new THREE.Group();
    root.add(pivot);

    const bodyGeo = new RoundedBoxGeometry(0.97, 0.97, 0.97, 3, 0.1);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0c0e14, roughness: 0.45, metalness: 0.1 });
    const stickerGeo = roundedSquare(0.82, 0.13);

    const cubies = new Map<string, THREE.Object3D>();
    const cubieHome = new Map<THREE.Object3D, THREE.Vector3>();
    const stickerMats: THREE.MeshStandardMaterial[] = [];
    const Z = new THREE.Vector3(0, 0, 1);

    for (const slot of SLOTS) {
      const k = slot.pos.join(",");
      let cubie = cubies.get(k);
      if (!cubie) {
        cubie = new THREE.Group();
        cubie.position.set(...slot.pos);
        cubie.add(new THREE.Mesh(bodyGeo, bodyMat));
        root.add(cubie);
        cubies.set(k, cubie);
        cubieHome.set(cubie, new THREE.Vector3(...slot.pos));
      }
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0, envMapIntensity: 0.9 });
      const mesh = new THREE.Mesh(stickerGeo, mat);
      const n = new THREE.Vector3(...slot.normal);
      mesh.position.copy(n).multiplyScalar(0.487);
      mesh.quaternion.setFromUnitVectors(Z, n);
      cubie.add(mesh);
      stickerMats[slot.index] = mat;
    }

    let colors: CubeState = init.state.slice();
    let highlightSet: Set<number> | null = null;
    const baseColor = (c: number) => new THREE.Color(c === EMPTY ? EMPTY_HEX : COLOR_HEX[c as 0]);
    const paint = () => {
      for (let i = 0; i < 54; i++) {
        const m = stickerMats[i];
        const col = baseColor(colors[i]);
        // colours are linear here, so dim hard to read as clearly "in the background"
        if (highlightSet && !highlightSet.has(i)) col.lerp(new THREE.Color(0.2, 0.2, 0.22), 0.5).multiplyScalar(0.1);
        m.color.copy(col);
        m.emissive.set(0x000000);
      }
    };
    paint();

    /* animation ------------------------------------------------------------ */
    const queue: Omit<Anim, "start" | "cubies" | "axis" | "angle" | "doneAt">[] = [];
    /** how often the parent has sent a state; more than once means it follows along move by move */
    let syncCalls = 0;
    let current: Anim | null = null;
    let pendingState: Uint8Array | null = null;

    const beginNext = (now: number) => {
      const next = queue.shift();
      if (!next) return;
      const { spec, quarters } = parseMove(next.token);
      const moving: THREE.Object3D[] = [];
      for (const [obj, home] of cubieHome) {
        if (spec.layers.includes(Math.round(home.getComponent(spec.axis)))) moving.push(obj);
      }
      pivot.rotation.set(0, 0, 0);
      for (const c of moving) pivot.attach(c);
      current = { ...next, start: now, axis: spec.axis, angle: (quarters * Math.PI) / 2, cubies: moving, doneAt: null };
    };

    const finishCurrent = () => {
      if (!current) return;
      const done = current;
      current = null;
      for (const c of done.cubies) {
        root.attach(c);
        c.position.copy(cubieHome.get(c)!);
        c.rotation.set(0, 0, 0);
      }
      pivot.rotation.set(0, 0, 0);
      colors = applyMove(colors, done.token);
      paint();
      if (done.doneAt === null) done.resolve();
    };
    const settle = (now: number) => {
      finishCurrent();
      if (queue.length) beginNext(now);
      else applyPending();
    };
    const sameAsShown = (s: Uint8Array) => {
      for (let i = 0; i < 54; i++) if (s[i] !== colors[i]) return false;
      return true;
    };

    const applyPending = () => {
      if (!pendingState || current || queue.length) return;
      const p = pendingState;
      pendingState = null;
      let same = true;
      for (let i = 0; i < 54; i++) if (p[i] !== colors[i]) same = false;
      if (!same) {
        colors = p.slice();
        paint();
      }
    };

    /* camera flights ---------------------------------------------------- */
    let fitDistance = 9;
    let flight: { from: THREE.Vector3; to: THREE.Vector3; start: number } | null = null;
    const flyTo = (face: Face | null) => {
      flight = { from: camera.position.clone().normalize(), to: faceDir(face), start: performance.now() };
    };
    controls.addEventListener("start", () => (flight = null));

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      fitDistance = (2.75 / Math.sin(Math.min(vFov, hFov) / 2)) * 1.06;
      controls.minDistance = fitDistance * 0.7;
      controls.maxDistance = fitDistance * 1.8;
      camera.position.setLength(fitDistance);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    /* loop ----------------------------------------------------------------- */
    let raf = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!current && queue.length) beginNext(now);
      if (current && current.doneAt === null) {
        const t = current.ms <= 0 ? 1 : Math.min(1, (now - current.start) / current.ms);
        pivot.rotation[AXES[current.axis]] = current.angle * ease(t);
        if (t >= 1) {
          // The turn looks finished. Tell the caller, but swap the stickers over only once the parent
          // has sent the matching state and highlight, so they change in the same frame (no flicker).
          current.doneAt = now;
          current.resolve();
          if (syncCalls < 2) settle(now);
        }
      } else if (current && now - current.doneAt! > (queue.length ? 90 : 250)) {
        settle(now); // the parent didn't follow up in time: carry on
      }
      if (flight) {
        const t = Math.min(1, (now - flight.start) / 650);
        const dir = flight.from.clone().lerp(flight.to, ease(t)).normalize();
        const len = camera.position.length();
        camera.position.copy(dir.multiplyScalar(len));
        camera.lookAt(0, 0, 0);
        if (t >= 1) flight = null;
      }
      if (highlightSet) {
        const pulse = 0.1 + 0.1 * Math.sin(now / 260);
        for (const i of highlightSet) stickerMats[i].emissive.setScalar(pulse);
      }
      controls.update();
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    api.current = {
      setTarget(s) {
        syncCalls++;
        // the parent has caught up with a turn that already finished on screen
        if (current && current.doneAt !== null) finishCurrent();
        if (sameAsShown(s)) {
          pendingState = null; // nothing to change; also drops a stale state from before the turn
          return;
        }
        pendingState = s.slice();
        applyPending();
      },
      setHighlight(h) {
        highlightSet = h && h.length ? new Set(h) : null;
        paint();
      },
      setAutoRotate(v) {
        controls.autoRotate = v;
      },
      handle: {
        animate(token, ms = 320) {
          return new Promise<void>((resolve) => queue.push({ token, ms, resolve }));
        },
        stop() {
          while (queue.length) queue.shift()!.resolve();
          if (current) {
            pivot.rotation[AXES[current.axis]] = current.angle;
            finishCurrent();
          }
          applyPending();
        },
        focusFace: flyTo,
      },
    };
    api.current.setHighlight(init.highlight);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      while (queue.length) queue.shift()!.resolve();
      current?.resolve();
      bodyGeo.dispose();
      bodyMat.dispose();
      stickerGeo.dispose();
      stickerMats.forEach((m) => m.dispose());
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      // free the WebGL context now instead of waiting for garbage collection (browsers cap how many can be open)
      renderer.forceContextLoss();
      renderer.domElement.remove();
      api.current = null;
    };
  }, []);

  useEffect(() => api.current?.setTarget(state), [state]);
  useEffect(() => api.current?.setHighlight(highlight), [highlight]);
  useEffect(() => api.current?.setAutoRotate(autoRotate), [autoRotate]);

  return <div ref={hostRef} className={className} style={{ touchAction: interactive ? "none" : "auto" }} />;
}
