"use client";
import { useRouter } from "next/navigation";
import { memo, useState } from "react";
import { Bookmark, Calendar, Check, Copy, Download, Globe, ImageIcon, Loader2, MessageCircle, MessageSquare, PenLine, SunMoon, UserMinus, UserPlus, Users, Volume2, VolumeX, type LucideIcon } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { compose } from "@/components/shell/compose-store";
import { toast } from "@/components/ui/toast";
import { formatRelative } from "@/lib/format";
import { useTheme } from "@/features/auth/theme";
import { errMessage } from "@/features/extras/shared/api";
import Link from "next/link";
import { AliText } from "./AliText";
import { runAction, type Action, type Message } from "./api";

const ICON: Record<Action["kind"], LucideIcon> = {
  post: PenLine, follow: UserPlus, unfollow: UserMinus, message: MessageCircle, join: Users, leave: Users, save_article: Bookmark, save_post: Bookmark, rsvp: Calendar, mute_word: VolumeX, theme: SunMoon,
};
const small = "flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold text-ab-muted hover:bg-ab-text/[0.06] hover:text-ab-text disabled:opacity-50";
const chip = "inline-flex max-w-full items-center gap-1.5 rounded-full border border-ab-line px-3 py-1 text-[13px] text-ab-text2 transition-colors hover:border-ab-accent";

/** What Ali prepared. Nothing happens in the account until this is pressed. */
function ActionCard({ a }: { a: Action }) {
  const router = useRouter();
  const [, setTheme] = useTheme();
  const [state, setState] = useState<"idle" | "busy" | string>("idle");
  const done = state !== "idle" && state !== "busy";
  const I = ICON[a.kind];
  const press = async () => {
    setState("busy");
    try {
      const r = await runAction(a, setTheme);
      setState(r.done ?? "idle");
      if (a.kind === "save_article") toast("Article saved", "Ask Ali for your saved articles any time.");
      if (r.go) router.push(r.go);
    } catch (e) { setState("idle"); toast.error("That didn't work", errMessage(e)); }
  };
  return (
    <div className="rounded-2xl border border-ab-line bg-ab-surf p-3">
      {a.kind === "post" ? (
        <>
          <p className="text-[12px] font-bold uppercase tracking-wide text-ab-muted">Draft post</p>
          <p dir="auto" className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-[22px] text-ab-text">{a.text}</p>
          {a.image ? <img src={a.image} alt="" className="mt-2 max-h-40 rounded-xl" /> : null}
        </>
      ) : null}
      <button type="button" disabled={state === "busy" || done} onClick={press} className={`flex min-h-10 w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-[15px] font-bold transition-colors ${a.kind === "post" ? "mt-3" : ""} ${done ? "border border-ab-line2 text-ab-text" : "bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-60"}`}>
        {state === "busy" ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : done ? <Check className="h-4 w-4" strokeWidth={2.5} /> : <I className="h-4 w-4 shrink-0" strokeWidth={2.25} />}
        <span dir="auto" className="min-w-0 truncate">{done ? state : a.label}</span>
      </button>
    </div>
  );
}

function Picture({ url, alt }: { url: string; alt: string }) {
  const save = async () => {
    try {
      const blob = await (await fetch(url)).blob(), href = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = href; a.download = "ali.jpg"; a.click(); setTimeout(() => URL.revokeObjectURL(href), 5000);
    } catch { window.open(url, "_blank", "noopener"); }
  };
  return (
    <figure>
      <img src={url} alt={alt || "Picture made by Ali"} className="max-h-[520px] w-auto max-w-full rounded-2xl border border-ab-line" />
      <figcaption className="mt-1.5 flex flex-wrap items-center gap-1">
        <button type="button" onClick={() => compose.open({ media: [url] })} className={small}><PenLine className="h-3.5 w-3.5" />Post it</button>
        <button type="button" onClick={save} className={small}><Download className="h-3.5 w-3.5" />Download</button>
        <span className="px-1 text-[12px] text-ab-muted">Made with AI</span>
      </figcaption>
    </figure>
  );
}

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

export const AliMessage = memo(function AliMessage({ m, speaking, onSpeak }: { m: Message; speaking: boolean; onSpeak: (m: Message) => void }) {
  const x = m.extras ?? {};
  if (m.role === "user") return (
    <li className="flex flex-col items-end gap-1.5">
      {m.photo ? <img src={m.photo} alt="The photo you sent" className="max-h-56 max-w-[70%] rounded-2xl border border-ab-line" /> : x.photo ? <span className={chip}><ImageIcon className="h-3.5 w-3.5" />Photo (not kept)</span> : null}
      {x.post ? <Link href={`/post/${x.post}`} className={chip}><MessageSquare className="h-3.5 w-3.5" />About a post</Link> : null}
      <p dir="auto" className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-ab-accent px-4 py-2.5 text-[15px] leading-[21px] text-ab-onaccent">{m.content}</p>
    </li>
  );
  const plain = m.content.replace(/[ \t]*\[\[c\d+\]\]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return (
    <li className="flex gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center"><AliGlyph size={30} still /></span>
      <div className="min-w-0 flex-1">
        <p className="mb-0.5 flex items-center gap-1.5 text-[13px] font-bold text-ab-text">Ali<span className="rounded border border-ab-line2 px-1 text-[10px] font-bold uppercase tracking-wide text-ab-muted">AI</span><span className="font-normal text-ab-muted">{formatRelative(m.created_at)}</span></p>
        <div className="space-y-3">
          {plain !== "✦" ? <AliText text={m.content} cards={x.cards} /> : null}
          {(x.images ?? []).map((i) => <Picture key={i.url} {...i} />)}
          {(x.actions ?? []).map((a) => <ActionCard key={a.id} a={a} />)}
          {x.sources?.length ? (
            <div className="flex flex-wrap gap-1.5" aria-label="Sources">
              {x.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer nofollow" title={s.title} className={chip}><Globe className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{host(s.url)}</span></a>)}
            </div>
          ) : null}
        </div>
        {plain !== "✦" ? (
          <div className="-ml-2.5 mt-1 flex gap-1">
            <button type="button" onClick={() => { void navigator.clipboard.writeText(plain); toast("Copied"); }} className={small}><Copy className="h-3.5 w-3.5" />Copy</button>
            <button type="button" onClick={() => onSpeak(m)} aria-pressed={speaking} className={small}>{speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}{speaking ? "Stop" : "Listen"}</button>
            {!x.actions?.some((a) => a.kind === "post") ? <button type="button" onClick={() => compose.open({ text: plain.slice(0, 2000) })} className={small}><PenLine className="h-3.5 w-3.5" />Post it</button> : null}
          </div>
        ) : null}
      </div>
    </li>
  );
});
