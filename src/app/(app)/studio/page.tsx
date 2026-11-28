import type { Metadata } from "next";
import { BeingStudio } from "@/features/creative/BeingStudio";

export const metadata: Metadata = { title: "Being Studio", robots: { index: false, follow: false } };
export default function Page() { return <BeingStudio />; }
