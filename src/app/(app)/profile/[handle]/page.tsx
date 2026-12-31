import type { Metadata } from "next";
import { pageOf } from "@/features/pages/pages";
import { ProfileScreen } from "@/features/profiles/ProfileView";
import { publicProfile, excerpt } from "@/lib/seo";
import { env } from "@/lib/env";
import { profileWorthIndexing } from "@/features/seo/quality";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const p = await publicProfile(decodeURIComponent(handle));
  if (!p) return { title: "Profile", robots: { index: false } };
  const title = `${p.display_name} (@${p.handle})`;
  const description = excerpt(p.bio || `${p.display_name} is on Alienbook.`, 160);
  return {
    title, description, alternates: { canonical: `/profile/${p.handle}` },
    openGraph: { type: "profile", title, description, url: `/profile/${p.handle}`, images: p.avatar_url ? [{ url: p.avatar_url }] : undefined },
    twitter: { card: "summary", title, description },
    // Demo beings are labeled automation; keep them out of search indexes. Protected accounts too.
    robots: { index: (pageOf(p) ? true : !p.is_demo && profileWorthIndexing(p)) && !p.is_protected && p.account_status === "active", follow: true },
  };
}

export default async function ProfilePage({ params }: Props) {
  const { handle } = await params;
  const h = decodeURIComponent(handle).replace(/^@/, "");
  const p = await publicProfile(h);
  const ld = p && !p.is_protected ? { "@context": "https://schema.org", "@type": "ProfilePage", mainEntity: { "@type": p.is_demo ? "Organization" : "Person", name: p.display_name, alternateName: "@" + p.handle, description: p.bio ?? undefined, url: `${env.siteUrl}/profile/${p.handle}`,
    interactionStatistic: [{ "@type": "InteractionCounter", interactionType: "https://schema.org/FollowAction", userInteractionCount: p.followers_count }] } } : null;
  return (<>{ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} /> : null}<ProfileScreen handle={h} /></>);
}
