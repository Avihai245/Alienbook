// The picture of a community that has no cover, for the link preview.
import { ogCard } from "@/features/share/og";
import { cardText } from "@/features/share/cardText";
import { publicCommunity } from "@/lib/seo";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const c = await publicCommunity(decodeURIComponent((await params).slug).toLowerCase());
  const open = c && c.visibility !== "private" && c.status === "active";
  const res = await ogCard({ eyebrow: "Community", title: (open && cardText(c.name)) || "Find your people on Alienbook", summary: open ? cardText(c.description) : null });
  res.headers.set("Cache-Control", "public, max-age=3600, s-maxage=3600");
  return res;
}
