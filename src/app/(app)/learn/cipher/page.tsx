import type { Metadata } from "next";
import { CipherView } from "@/features/readings/CipherView";

export const metadata: Metadata = {
  title: "Today's cipher",
  description: "One line from an old document, hidden behind signs. Count, guess and break it. A new one every day.",
  alternates: { canonical: "/learn/cipher" },
};
export default function Page() { return <CipherView />; }
