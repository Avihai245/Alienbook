import type { Metadata } from "next";
import { CommunityPage } from "@/features/communities/CommunityPage";
import { excerpt, publicCommunity } from "@/lib/seo";
import { env } from "@/lib/env";
import { CommunityFirst } from "@/features/seo/first";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = await publicCommunity(decodeURIComponent(slug).toLowerCase());
  if (!c) return { title: "Community", robots: { index: false } };
  const description = excerpt(c.description || `${c.name} is a community on Alienbook.`, 160);
  const card = c.cover_url ?? `${env.siteUrl}/communities/${c.slug}/card`;
  return {
    title: c.name, description, alternates: { canonical: `/communities/${c.slug}` },
    openGraph: { type: "website", title: c.name, description, url: `/communities/${c.slug}`, images: [{ url: card }] },
    twitter: { card: "summary_large_image", title: c.name, description, images: [card] },
    robots: { index: c.visibility !== "private" && c.status === "active", follow: true },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const s = decodeURIComponent(slug).toLowerCase();
  return <CommunityPage slug={s} first={<CommunityFirst slug={s} />} />;
}
