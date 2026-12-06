import type { Metadata } from "next";
import { ArchiveView } from "@/features/atlas/ArchiveView";

export const metadata: Metadata = { title: "The Archive: UFO footage, files and hearings", description: "The essential official UAP videos, documents, congressional hearings and documentaries, with what to watch for in each.", alternates: { canonical: "/atlas/archive" } };
export default function Page() { return <ArchiveView />; }
