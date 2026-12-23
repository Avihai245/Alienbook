"use client";
// Cosmic Notes: context the community adds to a transmission. A note is shown to everyone once beings from at
// least two different lineages rated it helpful (rules in get_cosmic_notes); signed-in beings can rate notes that
// still need ratings and add their own.
import { useEffect, useState } from "react";
import { BookOpenCheck, ExternalLink, ScrollText, Sparkles, ThumbsDown, ThumbsUp } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { supabase } from "@/lib/supabase/client";
import { toAppError, type AppError } from "@/lib/errors";
import { toast } from "@/components/ui/toast";

type Note = { id: string; kind: "context" | "lore" | "evidence"; body: string; source_url: string | null; helpful: number; not_helpful: number; shown: boolean; mine: boolean; my_rating: boolean | null };
const KIND = { context: { label: "Context", icon: Sparkles }, lore: { label: "Lore", icon: ScrollText }, evidence: { label: "Evidence", icon: BookOpenCheck } } as const;

async function rpc<T>(fn: string, args: Record<string, unknown>) { const { data, error } = await supabase().rpc(fn, args); if (error) throw toAppError(error); return data as T; }

export function CosmicNotes({ postId, authorId }: { postId: string; authorId?: string | null }) {
  const { user } = useAuth();
  const [notes, setNotes] = useState<Note[]>([]);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Note["kind"]>("context");
  const [body, setBody] = useState("");
  const [src, setSrc] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { rpc<Note[]>("get_cosmic_notes", { _transmission: postId }).then(setNotes).catch(() => setNotes([])); }, [postId, user?.id]);
  const shown = notes.filter((n) => n.shown);
  const pending = notes.filter((n) => !n.shown);
  const canAdd = !!user && user.id !== authorId && !notes.some((n) => n.mine);

  const rate = async (n: Note, v: boolean) => {
    try { const next = await rpc<Note>("rate_cosmic_note", { _note: n.id, _helpful: n.my_rating === v ? null : v }); setNotes((x) => x.map((y) => (y.id === n.id ? next : y))); }
    catch (e) { toast.error("Couldn't rate", (e as AppError).message); }
  };
  const add = async () => {
    if (body.trim().length < 10) return toast.error("Add a little more context", "At least 10 characters.");
    if (src && !/^https:\/\//.test(src)) return toast.error("Sources must start with https://");
    setBusy(true);
    try { const n = await rpc<Note>("add_cosmic_note", { _transmission: postId, _kind: kind, _body: body.trim(), _source_url: src || null }); setNotes((x) => [...x, n]); setOpen(false); setBody(""); setSrc(""); toast("Note added — it appears for everyone once beings of different lineages find it helpful"); }
    catch (e) { toast.error("Couldn't add note", (e as AppError).message); } finally { setBusy(false); }
  };

  if (!shown.length && !pending.length && !canAdd) return null;
  return (
    <section aria-label="Cosmic Notes" className="space-y-3 border-b border-ab-line px-4 py-4">
      {shown.map((n) => { const K = KIND[n.kind]; return (
        <div key={n.id} className="rounded-2xl border border-ab-accent/40 bg-ab-accent/[0.06] p-4">
          <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.14em] text-ab-ink"><K.icon className="h-4 w-4" />Cosmic Note · {K.label}</p>
          <p dir="auto" className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-6 text-ab-text">{n.body}</p>
          {n.source_url ? <a href={n.source_url} target="_blank" rel="noopener noreferrer nofollow ugc" className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-ab-ink hover:underline"><ExternalLink className="h-3.5 w-3.5" />Source</a> : null}
          <p className="mt-2 text-[12px] text-ab-muted">Beings from different lineages found this helpful.</p>
        </div>
      ); })}
      {user && pending.length ? (
        <details className="rounded-2xl border border-ab-line p-3">
          <summary className="cursor-pointer text-[14px] font-bold text-ab-text">{pending.length} note{pending.length > 1 ? "s" : ""} need{pending.length > 1 ? "" : "s"} ratings</summary>
          <div className="mt-3 space-y-3">{pending.map((n) => (
            <div key={n.id} className="rounded-xl bg-ab-surf p-3">
              <p className="text-[12px] font-bold uppercase tracking-wide text-ab-muted">{KIND[n.kind].label}{n.mine ? " · your note" : ""}</p>
              <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-5 text-ab-text">{n.body}</p>
              {n.source_url ? <a href={n.source_url} target="_blank" rel="noopener noreferrer nofollow ugc" className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-ab-ink"><ExternalLink className="h-3 w-3" />Source</a> : null}
              {!n.mine ? (
                <div className="mt-2 flex gap-2">
                  <button onClick={() => rate(n, true)} aria-pressed={n.my_rating === true} className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold ${n.my_rating === true ? "bg-ab-accent text-ab-onaccent" : "border border-ab-line2 text-ab-text"}`}><ThumbsUp className="h-3.5 w-3.5" />Helpful</button>
                  <button onClick={() => rate(n, false)} aria-pressed={n.my_rating === false} className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold ${n.my_rating === false ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-text"}`}><ThumbsDown className="h-3.5 w-3.5" />Not helpful</button>
                </div>
              ) : null}
            </div>
          ))}</div>
        </details>
      ) : null}
      {canAdd ? (open ? (
        <div className="rounded-2xl border border-ab-line p-3">
          <div role="radiogroup" aria-label="Type of note" className="flex gap-1.5">{(Object.keys(KIND) as Note["kind"][]).map((k) => <button key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={`h-8 rounded-full px-3 text-[13px] font-bold ${kind === k ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-muted"}`}>{KIND[k].label}</button>)}</div>
          <textarea dir="auto" value={body} onChange={(e) => setBody(e.target.value.slice(0, 500))} rows={3} placeholder={kind === "lore" ? "Which tradition is this from, and how is it usually told?" : kind === "evidence" ? "What does the evidence say? Link a source." : "What context would help readers?"} className="mt-2 w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text focus:border-ab-accent focus:outline-none" />
          <input value={src} onChange={(e) => setSrc(e.target.value.trim())} placeholder="Source link (https://…, optional)" inputMode="url" className="mt-2 h-10 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[14px] text-ab-text focus:border-ab-accent focus:outline-none" />
          <div className="mt-2 flex justify-end gap-2"><button onClick={() => setOpen(false)} className="h-9 rounded-full px-4 text-[14px] font-bold text-ab-muted">Cancel</button><button disabled={busy} onClick={add} className="h-9 rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent disabled:opacity-60">{busy ? "Adding…" : "Add note"}</button></div>
        </div>
      ) : <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-[14px] font-bold text-ab-ink hover:underline"><Sparkles className="h-4 w-4" />Add a Cosmic Note</button>) : null}
    </section>
  );
}
