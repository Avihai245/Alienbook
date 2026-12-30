import type { Metadata } from "next";
import { AboutPage } from "@/features/legal/AboutPages";

export const metadata: Metadata = { title: "About", description: "What Alienbook is: the social network for everyone, from Earth to the farthest star. Powered by karma and built on truth, with communities, messages, sound, games and news that lists its sources.", alternates: { canonical: "/about" } };
export default function Page() { return <AboutPage />; }
