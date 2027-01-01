// The picture of a post that has none of its own, for the link preview. Public posts only, as a signed-out reader sees them.
import { ogCard } from "@/features/share/og";
import { cardText } from "@/features/share/cardText";
import { publicThread } from "@/lib/seo";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const post = await publicThread((await params).id), a = post?.author;
  const open = post && !post.deleted && post.visibility === "public" && !a?.is_protected;
  const res = open ? await ogCard({ eyebrow: cardText(a?.display_name) || "On Alienbook", title: cardText(post.title || post.content) || "See this post on Alienbook", footer: a ? `@${a.handle}` : undefined })
    : await ogCard({ eyebrow: "Alienbook", title: "Share your life with the universe" });
  res.headers.set("Cache-Control", "public, max-age=3600, s-maxage=3600");
  return res;
}
