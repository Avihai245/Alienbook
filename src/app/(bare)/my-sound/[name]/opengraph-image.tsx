import { OG_SIZE, OG_TYPE } from "@/features/share/og";
import { nameCard } from "@/features/creative/name-og";
import { readNameSlug } from "@/features/creative/name-sound";

export const alt = "The sound of a name, on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 86400;
export default async function Image({ params }: { params: { name: string } | Promise<{ name: string }> }) { return nameCard(readNameSlug((await params).name)); }
