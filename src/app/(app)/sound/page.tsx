import type { Metadata } from "next";
import { SoundHealing } from "@/features/creative/SoundHealing";

export const metadata: Metadata = { title: "Breath & Sound", description: "Healing songs, living videos, binaural beats and singing bowls for calm, sleep and focus. Not a medical treatment.", alternates: { canonical: "/sound" } };
export default function Page() { return <SoundHealing />; }
