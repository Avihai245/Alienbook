import type { Metadata } from "next";
import { SoundHealing } from "@/features/creative/SoundHealing";

export const metadata: Metadata = { title: "Breath & Sound", description: "Tones, binaural beats and singing bowls for calm and focus, generated live on your device. Not a medical treatment.", alternates: { canonical: "/sound" } };
export default function Page() { return <SoundHealing />; }
