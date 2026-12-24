// "What's happening", computed from the newsroom's own work: which topics the Wire wrote about this week, and whether
// that is more than the week before. Every number is a count of real, finished stories; nothing is estimated.
// Pure functions (no I/O), shared by the right rail, Explore and the tests.
import { TOPICS, matchesTopic, type Topic } from "@/features/topics/topics";
import { isSoft } from "@/features/wire/soft";

export type Story = { id: string; title: string; summary: string | null; topic: string; at: string };
export type Trend = { topic: Topic; week: number; prev: number; rising: boolean; href: string };

const WEEK = 7 * 86_400_000;

/** Topics with at least `min` stories in the last 7 days, most covered first; "rising" when this week beats last. */
export function computeTrends(stories: Story[], now = Date.now(), min = 2): Trend[] {
  const fresh = stories.filter((s) => !isSoft(s.title));
  const out: Trend[] = [];
  for (const t of TOPICS) {
    let week = 0, prev = 0;
    for (const s of fresh) {
      const age = now - new Date(s.at).getTime();
      if (age < 0 || age >= 2 * WEEK || !matchesTopic(t, `${s.title} ${s.summary ?? ""}`)) continue;
      if (age < WEEK) week++; else prev++;
    }
    if (week >= min) out.push({ topic: t, week, prev, rising: week > prev, href: `/atlas/t/${t.slug}` });
  }
  return out.sort((a, b) => b.week - a.week || Number(b.rising) - Number(a.rising) || a.topic.title.localeCompare(b.topic.title));
}

/** The newest stories that are news (not entertainment or listings). */
export function topStories(stories: Story[], n = 3): Story[] {
  return stories.filter((s) => !isSoft(s.title)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, n);
}

/** "12 stories this week", "1 story this week". */
export const storiesLabel = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "story" : "stories"} this week`;
