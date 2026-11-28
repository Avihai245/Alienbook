import type { Metadata } from "next";
import { PostStudio } from "@/features/creative/PostStudio";

export const metadata: Metadata = { title: "Create post", robots: { index: false, follow: false } };
export default function Page() { return <PostStudio />; }
