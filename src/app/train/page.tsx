import type { Metadata } from "next";
import TrainApp from "@/components/TrainApp";

export const metadata: Metadata = {
  title: "Train — Rulve",
  description: "Drill your slowest OLL, PLL and F2L cases, and practise planning the cross during inspection.",
};

export default function TrainPage() {
  return <TrainApp />;
}
