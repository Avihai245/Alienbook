import type { Metadata } from "next";
import { WorldsGame } from "@/features/worlds/WorldsGame";

const title = "Every World: a free open world game in your browser", description = "Land in Las Vegas as one of 29 peoples. Take a car or a ship, work for credits, break into Area 51, leave Earth and fly through a black hole to other galaxies. Free, nothing to install.";
export const metadata: Metadata = {
  title: { absolute: title }, description, alternates: { canonical: "/every-world" },
  openGraph: { type: "website", title, description, url: "/every-world", images: [{ url: "/games/every-world-og.jpg", width: 1200, height: 630, alt: "A Reptilian and a sports car on the Las Vegas Strip at sunset, with a ship above them" }] },
  twitter: { card: "summary_large_image", title, description, images: ["/games/every-world-og.jpg"] },
};
export default function EveryWorld() { return <WorldsGame />; }
