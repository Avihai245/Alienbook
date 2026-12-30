import type { Metadata } from "next";
import { WorldsGame } from "@/features/worlds/WorldsGame";

const title = "Every World: a free open world game in your browser", description = "Choose one of six beings, drive through the city, earn credits, buy ships, call yours with your mind, leave Earth and fly through a black hole to other galaxies. Free, nothing to install.";
export const metadata: Metadata = {
  title: { absolute: title }, description, alternates: { canonical: "/every-world" },
  openGraph: { type: "website", title, description, url: "/every-world", images: [{ url: "/games/every-world-og.jpg", width: 1200, height: 630, alt: "A Reptilian and a sports car in Halo City, with a ship above them" }] },
  twitter: { card: "summary_large_image", title, description, images: ["/games/every-world-og.jpg"] },
};
export default function EveryWorld() { return <WorldsGame />; }
