import type { Metadata } from "next";
import AlgorithmsApp from "@/components/AlgorithmsApp";

export const metadata: Metadata = {
  title: "Algorithms — Rulve",
  description: "Every Rubik's cube algorithm Rulve teaches, with case diagrams, 3D playback and a recognition quiz.",
};

export default function AlgorithmsPage() {
  return <AlgorithmsApp />;
}
