import type { Metadata } from "next";
import { PostDetail } from "@/features/thread/PostDetail";
import { publicDiscussion, publicThread, excerpt, worthFinding } from "@/lib/seo";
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
  const text = excerpt(post.content || post.title || "Shared a post");
  const img = post.media_urls?.find((u) => !/\.(mp4|webm|mov)(\?|$)/i.test(u));
  // A Guide's dispatch is shared with the picture of the article behind it.
  const dispatch = dispatchOf(post);
  const card = img ?? (dispatch ? `${env.siteUrl}${dispatch.path}/opengraph-image` : `${env.siteUrl}/post/${post.id}/card`);
  return {
    // A discussion is found by its question, not by who asked it.
    title: post.title ? (post.community ? `${post.title} · ${post.community.name}` : post.title) : `${who} on Alienbook: “${excerpt(post.content, 70)}”`,
    description: text,
    alternates: { canonical: `/post/${post.id}` },
    openGraph: { type: "article", title: post.title ?? `${who} on Alienbook`, description: text, url: `/post/${post.id}`, publishedTime: post.created_at, images: [{ url: card }] },
    twitter: { card: "summary_large_image", title: post.title ?? `${who} on Alienbook`, description: text, images: [card] },
    robots: { index: worthFinding(post), follow: true },
  };
}

export default async function PostPage({ params }: Props) {
  const { id } = await params;
  const d = await publicDiscussion(id).catch(() => null), post = d?.post;
  const by = (a: NonNullable<typeof post>["author"]) => (a ? { "@type": a.is_demo ? "Organization" : "Person", name: a.display_name, alternateName: "@" + a.handle, url: `${env.siteUrl}/profile/${a.handle}` } : undefined);
  const ld = post && !post.deleted ? {
    "@context": "https://schema.org", "@type": post.community && !post.parent_id ? "DiscussionForumPosting" : "SocialMediaPosting", headline: post.title ?? excerpt(post.content, 110), text: post.content || post.title,
    ...(post.community ? { isPartOf: { "@type": "WebPage", name: post.community.name, url: `${env.siteUrl}/communities/${post.community.slug}` } } : {}),
    comment: d.replies.filter((r) => !r.deleted && r.content && !r.author?.is_protected).map((r) => ({ "@type": "Comment", text: r.content, datePublished: r.created_at, url: `${env.siteUrl}/post/${r.id}`, author: by(r.author) })),
    datePublished: post.created_at, dateModified: post.edited_at ?? post.created_at, url: `${env.siteUrl}/post/${post.id}`,
    author: by(post.author),
    interactionStatistic: [
      { "@type": "InteractionCounter", interactionType: "https://schema.org/LikeAction", userInteractionCount: post.counts.resonate },
      { "@type": "InteractionCounter", interactionType: "https://schema.org/ShareAction", userInteractionCount: post.counts.transmit },
      { "@type": "InteractionCounter", interactionType: "https://schema.org/CommentAction", userInteractionCount: post.counts.replies },
    ],
  } : null;
  return (
    <>
      {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} /> : null}
      <PostDetail id={id} initial={d && !d.post.deleted ? d : null} />
    </>
  );
}
