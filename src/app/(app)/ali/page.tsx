import type { Metadata } from "next";
import { AliScreen } from "@/features/extras/ali/AliScreen";
export const metadata: Metadata = { title: "Ali", robots: { index: false }, alternates: { canonical: "/ali" } };
export default function Ali() { return <AliScreen />; }
