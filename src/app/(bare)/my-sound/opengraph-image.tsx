import { OG_SIZE, OG_TYPE } from "@/features/share/og";
import { nameCard } from "@/features/creative/name-og";

export const alt = "What does your name sound like? On Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export default function Image() { return nameCard(null); }
