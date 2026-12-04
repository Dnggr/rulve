import Link from "next/link";
import HeroCube from "@/components/HeroCube";
import { Logo } from "@/components/ui";

const steps = [
  {
    n: "01",
    title: "Enter your cube",
    text: "Scan each face with your camera (or paint them by hand). We check that it's a real, solvable cube before going on.",
    color: "var(--cube-y)",
  },
  {
    n: "02",
    title: "Follow along in 3D",
    text: "Your cube appears in 3D and solves itself one move at a time. Copy each turn on your real cube, at your own pace.",
    color: "var(--cube-g)",
  },
  {
    n: "03",
    title: "Learn the why",
    text: "Every step explains its goal and the algorithm behind it, so after a few solves you won't need the app anymore.",
    color: "var(--cube-b)",
  },
];

const levels = [
  { name: "Beginner", sub: "Layer by layer · 7 stages · 6 algorithms", ready: true, color: "var(--cube-g)" },
  { name: "Intermediate", sub: "4-look last layer · 15 algorithms", ready: true, color: "var(--cube-y)" },
  { name: "Advanced", sub: "Full CFOP · 41 F2L cases, 57 OLL, 21 PLL", ready: true, color: "var(--cube-o)" },
  { name: "Master", sub: "~20-move solutions · timer · case and cross trainers", ready: true, color: "var(--cube-r)" },
];

export default function Home() {
  return (
    <main className="flex-1 w-full">
      <header className="mx-auto max-w-6xl px-5 pt-[max(1.25rem,env(safe-area-inset-top))] flex items-center justify-between">
        <Logo />
        <nav className="flex items-center gap-4">
          <Link href="/algorithms" className="hidden sm:inline text-sm text-muted hover:text-fg">
            Algorithms
          </Link>
          <Link href="/timer" className="text-sm text-muted hover:text-fg">
            Timer
          </Link>
          <Link href="/train" className="text-sm text-muted hover:text-fg">
            Train
          </Link>
          <Link href="/solve" className="btn btn-ghost px-4 py-2 text-sm">
            Open solver
          </Link>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-5 pt-6 md:pt-14 grid md:grid-cols-2 gap-6 md:gap-10 items-center">
        <div className="order-2 md:order-1 fade-up">
          <p className="inline-flex items-center gap-2 text-xs font-medium text-muted glass rounded-full px-3 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-cube-g animate-pulse" /> Free · runs in your browser
          </p>
          <h1 className="mt-4 font-[family-name:var(--font-display)] text-4xl sm:text-5xl md:text-6xl font-bold leading-[1.05] tracking-tight">
            Solve <span className="text-gradient">your</span> Rubik&apos;s cube.
            <br />
            Then learn to do it yourself.
          </h1>
          <p className="mt-5 text-base sm:text-lg text-muted max-w-md">
            Rulve copies your scrambled cube into 3D, solves it step by step, and teaches you every algorithm — from
            your first solve to advanced methods.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/solve" className="btn btn-primary px-6 py-3.5 text-base">
              Start solving →
            </Link>
            <Link href="/solve#demo" className="btn btn-ghost px-5 py-3.5 text-base">
              Try a random cube
            </Link>
          </div>
        </div>
        <div className="order-1 md:order-2 relative h-[42vh] min-h-[280px] md:h-[520px]">
          <div className="absolute inset-[12%] rounded-full bg-cube-y/10 blur-3xl" aria-hidden />
          <HeroCube />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 mt-16 md:mt-24">
        <h2 className="font-[family-name:var(--font-display)] text-2xl md:text-3xl font-bold">How it works</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {steps.map((s) => (
            <div key={s.n} className="glass rounded-2xl p-5 relative overflow-hidden">
              <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full blur-2xl opacity-25" style={{ background: s.color }} />
              <span className="font-mono text-sm" style={{ color: s.color }}>
                {s.n}
              </span>
              <h3 className="mt-2 text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted leading-relaxed">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 mt-16 md:mt-24">
        <h2 className="font-[family-name:var(--font-display)] text-2xl md:text-3xl font-bold">From beginner to master</h2>
        <p className="mt-2 text-muted">
          Start with the easiest method. Move up when you&apos;re ready —{" "}
          <Link href="/algorithms" className="text-cube-y">
            browse every algorithm and quiz yourself
          </Link>
          .
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {levels.map((l, i) => (
            <div key={l.name} className={`glass rounded-2xl p-5 ${l.ready ? "" : "opacity-60"}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-muted">Level {i + 1}</span>
                {l.ready ? (
                  <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-cube-g/20 text-[#5ee39a]">Available</span>
                ) : (
                  <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-white/10 text-muted">Coming soon</span>
                )}
              </div>
              <div className="mt-4 h-1 w-10 rounded-full" style={{ background: l.color }} />
              <h3 className="mt-3 text-lg font-semibold">{l.name}</h3>
              <p className="mt-1 text-sm text-muted">{l.sub}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 my-16 md:my-24">
        <div className="glass rounded-3xl p-8 md:p-12 text-center relative overflow-hidden">
          <div className="absolute inset-x-0 -bottom-24 h-48 bg-cube-y/20 blur-3xl" aria-hidden />
          <h2 className="font-[family-name:var(--font-display)] text-3xl md:text-4xl font-bold relative">Grab your cube.</h2>
          <p className="mt-3 text-muted relative">It takes about 2 minutes to enter it. Solving takes as long as you like.</p>
          <Link href="/solve" className="btn btn-primary px-7 py-3.5 mt-6 relative">
            Start solving →
          </Link>
        </div>
        <footer className="mt-10 text-center text-xs text-muted pb-[env(safe-area-inset-bottom)]">
          rulve = rubik&apos;s + solve · Built with Three.js &amp; Next.js
        </footer>
      </section>
    </main>
  );
}
