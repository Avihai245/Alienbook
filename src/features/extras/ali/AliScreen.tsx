"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUp, AudioLines, ImageIcon, PenLine, Search, SquarePen, Sparkles } from "lucide-react";
import { AliMark } from "@/components/brand/AliMark";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import { formatRelative } from "@/lib/format";
import { useAuth } from "@/features/auth/AuthProvider";
import { errMessage, useAsync, useFeatureFlag } from "@/features/extras/shared/api";
import { Skeleton } from "@/features/extras/shared/ui";

type OracleMessage = { id: string; role: "user" | "oracle"; content: string; created_at: string };

/** Own history only (RLS: oracle_messages owner read). Nothing is sent to any AI from the browser. */
async function myHistory(): Promise<OracleMessage[]> {
  const { data, error } = await supabase().from("oracle_messages").select("id,role,content,created_at").order("created_at", { ascending: true }).limit(200);
  if (error) throw toAppError(error);
  return (data ?? []) as OracleMessage[];
}
async function clearHistory(userId: string) {
  const { error } = await supabase().from("oracle_messages").delete().eq("user_id", userId);
  if (error) throw toAppError(error);
}

export function AliScreen() {
  const { user } = useAuth();
  const flag = useFeatureFlag("features.ali", false);
  const hist = useAsync(() => (user ? myHistory() : Promise.resolve([])), [user?.id]);
  const [confirm, setConfirm] = useState(false);
  const msgs = hist.data ?? [];
  const chips: [typeof Sparkles, string][] = [[PenLine, "Draft a post"], [Search, "Search my posts"], [ImageIcon, "Create an image"], [Sparkles, "Summarize a thread"]];
  return (
    <main className="flex min-h-screen flex-col border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 flex min-h-[53px] items-center justify-between border-b border-ab-line bg-ab-bg/80 px-4 py-2 backdrop-blur-xl md:top-0">
        <div><h1 className="text-[20px] font-bold leading-6 text-ab-text">Ali</h1><p className="text-[13px] text-ab-muted">Your Alienbook assistant</p></div>
        {msgs.length ? <button onClick={() => setConfirm(true)} className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><SquarePen className="h-4 w-4" strokeWidth={2} /><span className="hidden sm:inline">Clear history</span></button> : null}
      </div>
      <div className="flex-1 space-y-4 px-4 py-5">
        <div className="mx-auto flex w-full max-w-[720px] flex-col justify-center pb-6">
          <div className="flex items-center justify-center gap-3 pt-6"><AliMark size={52} className="text-ab-text" /><span className="text-[44px] font-extrabold tracking-[-0.04em] text-ab-text">Ali</span></div>
          <div role="status" className="mx-auto mt-5 max-w-[520px] rounded-2xl border border-ab-line bg-ab-surf p-4 text-center">
            <p className="text-[16px] font-bold text-ab-text">Ali is not connected yet</p>
            <p className="mt-1 text-[14px] leading-5 text-ab-muted">Ali needs a secure AI service on our servers, and it isn&apos;t switched on{flag === true ? " for this build" : ""}. Nothing you type here is sent anywhere, and you&apos;ll never be asked for your own API key.</p>
          </div>
          <div className="mt-6 flex items-center gap-1 rounded-[28px] border border-ab-line bg-ab-surf2 p-2 opacity-70" aria-disabled>
            <label htmlFor="ali-input" className="sr-only">Ask Ali anything (not available yet)</label>
            <textarea id="ali-input" rows={1} disabled placeholder="Ali is not connected yet" className="max-h-40 min-h-[26px] min-w-0 flex-1 resize-none bg-transparent px-3 py-1.5 text-[17px] text-ab-text placeholder:text-ab-muted focus:outline-none disabled:cursor-not-allowed" />
            <button disabled aria-label="Talk to Ali (not available)" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ab-text text-ab-bg disabled:cursor-not-allowed"><AudioLines className="h-5 w-5" strokeWidth={2} /></button>
            <button disabled aria-label="Send (not available)" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent disabled:cursor-not-allowed disabled:opacity-50"><ArrowUp className="h-5 w-5" strokeWidth={2.25} /></button>
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {chips.map(([I, l]) => <span key={l} className="flex h-10 items-center gap-2 rounded-full border border-ab-line2 px-4 text-[14px] font-semibold text-ab-muted"><I className="h-4 w-4 text-ab-ink" strokeWidth={2} />{l}</span>)}
          </div>
          <div className="mt-4 flex items-center gap-4 rounded-2xl border border-ab-line p-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ab-text text-ab-bg"><AliMark size={26} /></span>
            <div className="min-w-0 flex-1"><p className="text-[15px] font-bold text-ab-text">Meet Ali</p><p className="text-[13px] leading-[18px] text-ab-text2">When Ali launches: chat, draft posts, summarize threads and search your own content, all in one place.</p></div>
            <Link href="/membership" className="flex h-10 shrink-0 items-center rounded-full bg-ab-text px-4 text-[14px] font-bold text-ab-bg hover:opacity-90">Plans</Link>
          </div>
        </div>

        {user ? (
          <section aria-labelledby="ali-hist" className="mx-auto w-full max-w-[720px]">
            <h2 id="ali-hist" className="mb-3 text-[13px] font-bold uppercase tracking-[0.14em] text-ab-ink">Your conversation history</h2>
            {hist.loading && !hist.data ? <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-16" /></div>
              : hist.error ? <EmptyState tone="error" title="History didn't load" body={hist.error} action="Try again" onAction={hist.reload} />
              : !msgs.length ? <p className="text-[14px] text-ab-muted">No saved conversations. Past chats with Ali will appear here.</p>
              : (
                <ol className="space-y-4">
                  {msgs.map((m) => m.role === "user" ? (
                    <li key={m.id} className="flex justify-end"><p className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-ab-accent px-4 py-2.5 text-[15px] leading-[21px] text-ab-onaccent">{m.content}</p></li>
                  ) : (
                    <li key={m.id} className="flex gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ab-surf2"><AliMark size={20} className="text-ab-ink" /></span>
                      <div className="min-w-0 max-w-[85%]"><p className="flex items-center gap-1.5 text-[13px] font-bold text-ab-text">Ali<span className="rounded border border-ab-line2 px-1 text-[10px] font-bold uppercase tracking-wide text-ab-muted">AI</span><span className="font-normal text-ab-muted">{formatRelative(m.created_at)}</span></p><p className="whitespace-pre-wrap break-words text-[15px] leading-[22px] text-ab-text">{m.content}</p></div>
                    </li>
                  ))}
                </ol>
              )}
          </section>
        ) : <p className="text-center text-[14px] text-ab-muted"><Link href="/auth?next=/ali" className="font-semibold text-ab-text hover:underline">Sign in</Link> to see any saved conversations.</p>}
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Clear your Ali history?" body="Every saved message with Ali is deleted for good." confirmLabel="Clear history" danger
        onConfirm={async () => { if (!user) return; try { await clearHistory(user.id); toast("History cleared"); hist.reload(); } catch (e) { toast.error("Couldn't clear history", errMessage(e)); } }} />
    </main>
  );
}
