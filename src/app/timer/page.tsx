import type { Metadata } from "next";
import TimerApp from "@/components/TimerApp";

export const metadata: Metadata = {
  title: "Timer — Rulve",
  description: "Speedcubing timer with official-style random scrambles, inspection, averages and a progress chart. Saved on your device.",
};

export default function TimerPage() {
  return <TimerApp />;
}
