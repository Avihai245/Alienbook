import type { Metadata } from "next";
import { CommunityPage } from "@/features/communities/CommunityPage";
import { anonServerClient } from "@/lib/supabase/server";
import { excerpt } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };
type PublicCommunity = { slug: string; name: string; description: string | null; visibility: string; status: string; cover_url: string | null } | null;

// Metadata uses the anonymous client: only what a signed-out visitor may see.
async function publicCommunity(slug: string): Promise<PublicCommunity> {
  if (!/^[a-z0-9][a-z0-9-]{2,40}$/.test(slug)) return null;
  const sb = anonServerClient(); if (!sb) return null;
  const { data } = await sb.rpc("get_community", { _slug: slug });
  return (data as PublicCommunity) ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = await publicCommunity(decodeURIComponent(slug).toLowerCase());
  if (!c) return { title: "Community", robots: { index: false } };
  const description = excerpt(c.description || `${c.name} is a community on Alienbook.`, 160);
  return {
    title: c.name, description, alternates: { canonical: `/communities/${c.slug}` },
    openGraph: { type: "website", title: c.name, description, url: `/communities/${c.slug}`, images: c.cover_url ? [{ url: c.cover_url }] : undefined },
    robots: { index: c.visibility !== "private" && c.status === "active", follow: true },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  return <CommunityPage slug={decodeURIComponent(slug).toLowerCase()} />;
}
