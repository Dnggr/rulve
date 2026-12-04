import type { Metadata } from "next";
import RulveApp from "@/components/RulveApp";

export const metadata: Metadata = {
  title: "Solver — Rulve",
  description: "Enter your Rubik's cube and learn to solve it step by step.",
};

export default function SolvePage() {
  return <RulveApp />;
}
