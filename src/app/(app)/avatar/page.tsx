import type { Metadata } from "next";
import { AvatarPage } from "@/features/avatar/AvatarPage";

export const metadata: Metadata = {
  title: "Avatar Studio",
  description: "Craft a unique cosmic portrait: species, expression, aura, markings, backdrops and frames.",
  alternates: { canonical: "/avatar" },
};
export default function Page() { return <AvatarPage />; }
