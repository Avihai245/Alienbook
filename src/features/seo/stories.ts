import "server-only";
import { doneBriefs } from "@/features/briefs/server";
import { isSoft } from "@/features/wire/soft";
import type { FeedStory } from "./xml";

/** The newsroom's newest stories, without entertainment and listings (the same rule as the Wire's front page). */
export async function newestStories(limit: number): Promise<FeedStory[]> {
  return (await doneBriefs("wire", limit)).filter((b) => !isSoft(b.title)).map((b) => ({ id: b.ref.slice(5), title: b.title, summary: b.summary, created_at: b.created_at }));
}
