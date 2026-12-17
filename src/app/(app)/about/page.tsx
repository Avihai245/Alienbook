import type { Metadata } from "next";
import { AboutPage } from "@/features/legal/AboutPages";

export const metadata: Metadata = { title: "About", description: "What Alienbook is: a social network and reading room for UAP disclosure, ancient records and inner practice, with sources on every article.", alternates: { canonical: "/about" } };
export default function Page() { return <AboutPage />; }
