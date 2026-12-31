import type { Metadata } from "next";
import { env } from "@/lib/env";
import { WireIndex } from "@/features/wire/WireIndex";

export const revalidate = 600;
export const metadata: Metadata = {
  title: "UFO News Today: UAP, Space and Ancient Discoveries",
  description: "The latest UFO and UAP news, space discoveries and archaeology, gathered from reports in eight languages and explained in plain words. Every story lists its sources.",
  alternates: { canonical: "/wire", types: { "application/rss+xml": `${env.siteUrl}/feed.xml` } },
};

export default function Page() { return <WireIndex />; }
