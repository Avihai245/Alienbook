import type { Metadata } from "next";
import { ScriptsHome } from "@/features/readings/ScriptsHome";

export const metadata: Metadata = {
  title: "Learn to read ancient scripts",
  description: "Short lessons in Babylonian, Maya and Greek numbers, a printed page from 1561 and the message we sent to the stars. Each one ends on something they really wrote.",
  alternates: { canonical: "/learn/scripts" },
};
export default function Page() { return <ScriptsHome />; }
