import Link from "next/link";
import { Logo } from "./ui";

const LINKS = [
  { href: "/solve", label: "Solver" },
  { href: "/algorithms", label: "Algorithms" },
  { href: "/timer", label: "Timer" },
  { href: "/train", label: "Train" },
];

/** Top bar shared by the tool pages. */
export default function SiteNav({ active }: { active?: string }) {
  return (
    <header className="mx-auto max-w-6xl px-4 md:px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between gap-3">
      <Logo />
      <nav className="flex items-center gap-2.5 md:gap-5 text-[13px] md:text-sm">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={l.href === active ? "text-fg font-semibold" : "text-muted hover:text-fg"}>
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
