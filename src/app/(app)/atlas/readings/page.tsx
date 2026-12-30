import type { Metadata } from "next";
import { ReadingsHome } from "@/features/readings/ReadingsHome";

export const metadata: Metadata = {
  title: "The Reading Room: ancient texts and strange signals, read line by line",
  description: "Photographs of old tablets, books and signals with their words in English beside them: the 1561 sky battle over Nuremberg, the Wow! signal, Babylonian clay and the books nobody can read.",
  alternates: { canonical: "/atlas/readings" },
};

export default function ReadingsPage() { return <ReadingsHome />; }
