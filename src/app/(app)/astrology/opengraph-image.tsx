import { OG_SIZE, OG_TYPE } from "@/features/share/og";
import { astrologyCard } from "@/features/astrology/og";

export const alt = "Astrology on Alienbook, with the real sky";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export default function Image() { return astrologyCard({ con: "Leo", over: "Astrology", title: "Your sign has moved", sub: "The sign you were given, and where the Sun really was the day you were born." }); }
