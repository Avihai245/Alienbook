import { OG_SIZE, OG_TYPE } from "@/features/share/og";
import { starCard } from "@/features/star/og";

export const alt = "Find your star on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export default function Image() { return starCard(null); }
