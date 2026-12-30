"use client";
import Link from "next/link";
import { Fragment, memo, useMemo } from "react";
import { BookOpen, CalendarDays, FileSearch, Gamepad2, GraduationCap, Hash, Landmark, Layers, LayoutGrid, MessageSquare, Newspaper, Radar, User, Users, AudioLines, type LucideIcon } from "lucide-react";
import { blocks, inline } from "./markdown";
import type { Card } from "./api";

const ICON: Record<string, LucideIcon> = {
  news: Newspaper, case: FileSearch, history: Landmark, lesson: GraduationCap, lineage: BookOpen, topic: Hash, tracker: Radar, game: Gamepad2, sound: AudioLines, page: LayoutGrid,
  post: MessageSquare, person: User, community: Users, gathering: CalendarDays,
};
const LINK = "font-medium text-ab-ink underline! decoration-ab-ink/60 decoration-1 underline-offset-2 hover:decoration-2";

/** A result from Alienbook: the whole card opens the page. */
export function AliCard({ card }: { card: Card }) {
  const I = ICON[card.kind] ?? Layers, round = card.kind === "person" || card.kind === "community";
  return (
    <Link href={card.href} className="flex items-center gap-3 rounded-2xl border border-ab-line bg-ab-surf p-2.5 pr-4 transition-colors hover:border-ab-accent">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden bg-ab-surf2 text-ab-ink ${round ? "rounded-full" : "rounded-xl"}`}>
        {card.image ? <img src={card.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <I className="h-5 w-5" strokeWidth={1.75} />}
      </span>
      <span className="min-w-0 flex-1">
        <span dir="auto" className="line-clamp-2 text-[15px] font-bold leading-5 text-ab-text">{card.title}</span>
        {card.sub ? <span className="block truncate text-[13px] leading-[18px] text-ab-muted">{card.sub}</span> : null}
      </span>
    </Link>
  );
}

function Rich({ s }: { s: string }) {
  return inline(s).map((x, i) => {
    if (x.t === "bold") return <strong key={i} className="font-bold">{x.s}</strong>;
    if (x.t === "italic") return <em key={i}>{x.s}</em>;
    if (x.t === "code") return <code key={i} dir="ltr" className="rounded bg-ab-surf2 px-1 py-0.5 text-[0.9em]">{x.s}</code>;
    if (x.t === "link") return x.href.startsWith("/") ? <Link key={i} href={x.href} className={LINK}>{x.s}</Link> : <a key={i} href={x.href} target="_blank" rel="noopener noreferrer nofollow" className={LINK}>{x.s}</a>;
    return <Fragment key={i}>{x.s}</Fragment>;
  });
}

/** An answer: text with light formatting, and cards where Ali placed them. */
export const AliText = memo(function AliText({ text, cards }: { text: string; cards?: Card[] }) {
  const list = useMemo(() => blocks(text), [text]);
  const byId = new Map((cards ?? []).map((c) => [c.id, c]));
  return (
    <div className="space-y-2.5 break-words text-[15px] leading-[23px] text-ab-text">
      {list.map((b, i) => {
        if (b.t === "p") return <p key={i} dir="auto" className="whitespace-pre-wrap"><Rich s={b.s} /></p>;
        if (b.t === "h") return <p key={i} dir="auto" className="pt-1 text-[16px] font-bold"><Rich s={b.s} /></p>;
        if (b.t === "quote") return <blockquote key={i} dir="auto" className="whitespace-pre-wrap border-s-2 border-ab-line2 ps-3 text-ab-text2"><Rich s={b.s} /></blockquote>;
        if (b.t === "code") return <pre key={i} dir="ltr" className="overflow-x-auto rounded-xl border border-ab-line bg-ab-surf p-3 text-[13px] leading-5"><code>{b.s}</code></pre>;
        if (b.t === "table") return (
          <div key={i} className="overflow-x-auto"><table dir="auto" className="min-w-full text-[14px] leading-5"><thead><tr>{b.head.map((c, j) => <th key={j} scope="col" className="border-b border-ab-line2 px-2 py-1.5 text-start font-bold"><Rich s={c} /></th>)}</tr></thead>
            <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k} className="border-b border-ab-line px-2 py-1.5 align-top"><Rich s={c} /></td>)}</tr>)}</tbody></table></div>
        );
        if (b.t === "cards") { const found = b.ids.flatMap((id) => byId.get(id) ?? []); return found.length ? <div key={i} className="space-y-2">{found.map((c) => <AliCard key={c.id} card={c} />)}</div> : null; }
        const L = b.ordered ? "ol" : "ul";
        return <L key={i} dir="auto" start={b.ordered ? b.start : undefined} className={`space-y-1 ps-5 ${b.ordered ? "list-decimal" : "list-disc"}`}>{b.items.map((s, j) => <li key={j}><Rich s={s} /></li>)}</L>;
      })}
    </div>
  );
});
