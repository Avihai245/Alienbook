"use client";
// Ali — Alienbook's assistant. Messages go to the `ali` Edge Function (AI key held server-side, daily cap per being);
// the conversation is saved to the being's own history (oracle_messages, owner-only). While features.ali is off,
// the screen says so honestly and nothing is sent.
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, BookOpen, Copy, PenLine, Sparkles, SquarePen, Wand2 } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import { toAppError } from "@/lib/errors";
import { formatRelative } from "@/lib/format";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { errMessage, useAsync, useFeatureFlag } from "@/features/extras/shared/api";
import { Skeleton } from "@/features/extras/shared/ui";

type OracleMessage = { id: string; role: "user" | "oracle"; content: string; created_at: string; pending?: boolean };

async function myHistory(): Promise<OracleMessage[]> {
  const { data, error } = await supabase().from("oracle_messages").select("id,role,content,created_at").order("created_at", { ascending: true }).limit(200);
  if (error) throw toAppError(error);
  return (data ?? []) as OracleMessage[];
}
async function clearHistory(userId: string) {
  const { error } = await supabase().from("oracle_messages").delete().eq("user_id", userId);
  if (error) throw toAppError(error);
}
async function askAli(message: string): Promise<string> {
  const token = (await supabase().auth.getSession()).data.session?.access_token;
  const res = await fetch(`${env.supabaseUrl}/functions/v1/ali`, { method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify({ message }) });
  const out = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
  if (!res.ok || !out.reply) throw new Error(out.error === "daily_limit" ? "You've reached today's limit with Ali. Come back tomorrow ✦" : out.error === "unavailable" ? "Ali is resting right now. Try again soon." : "Ali couldn't answer just now. Try again.");
  return out.reply;
}

const STARTERS: { icon: typeof Sparkles; label: string; prompt: string }[] = [
  { icon: PenLine, label: "Draft a transmission", prompt: "Help me write an uplifting transmission about what I learned today:" },
  { icon: BookOpen, label: "Explain a lesson", prompt: "Explain the precession of the equinoxes simply, and what the ancients may have known about it." },
  { icon: Wand2, label: "A 3-minute practice", prompt: "Give me a 3-minute grounding practice I can do right now." },
  { icon: Sparkles, label: "Which lineage am I?", prompt: "Ask me a few playful questions to help me find which Alienbook lineage fits me best." },
];

export function AliScreen() {
  const { user } = useAuth();
  const flag = useFeatureFlag("features.ali", false);
  const hist = useAsync(() => (user ? myHistory() : Promise.resolve([])), [user?.id]);
  const [msgs, setMsgs] = useState<OracleMessage[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const live = flag === true && !!user;

  useEffect(() => { if (hist.data) setMsgs(hist.data); }, [hist.data]);
  // "Ask Ali about this" from a brief or lesson arrives as ?ask=…; it is placed in the box, never sent unasked.
  useEffect(() => {
    const ask = new URLSearchParams(window.location.search).get("ask");
    if (ask) setText(ask.slice(0, 600));
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs.length, busy]);

  const send = async (e?: FormEvent, preset?: string) => {
    e?.preventDefault();
    const m = (preset ?? text).trim();
    if (!m || busy || !live) return;
    setText(""); setBusy(true);
    const now = new Date().toISOString();
    setMsgs((x) => [...x, { id: `u-${now}`, role: "user", content: m, created_at: now }]);
    try {
      const reply = await askAli(m);
      setMsgs((x) => [...x, { id: `a-${Date.now()}`, role: "oracle", content: reply, created_at: new Date().toISOString() }]);
    } catch (err) {
      toast.error("Ali", (err as Error).message);
      setMsgs((x) => x.filter((y) => y.id !== `u-${now}`)); setText(m);
    } finally { setBusy(false); }
  };

  return (
    <main className="flex min-h-screen flex-col border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 flex min-h-[53px] items-center justify-between border-b border-ab-line bg-ab-bg/80 px-4 py-2 backdrop-blur-xl md:top-0">
        <div className="flex items-center gap-2.5"><AliGlyph size={38} /><div><h1 className="text-[18px] font-bold leading-5 text-ab-text">Ali</h1><p className="text-[12px] text-ab-muted">{live ? "AI assistant · can be wrong" : "AI assistant"}</p></div></div>
        {msgs.length ? <button onClick={() => setConfirm(true)} className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><SquarePen className="h-4 w-4" strokeWidth={2} /><span className="hidden sm:inline">New chat</span></button> : null}
      </div>

      <div className="mx-auto w-full max-w-[720px] flex-1 px-4 py-5">
        {!msgs.length ? (
          <div className="flex flex-col items-center pt-8 text-center">
            <div className="relative flex h-24 w-24 items-center justify-center">
              <span aria-hidden className="absolute inset-0 rounded-full bg-ab-accent/20 motion-safe:animate-ping" />
              <span className="relative flex h-28 w-28 items-center justify-center"><AliGlyph size={104} /></span>
            </div>
            <h2 className="mt-5 text-[30px] font-extrabold tracking-[-0.02em] text-ab-text">What&apos;s on your frequency?</h2>
            <p className="mt-1.5 max-w-[460px] text-[15px] leading-6 text-ab-text2">Ask Ali to draft a post, explain a lesson or guide a practice. Ali is an AI: it tries to separate tradition from evidence, but it can be wrong, so check the sources.</p>
            {flag === false ? <p role="status" className="mt-5 rounded-2xl border border-ab-line bg-ab-surf px-4 py-3 text-[14px] text-ab-muted">Ali is switched off right now. Nothing you type is sent.</p> : null}
            {!user ? <Link href="/auth?next=/ali" className="mt-5 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent">Sign in to talk with Ali</Link> : null}
            <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
              {STARTERS.map((s) => (
                <button key={s.label} type="button" disabled={!live || busy} onClick={() => void send(undefined, s.prompt)} className="flex items-center gap-3 rounded-2xl border border-ab-line bg-ab-surf p-3.5 text-left transition-colors hover:border-ab-accent disabled:opacity-50">
                  <s.icon className="h-5 w-5 shrink-0 text-ab-ink" /><span className="text-[14px] font-semibold text-ab-text">{s.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : hist.error ? <EmptyState tone="error" title="History didn't load" body={hist.error} action="Try again" onAction={hist.reload} /> : (
          <ol className="space-y-5">
            {msgs.map((m) => m.role === "user" ? (
              <li key={m.id} className="flex justify-end"><p dir="auto" className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-ab-accent px-4 py-2.5 text-[15px] leading-[21px] text-ab-onaccent">{m.content}</p></li>
            ) : (
              <li key={m.id} className="flex gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center"><AliGlyph size={30} still /></span>
                <div className="min-w-0 max-w-[85%]">
                  <p className="flex items-center gap-1.5 text-[13px] font-bold text-ab-text">Ali<span className="rounded border border-ab-line2 px-1 text-[10px] font-bold uppercase tracking-wide text-ab-muted">AI</span><span className="font-normal text-ab-muted">{formatRelative(m.created_at)}</span></p>
                  <p dir="auto" className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-[23px] text-ab-text">{m.content}</p>
                  <div className="mt-1.5 flex gap-1">
                    <button type="button" onClick={() => { void navigator.clipboard.writeText(m.content); toast("Copied"); }} className="flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold text-ab-muted hover:bg-ab-text/[0.06] hover:text-ab-text"><Copy className="h-3.5 w-3.5" />Copy</button>
                    <button type="button" onClick={() => compose.open({ text: m.content.slice(0, 2000) })} className="flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold text-ab-muted hover:bg-ab-text/[0.06] hover:text-ab-text"><PenLine className="h-3.5 w-3.5" />Post it</button>
                  </div>
                </div>
              </li>
            ))}
            {busy ? (
              <li className="flex items-center gap-2.5" role="status" aria-label="Ali is thinking">
                <span className="flex h-8 w-8 items-center justify-center"><AliGlyph size={30} /></span>
                <span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 rounded-full bg-ab-ink motion-safe:animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />)}</span>
              </li>
            ) : null}
          </ol>
        )}
        {hist.loading && !hist.data && user ? <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-16" /></div> : null}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="sticky bottom-[calc(58px+env(safe-area-inset-bottom))] z-10 border-t border-ab-line bg-ab-bg/90 px-4 py-3 backdrop-blur-xl md:bottom-0">
        <div className="mx-auto flex max-w-[720px] items-end gap-2 rounded-[26px] border border-ab-line2 bg-ab-surf2 p-1.5 focus-within:border-ab-accent">
          <label htmlFor="ali-input" className="sr-only">Message Ali</label>
          <textarea id="ali-input" dir="auto" rows={1} value={text} disabled={!live} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
            placeholder={live ? "Message Ali…" : flag === false ? "Ali is switched off" : "Sign in to talk with Ali"}
            className="max-h-40 min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-[16px] text-ab-text placeholder:text-ab-muted focus:outline-none disabled:cursor-not-allowed" />
          <button type="submit" disabled={!live || busy || !text.trim()} aria-label="Send" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent disabled:opacity-40"><ArrowUp className="h-5 w-5" strokeWidth={2.25} /></button>
        </div>
      </form>

      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Start a new chat?" body="Your saved conversation with Ali is deleted for good." confirmLabel="Clear and start over" danger
        onConfirm={async () => { if (!user) return; try { await clearHistory(user.id); setMsgs([]); toast("New chat started"); } catch (e) { toast.error("Couldn't clear history", errMessage(e)); } }} />
    </main>
  );
}
