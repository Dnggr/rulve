import Link from "next/link";
import F2LDiagram from "@/components/F2LDiagram";
import HeroCube from "@/components/HeroCube";
import LastLayerDiagram from "@/components/LastLayerDiagram";
import SiteNav from "@/components/SiteNav";
import BackupPanel from "@/components/BackupPanel";
import { applyMoves, invertAlg, parseAlg, solvedState } from "@/lib/cube/model";

const caseOf = (alg: string) => applyMoves(solvedState(), invertAlg(parseAlg(alg)));
const SUNE = "R U R' U R U2 R'";

/** Average moves per solve, measured on 400 random cubes per method (Master: the 500-cube solver test). */
const levels = [
  { id: "beginner", name: "Beginner", moves: 155, what: "Layer by layer. 7 short algorithms and you can solve any cube.", color: "var(--cube-g)" },
  { id: "intermediate", name: "Intermediate", moves: 128, what: "Finish the last layer in 4 looks, with 15 algorithms.", color: "var(--cube-y)" },
  { id: "advanced", name: "Advanced", moves: 61, what: "CFOP, the speedcubers' method: pairs first, then one algorithm each for the top.", color: "var(--cube-o)" },
  { id: "master", name: "Master", moves: 20, what: "The shortest solution a computer can find. For comparing, not memorising.", color: "var(--cube-r)" },
];
const MOST = levels[0].moves;

export default function Home() {
  return (
    <main className="flex-1 w-full">
      <SiteNav>
        <span className="hidden md:block">
          <Link href="/solve" className="btn btn-ghost px-4 py-2 text-sm">
            Open solver
          </Link>
        </span>
      </SiteNav>

      {/* hero: the product itself, running */}
      <section className="mx-auto max-w-6xl px-5 pt-4 md:pt-10 grid md:grid-cols-[1.05fr_1fr] gap-8 md:gap-10 items-center">
        <div className="order-2 md:order-1">
          <h1 className="font-[family-name:var(--font-display)] text-[2.6rem] sm:text-6xl lg:text-7xl font-bold leading-[0.98] tracking-[-0.03em]">
            Scan your cube.
            <br />
            Watch it solve.
            <br />
            <span className="text-muted">Learn to do it yourself.</span>
          </h1>
          <p className="mt-6 text-base sm:text-lg text-muted max-w-[34rem] leading-relaxed">
            Point your camera at a scrambled Rubik&apos;s cube. Rulve rebuilds it in 3D and walks you through the solve one turn at a time, explaining why each move works.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/solve" className="btn btn-primary px-6 py-3.5 text-base">
              Solve my cube
            </Link>
            <Link href="/solve#demo" className="btn btn-ghost px-5 py-3.5 text-base">
              No cube nearby? Try a random one
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted">Free. Runs in your browser, with nothing to install and no account.</p>
        </div>
        <div className="order-1 md:order-2 relative h-[44vh] min-h-[300px] md:h-[540px]">
          <div className="absolute inset-[14%] rounded-full bg-cube-y/10 blur-3xl" aria-hidden />
          <HeroCube />
        </div>
      </section>

      {/* the three things you do, each shown with the real thing */}
      <section className="mx-auto max-w-6xl px-5 mt-20 md:mt-28">
        <h2 className="font-[family-name:var(--font-display)] text-2xl md:text-4xl font-bold tracking-tight">Three steps, about two minutes to start</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          <li className="glass rounded-3xl p-6 flex flex-col">
            <div className="h-28 flex items-center gap-2">
              {/* one scanned face */}
              <div className="grid grid-cols-3 gap-1 p-1.5 rounded-xl bg-black/50 ring-1 ring-white/10">
                {["#1d5fd1", "#ffd60a", "#00a651", "#d6213b", "#00a651", "#f4f6fb", "#1d5fd1", "#00a651", "#ff7a1a"].map((c, i) => (
                  <span key={i} className="w-6 h-6 rounded-md" style={{ background: c }} />
                ))}
              </div>
              <span className="text-xs text-muted ml-2">
                6 faces,
                <br />
                54 stickers
              </span>
            </div>
            <h3 className="mt-4 text-lg font-semibold">1. Show it your cube</h3>
            <p className="mt-2 text-sm text-muted leading-relaxed">
              Scan each face with your camera, or tap the colours in by hand. Rulve checks that it&apos;s a real, solvable cube and points at the sticker if something&apos;s off.
            </p>
          </li>
          <li className="glass rounded-3xl p-6 flex flex-col">
            <div className="h-28 flex flex-col justify-center gap-2">
              <div className="flex flex-wrap gap-1.5">
                {["R", "U", "R'", "U'"].map((m, i) => (
                  <span key={m} className={`move-chip text-base ${i === 1 ? "bg-cube-y text-black" : i < 1 ? "bg-white/5 text-white/45" : "bg-white/10"}`}>
                    {m}
                  </span>
                ))}
              </div>
              <span className="text-xs text-muted">U: top layer to the left</span>
            </div>
            <h3 className="mt-4 text-lg font-semibold">2. Copy each turn</h3>
            <p className="mt-2 text-sm text-muted leading-relaxed">
              Your cube solves itself in 3D, one move at a time. Every move is spelled out in plain words, so you don&apos;t need to know the letters yet.
            </p>
          </li>
          <li className="glass rounded-3xl p-6 flex flex-col">
            <div className="h-28 flex items-center gap-4">
              <LastLayerDiagram state={caseOf(SUNE)} mode="oll" size={96} />
              <span className="text-xs text-muted leading-relaxed">
                <span className="block text-fg font-semibold text-sm">Sune</span>
                <span className="font-mono text-cube-y/90">{SUNE}</span>
              </span>
            </div>
            <h3 className="mt-4 text-lg font-semibold">3. Learn why it works</h3>
            <p className="mt-2 text-sm text-muted leading-relaxed">
              Each step shows the pattern to look for and the algorithm that fixes it. After a few solves you&apos;ll recognise them without the app.
            </p>
          </li>
        </ol>
      </section>

      {/* four methods, compared by how many moves they take */}
      <section className="mx-auto max-w-6xl px-5 mt-20 md:mt-28">
        <h2 className="font-[family-name:var(--font-display)] text-2xl md:text-4xl font-bold tracking-tight">One cube, four ways to solve it</h2>
        <p className="mt-3 text-muted max-w-[40rem] leading-relaxed">
          Start with the easiest method and move up when you&apos;re ready. Harder methods mean more to learn, but far fewer turns. These are the average moves per solve.
        </p>
        <ul className="mt-8 divide-y divide-white/8 border-y border-white/8">
          {levels.map((l) => (
            <li key={l.id}>
              <Link
                href={`/solve?method=${l.id}`}
                className="group grid gap-x-6 gap-y-2 py-5 md:grid-cols-[15rem_1fr_7rem] md:items-center transition-colors hover:bg-white/[0.03] md:px-3 md:-mx-3 rounded-xl"
              >
                <span>
                  <span className="block text-lg font-semibold">{l.name}</span>
                  <span className="block text-sm text-muted leading-snug mt-0.5">{l.what}</span>
                </span>
                <span className="block h-3 rounded-full bg-white/5 overflow-hidden" aria-hidden>
                  <span className="block h-full rounded-full" style={{ width: `${(l.moves / MOST) * 100}%`, background: l.color }} />
                </span>
                <span className="flex items-baseline gap-1.5 md:justify-end">
                  <span className="font-mono text-2xl font-bold tabular-nums">{l.moves}</span>
                  <span className="text-xs text-muted">moves</span>
                  <span className="ml-auto md:hidden text-sm text-cube-y">Try it</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* the other tools */}
      <section className="mx-auto max-w-6xl px-5 mt-20 md:mt-28">
        <h2 className="font-[family-name:var(--font-display)] text-2xl md:text-4xl font-bold tracking-tight">When you want to get fast</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <Link href="/algorithms" className="glass rounded-3xl p-6 transition-colors hover:bg-white/8">
            <div className="h-24 flex items-center gap-3">
              <LastLayerDiagram state={caseOf("R U R' U' R' F R2 U' R' U' R U R' F'")} mode="pll" size={76} />
              <LastLayerDiagram state={caseOf("r U R' U' r' F R F'")} mode="oll" size={76} />
              <F2LDiagram state={caseOf("R U R'")} size={76} />
            </div>
            <h3 className="mt-4 text-lg font-semibold">Algorithm library</h3>
            <p className="mt-2 text-sm text-muted leading-relaxed">All 141 algorithms with a picture, a 3D replay and a quiz that shows them from every angle.</p>
          </Link>
          <Link href="/timer" className="glass rounded-3xl p-6 transition-colors hover:bg-white/8">
            <div className="h-24 flex flex-col justify-center">
              <span className="font-mono text-5xl font-bold tabular-nums leading-none">0.00</span>
              <span className="text-xs text-muted mt-2">Hold, let go, solve</span>
            </div>
            <h3 className="mt-4 text-lg font-semibold">Speed timer</h3>
            <p className="mt-2 text-sm text-muted leading-relaxed">Competition-style scrambles, averages of 5 and 12, and a chart of your progress, saved on your device.</p>
          </Link>
          <Link href="/train" className="glass rounded-3xl p-6 transition-colors hover:bg-white/8">
            <div className="h-24 flex items-center gap-3">
              <F2LDiagram state={caseOf("F' U' F R U R'")} size={84} />
              <span className="text-xs text-muted leading-relaxed">
                Your slowest cases
                <br />
                come up more often
              </span>
            </div>
            <h3 className="mt-4 text-lg font-semibold">Trainers</h3>
            <p className="mt-2 text-sm text-muted leading-relaxed">Drill single cases against the clock, and practise planning the cross before you touch the cube.</p>
          </Link>
        </div>
      </section>

      <section id="backup" className="mx-auto max-w-6xl px-5 mt-20 md:mt-28 scroll-mt-6">
        <BackupPanel />
      </section>

      <section className="mx-auto max-w-6xl px-5 mt-20 md:mt-28 mb-10">
        <div className="rounded-3xl p-8 md:p-14 bg-cube-y text-black md:flex md:items-center md:justify-between md:gap-10">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-3xl md:text-5xl font-bold tracking-tight">Got a scrambled cube nearby?</h2>
            <p className="mt-3 text-black/70 max-w-[32rem]">It takes about two minutes to scan it. The solve takes as long as you like.</p>
          </div>
          <Link href="/solve" className="btn mt-6 md:mt-0 shrink-0 px-7 py-4 text-base bg-black text-white hover:bg-black/85">
            Solve my cube
          </Link>
        </div>
        <footer className="mt-10 text-center text-xs text-muted pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-2">Rulve = Rubik&apos;s + solve</footer>
      </section>
    </main>
  );
}
