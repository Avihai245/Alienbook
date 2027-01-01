import type { Metadata } from "next";
import { WireIndex } from "@/features/wire/WireIndex";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "News in plain words, with sources",
  description: "AI, business, blockchain, technology, space, UFO disclosure, archaeology and everyday life: the news in plain words, every story with its sources.",
  alternates: { canonical: "/wire" },
};

export default function Page() { return <WireIndex />; }
