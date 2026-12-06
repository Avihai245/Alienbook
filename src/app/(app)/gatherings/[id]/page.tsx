import type { Metadata } from "next";
import { GatheringDetail } from "@/features/gatherings/GatheringDetail";

export const metadata: Metadata = { title: "Gathering" };
type Props = { params: Promise<{ id: string }> };
export default async function Page({ params }: Props) { const { id } = await params; return <GatheringDetail id={id} />; }
