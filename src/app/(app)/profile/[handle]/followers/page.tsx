import type { Metadata } from "next";
import { FollowList } from "@/features/profiles/FollowList";
export const metadata: Metadata = { robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  return <FollowList handle={decodeURIComponent(handle)} kind="followers" />;
}
