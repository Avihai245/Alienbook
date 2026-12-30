import type { Metadata } from "next";
import { PostDetail } from "@/features/thread/PostDetail";
import { publicThread, excerpt } from "@/lib/seo";
import { env } from "@/lib/env";
import { dispatchOf } from "@/features/guides/guides";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const post = await publicThread(id);
  // Followers-only, private-community, removed or deleted posts: nothing leaks into metadata.
  if (!post || post.deleted || post.visibility !== "public" || post.author?.is_protected) {
    return { title: "Post", robots: { index: false, follow: false } };
  }
  const who = post.author ? `${post.author.display_name} (@${post.author.handle})` : "Alienbook";
  const text = excerpt(post.content || "Shared a post");
  const img = post.media_urls?.find((u) => !/\.(mp4|webm|mov)(\?|$)/i.test(u));
  // A Guide's dispatch is shared with the picture of the article behind it.
  const dispatch = dispatchOf(post);
  const card = img ?? (dispatch ? `${env.siteUrl}${dispatch.path}/opengraph-image` : undefined);
  return {
    title: `${who} on Alienbook: “${excerpt(post.content, 70)}”`,
    description: text,
    alternates: { canonical: `/post/${post.id}` },
    openGraph: { type: "article", title: `${who} on Alienbook`, description: text, url: `/post/${post.id}`, publishedTime: post.created_at, images: card ? [{ url: card }] : undefined },
    twitter: { card: card ? "summary_large_image" : "summary", title: `${who} on Alienbook`, description: text, images: card ? [card] : undefined },
    robots: { index: !post.author?.is_demo, follow: true },
  };
}

export default async function PostPage({ params }: Props) {
  const { id } = await params;
  const post = await publicThread(id);
  const ld = post && post.visibility === "public" && !post.deleted ? {
    "@context": "https://schema.org", "@type": "SocialMediaPosting", headline: excerpt(post.content, 110), articleBody: post.content,
    datePublished: post.created_at, dateModified: post.edited_at ?? post.created_at, url: `${env.siteUrl}/post/${post.id}`,
    author: post.author ? { "@type": post.author.is_demo ? "Organization" : "Person", name: post.author.display_name, alternateName: "@" + post.author.handle, url: `${env.siteUrl}/profile/${post.author.handle}` } : undefined,
    interactionStatistic: [
      { "@type": "InteractionCounter", interactionType: "https://schema.org/LikeAction", userInteractionCount: post.counts.resonate },
      { "@type": "InteractionCounter", interactionType: "https://schema.org/ShareAction", userInteractionCount: post.counts.transmit },
      { "@type": "InteractionCounter", interactionType: "https://schema.org/CommentAction", userInteractionCount: post.counts.replies },
    ],
  } : null;
  return (
    <>
      {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} /> : null}
      <PostDetail id={id} />
    </>
  );
}
