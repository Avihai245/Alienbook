import type { Metadata } from "next";
import { RaceGame } from "@/features/worlds/RaceGame";

const title = "Star Race: a free 3D spaceship racing game in your browser", description = "Race six ships through rings between the towers of Manhattan, over Las Vegas, under the Golden Gate and across Mars. Free, nothing to install.";
export const metadata: Metadata = {
  title: { absolute: title }, description, alternates: { canonical: "/star-race" },
  openGraph: { type: "website", title, description, url: "/star-race", images: [{ url: "/games/star-race-og.jpg", width: 1200, height: 630, alt: "Ships racing between the towers of Manhattan" }] },
  twitter: { card: "summary_large_image", title, description, images: ["/games/star-race-og.jpg"] },
};
export default function StarRace() { return <RaceGame kind="ship" />; }
