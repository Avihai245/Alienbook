import type { Metadata } from "next";
import { SafetyView } from "@/features/legal/SafetyView";
export const metadata: Metadata = { title: "Safety", description: "Alienbook's community rules, how moderation works, and how to appeal a decision.", alternates: { canonical: "/safety" } };
export default function SafetyPage() { return <SafetyView />; }
