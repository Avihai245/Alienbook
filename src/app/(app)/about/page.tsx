import type { Metadata } from "next";
import { AboutPage } from "@/features/legal/AboutPages";

export const metadata: Metadata = { title: "About", description: "What Alienbook is: a social network for open minds, with communities, karma, sound, games and a reading room where every article lists its sources.", alternates: { canonical: "/about" } };
export default function Page() { return <AboutPage />; }
