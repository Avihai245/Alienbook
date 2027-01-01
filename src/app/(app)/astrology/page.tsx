import type { Metadata } from "next";
import { AstrologyHome } from "@/features/astrology/AstrologyHome";

const title = "Astrology with the real sky: birth chart, match and today's sky", description = "Free birth chart. See the sign you were given next to the constellation the Sun was really in, your Moon and rising sign, your sign on other planets, and how you fit with someone.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/astrology" }, openGraph: { title, description, url: "/astrology" }, twitter: { card: "summary_large_image", title, description } };
export default function Page() { return <AstrologyHome />; }
