"use client";
// What you just posted, right under the box you wrote it in, with one tap to show it to friends.
import { useEffect, useState } from "react";
import { Share2, X } from "lucide-react";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { onPostCreated, onPostRemoved } from "@/features/posts/events";
import { ShareSheet } from "@/features/share/ShareSheet";
import { answerOf } from "@/features/prompts/questions";
import { getThread, isVideoUrl } from "@/lib/api";
import { siteUrl } from "@/lib/site";
import type { Post } from "@/lib/types";

export function useJustPosted() {
  const [post, setPost] = useState<Post | null>(null);
  useEffect(() => {
    const a = onPostCreated(async ({ id, parentId }) => {
      if (parentId) return;
      try { const t = await getThread(id); if (t.post && !t.post.is_burst) { setPost(t.post); window.scrollTo({ top: 0, behavior: "smooth" }); } } catch { /* the feed still has it */ }
    });
    const b = onPostRemoved((id) => setPost((p) => (p?.id === id ? null : p)));
    return () => { a(); b(); };
  }, []);
  return { post, clear: () => setPost(null) };
}

export function JustPosted({ post, onClose }: { post: Post; onClose: () => void }) {
  const [share, setShare] = useState(false);
  const a = post.author, open = post.visibility === "public" && !a?.is_protected, answer = answerOf(post.content);
  return (
    <>
      {open ? (
        <div className="ab-card flex items-center gap-3 !py-2.5" role="status">
          <span className="min-w-0 flex-1 text-[15px] font-bold leading-5 text-ab-text">Your post is live. Who should see it first?</span>
          <button onClick={() => setShare(true)} className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-ab-accent px-4 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Share2 className="h-[18px] w-[18px]" strokeWidth={2.2} />Send it</button>
          <button onClick={onClose} aria-label="Dismiss" className="-mx-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-muted hover:text-ab-text"><X className="h-4 w-4" /></button>
        </div>
      ) : null}
      <TransmissionCard post={post} />
      {share && a ? (
        <ShareSheet url={`${siteUrl()}/post/${post.id}`} title={`${a.display_name} on Alienbook`} text={(answer?.text ?? post.content ?? "").replace(/\s+/g, " ").slice(0, 140)}
          picture={{ name: a.display_name, handle: a.handle, avatar: a.avatar_url, text: answer?.text ?? post.content ?? "", photo: (post.media_urls ?? []).find((u) => !isVideoUrl(u)) ?? null, question: answer?.question.q ?? null }}
          onClose={() => setShare(false)} />
      ) : null}
    </>
  );
}
