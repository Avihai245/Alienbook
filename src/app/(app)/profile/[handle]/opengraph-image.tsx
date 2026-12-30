import { publicProfile } from "@/lib/seo";
import { pageOf } from "@/features/pages/pages";
import { anonServerClient } from "@/lib/supabase/server";
import { memberLabel } from "@/features/profiles/founding";
import { OG_SIZE, OG_TYPE, ogCard } from "@/features/share/og";

export const alt = "A profile on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 3600;

async function memberNo(id: string): Promise<number | null> {
  const sb = anonServerClient();
  if (!sb) return null;
  const { data, error } = await sb.from("profiles").select("member_no").eq("id", id).maybeSingle();
  return error ? null : ((data as { member_no?: number | null } | null)?.member_no ?? null);
}

export default async function Image({ params }: { params: { handle: string } | Promise<{ handle: string }> }) {
  const h = decodeURIComponent((await params).handle).replace(/^@/, "");
  const p = await publicProfile(h);
  if (!p || p.is_protected || p.account_status !== "active") return ogCard({ eyebrow: "On Alienbook", title: `@${h}` });
  const label = pageOf(p) ? "Official Alienbook page" : p.is_demo ? "Alienbook Guide · automated account" : memberLabel(await memberNo(p.id)) ?? "On Alienbook";
  const followers = `${p.followers_count.toLocaleString("en-US")} ${p.followers_count === 1 ? "follower" : "followers"}`;
  return ogCard({ eyebrow: label, title: p.display_name, summary: p.bio, footer: `@${p.handle} · ${followers}` });
}
