import type { Metadata } from "next";
import { Landing, type LandingRoom } from "@/features/landing/Landing";
import { ROOM_SCENES } from "@/features/communities/RoomScene";
import { JsonLd } from "@/features/briefs/JsonLd";
import { doneBriefs } from "@/features/briefs/server";
import { isSoft } from "@/features/wire/soft";
import { env } from "@/lib/env";
import { anonServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { alternates: { canonical: "/" } };
export const revalidate = 300;

async function rooms(): Promise<LandingRoom[]> {
  const sb = anonServerClient(); if (!sb) return [];
  const { data } = await sb.from("communities").select("slug,name,description").in("slug", Object.keys(ROOM_SCENES)).eq("status", "active").eq("visibility", "public");
  return (data as LandingRoom[] | null) ?? [];
}

export default async function Home() {
  const [r, wire] = await Promise.all([rooms().catch(() => []), doneBriefs("wire", 30).catch(() => [])]);
  const stories = wire.filter((b) => !isSoft(b.title)).slice(0, 4).map((b) => ({ id: b.ref.slice(5), title: b.title }));
  const ld = JSON.stringify({ "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", "@id": `${env.siteUrl}/#org`, name: "Alienbook", url: env.siteUrl, logo: `${env.siteUrl}/icons/icon-512.png` },
    { "@type": "WebSite", name: "Alienbook", url: env.siteUrl, publisher: { "@id": `${env.siteUrl}/#org` } },
  ] }).replace(/</g, "\\u003c");
  return <><JsonLd json={ld} /><Landing rooms={r} stories={stories} /></>;
}
