import type { Metadata } from "next";
import { RaceGame } from "@/features/worlds/RaceGame";

const title = "Street Race: a free 3D car racing game in your browser", description = "Race six cars on the real streets of Las Vegas, New York and San Francisco. Drift, boost, and cross the Golden Gate at sunset. Free, nothing to install.";
export const metadata: Metadata = {
  title: { absolute: title }, description, alternates: { canonical: "/street-race" },
  openGraph: { type: "website", title, description, url: "/street-race", images: [{ url: "/games/street-race-og.jpg", width: 1200, height: 630, alt: "A lime ALIENBOOK ONE leading a race in Las Vegas" }] },
  twitter: { card: "summary_large_image", title, description, images: ["/games/street-race-og.jpg"] },
};
export default function StreetRace() { return <RaceGame kind="car" />; }
