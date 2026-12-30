"use client";
// One brief, read inside Alienbook: the lead, key points, the full write-up, a question for the community, and the
// sources at the end (small, for anyone who wants the original).
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ExternalLink, MessageSquarePlus, Sparkles } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { blocks, hostOf, type Brief } from "./brief";
import { GoDeeper, Quiz, ReadMarker } from "@/features/learn/LearnBlocks";
import { topicsFor } from "@/features/topics/topics";
import { ListenCard } from "@/features/listen/ListenCard";
import { useOpenSignal } from "@/features/interests/store";
import { briefItem } from "@/features/listen/items";

// **bold** and *italic*, the only inline marks the newsroom writes.
const inline = (t: string) => t.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((s, i) =>
  s.startsWith("**") && s.endsWith("**") && s.length > 4 ? <strong key={i} className="font-semibold text-ab-text">{s.slice(2, -2)}</strong>
  : s.startsWith("*") && s.endsWith("*") && s.length > 2 ? <em key={i}>{s.slice(1, -1)}</em> : s);

export function BriefArticle({ brief, discussText, discussNext }: { brief: Brief; discussText: string; discussNext: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const discuss = () => (user ? compose.open({ text: discussText }) : router.push(`/auth?next=${encodeURIComponent(discussNext)}`));
  const bs = brief.body ? blocks(brief.body) : [];
  const listen = useMemo(() => (brief.body ? briefItem(brief, discussNext, !!user) : null), [brief, discussNext, user]);
  useOpenSignal(brief.ref, `${brief.title} ${brief.summary ?? ""}`);
  const topics = topicsFor(`${brief.title} ${brief.summary ?? ""}`);
  // Google News redirect links are how a story reached us, not a source: readers get the publishers themselves.
  const sources = (brief.sources ?? []).filter((s) => /^https:\/\//.test(s.url) && !/^https:\/\/news\.google\.com\//.test(s.url));
  return (
    <article data-listen={brief.ref} className="px-5 pb-8 md:px-8">
      {listen ? <ListenCard item={listen} className="mb-6" /> : null}
      {brief.summary ? <p data-part="lede" className="text-[19px] font-semibold leading-7 text-ab-text">{brief.summary}</p> : null}
      {brief.key_points?.length ? (
        <ul className="mt-5 space-y-2 rounded-2xl border border-ab-line bg-ab-surf p-4">
          {brief.key_points.map((k, i) => <li key={i} className="flex gap-2.5 text-[15px] leading-6 text-ab-text"><span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-ab-accent" />{k}</li>)}
        </ul>
      ) : null}
      {topics.length ? (
        <p className="mt-4 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-ab-muted">Topics</span>
          {topics.map((t) => <Link key={t.slug} href={`/atlas/t/${t.slug}`} className="inline-flex h-8 items-center rounded-full border border-ab-line2 px-3 text-[13px] font-semibold text-ab-text hover:bg-ab-text/[0.04]">{t.title}</Link>)}
        </p>
      ) : null}
      <div className="mt-6 space-y-4">
        {bs.map((b, i) => b.kind === "h"
          ? <h2 key={i} data-part={i} className="pt-2 text-[20px] font-extrabold leading-7 text-ab-text">{b.text}</h2>
          : <p key={i} data-part={i} className="text-[16px] leading-[1.75] text-ab-text/90">{inline(b.text)}</p>)}
      </div>
      <ReadMarker refKey={brief.ref} />
      {brief.quiz?.length ? <Quiz refKey={brief.ref} items={brief.quiz} /> : null}
      {brief.question ? (
        <div className="mt-8 rounded-2xl border border-ab-accent/40 bg-ab-accent/[0.06] p-5">
          <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-ab-ink">Open question</p>
          <p data-part="q" className="mt-1.5 text-[18px] font-bold leading-6 text-ab-text">{brief.question}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={discuss} className="inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><MessageSquarePlus className="h-5 w-5" />Share your view</button>
            <Link href={`/ali?ask=${encodeURIComponent(`Tell me more about "${brief.title}". What is solid evidence here, and what is still open?`)}`} className="inline-flex h-11 items-center gap-2 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]"><AliGlyph size={22} />Ask Ali about this</Link>
          </div>
        </div>
      ) : null}
      <footer className="mt-8 border-t border-ab-line pt-4">
        <p className="flex items-start gap-1.5 text-[13px] leading-5 text-ab-muted"><Sparkles className="h-3.5 w-3.5 shrink-0 text-ab-ink" /><span>Written by the Alienbook newsroom with AI assistance, from the public sources below. <Link href="/about/editorial" className="font-semibold text-ab-text hover:underline">How we write</Link> · <Link href={`/support?topic=content&from=${encodeURIComponent(discussNext)}`} className="font-semibold text-ab-text hover:underline">Report a mistake</Link> · Updated {new Date(brief.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span></p>
        {sources.length ? (
          <>
            <p className="mt-3 text-[12px] font-bold uppercase tracking-[0.14em] text-ab-muted">Sources</p>
            <ul className="mt-1.5 space-y-1">
              {sources.map((s) => (
                <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex max-w-full items-center gap-1 text-[13px] text-ab-muted hover:text-ab-text hover:underline"><span className="truncate">{s.title || hostOf(s.url)}</span><span className="shrink-0 text-ab-muted/70">· {hostOf(s.url)}</span><ExternalLink className="h-3 w-3 shrink-0" /></a></li>
              ))}
            </ul>
          </>
        ) : null}
      </footer>
      <GoDeeper refKey={brief.ref} />
    </article>
  );
}

export function BriefPending({ note }: { note?: string }) {
  return (
    <div className="mx-5 my-6 rounded-2xl border border-dashed border-ab-line2 p-5 md:mx-8">
      <p className="flex items-center gap-2 text-[15px] font-bold text-ab-text"><span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ab-accent opacity-60 motion-reduce:hidden" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ab-accent" /></span>Our newsroom is writing this one</p>
      <p className="mt-1 text-[14px] leading-6 text-ab-muted">{note ?? "The full Alienbook brief appears here within a few minutes. Come back soon, or start the conversation now."}</p>
    </div>
  );
}
