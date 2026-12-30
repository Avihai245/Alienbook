import type { Metadata } from "next";
import { Suspense } from "react";
import { AvatarPage } from "@/features/avatar/AvatarPage";

export const metadata: Metadata = {
  title: "Avatar Studio",
  description: "Choose your being, then your picture: a finished portrait, your own photo turned into your being, or a photo as it is.",
  alternates: { canonical: "/avatar" },
};
export default function Page() { return <Suspense><AvatarPage /></Suspense>; }
