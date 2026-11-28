import type { Metadata } from "next";
import { SoundHealing } from "@/features/creative/SoundHealing";

export const metadata: Metadata = { title: "Sound Healing", description: "Healing frequencies, binaural beats and singing bowls, generated live on your device.", alternates: { canonical: "/sound" } };
export default function Page() { return <SoundHealing />; }
