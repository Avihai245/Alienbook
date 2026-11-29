import type { Metadata } from "next";
import { SoulMatch } from "@/features/extras/dating/SoulMatch";
export const metadata: Metadata = { title: "Soul Match", robots: { index: false }, alternates: { canonical: "/dating" } };
export default function Dating() { return <SoulMatch />; }
