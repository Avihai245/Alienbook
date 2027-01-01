import { OG_SIZE, OG_TYPE, ogCard } from "@/features/share/og";

export const alt = "The Daily Signal on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export default function Image() { return ogCard({ eyebrow: "The Daily Signal", title: "Five true events. Which came first?", summary: "Three tries. A new one every day. No account needed." }); }
