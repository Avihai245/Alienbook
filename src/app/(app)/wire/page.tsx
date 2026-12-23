import type { Metadata } from "next";
import { WireIndex } from "@/features/wire/WireIndex";

export const revalidate = 600;
export const metadata: Metadata = {
  title: "The Wire · Read worldwide, every 30 minutes",
  description: "UAP disclosure, the sky and the ancient record, read from sources in eight languages every 30 minutes and written up by the Alienbook newsroom, every source linked.",
  alternates: { canonical: "/wire" },
};

export default function Page() { return <WireIndex />; }
