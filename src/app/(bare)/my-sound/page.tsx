import type { Metadata } from "next";
import { NamePage } from "@/features/creative/NamePage";

const title = "What does your name sound like?", description = "Every letter is a note. Type your name, hear its melody, see the figure it draws, and send it as a video. Free, no account needed.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/my-sound" }, openGraph: { title, description, url: "/my-sound" }, twitter: { card: "summary_large_image", title, description } };
export default function Page() { return <NamePage />; }
