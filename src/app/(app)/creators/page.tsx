import type { Metadata } from "next";
import { CreatorsDirectory } from "@/features/extras/creators/CreatorsDirectory";
export const metadata: Metadata = { title: "Creators", description: "Beings on Alienbook ranked by followers.", alternates: { canonical: "/creators" } };
export default function Creators() { return <CreatorsDirectory />; }
