import "server-only";
import { anonServerClient } from "@/lib/supabase/server";
import type { CommunityCard } from "@/features/communities/types";
import type { Post } from "@/lib/types";
import type { SubjectCounts } from "./subjects";

// Everything here is read as a signed-out visitor, so only what anyone may see reaches the page.
export async function subjectCounts(): Promise<SubjectCounts> {
  const { data } = (await anonServerClient({ fresh: true })?.rpc("get_subjects")) ?? { data: null };
  return (data as SubjectCounts | null) ?? {};
}
export async function subjectDiscussions(subject: string | null, limit = 20): Promise<Post[]> {
  const { data } = (await anonServerClient({ fresh: true })?.rpc("subject_feed", { _subject: subject, _sort: "hot", _offset: 0, _limit: limit })) ?? { data: null };
  return (data as { items?: Post[] } | null)?.items ?? [];
}
export async function subjectCommunities(subject: string): Promise<CommunityCard[]> {
  const { data } = (await anonServerClient({ fresh: true })?.rpc("list_communities", { _tab: "trending", _subject: subject, _limit: 24 })) ?? { data: null };
  return (data as { items?: CommunityCard[] } | null)?.items ?? [];
}
