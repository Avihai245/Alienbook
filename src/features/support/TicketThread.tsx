"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Headset, Star } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ScreenHeader } from "@/features/discovery/ui";
import { SignInPrompt } from "@/features/extras/shared/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner, Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { toAppError, type AppError } from "@/lib/errors";
import { closeTicket, getTicket, rateTicket, reopenTicket, replyTicket } from "./api";
import { STATUS_TEXT, StatusChip, categoryLabel, fieldCls, fullDateTime, ghostBtn, primaryBtn } from "./shared";
import type { MyMessage, MyTicketDetail } from "./types";

function eventText(m: MyMessage): string {
  const by = m.meta.by === "requester" ? "You" : "Support";
  if (m.meta.event === "status") {
    if (m.meta.to === "closed") return `${by} closed this request`;
    if (m.meta.to === "resolved") return "Support marked this request as resolved";
    if (m.meta.from === "resolved" || m.meta.from === "closed") return `${by} reopened this request`;
  }
  return "This request was updated";
}

export function TicketThread({ id }: { id: string }) {
  const { user, loading } = useAuth();
  const [data, setData] = useState<MyTicketDetail | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const ids = useId();

  const load = useCallback(async () => {
    try { setData(await getTicket(id)); setError(null); } catch (e) { setError(toAppError(e)); }
  }, [id]);
  useEffect(() => { if (user) void load(); }, [user, load]);
  // New staff replies show up when the being comes back to the tab.
  useEffect(() => {
    if (!user) return;
    const onVis = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [user, load]);

  const act = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try { await fn(); if (done) toast(done); await load(); return true; }
    catch (e) { toast.error(toAppError(e).message); return false; }
    finally { setBusy(false); }
  };
  const send = async () => {
    const b = text.trim(); if (!b || busy || !data) return;
    const reopen = !data.can.reply && data.can.reopen;
    if (await act(() => (reopen ? reopenTicket(id, b) : replyTicket(id, b)), reopen ? "Request reopened" : undefined)) {
      setText(""); requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "end" }));
    }
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send(); } };

  if (loading) return <main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>;
  if (!user) return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Support request" back />
      <SignInPrompt title="Sign in to see this request" body="Support conversations are only visible to the being who opened them." next={`/support/tickets/${id}`} />
    </main>
  );
  const t = data?.ticket;
  const done = t && (t.status === "resolved" || t.status === "closed");

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title={t ? `Request #${t.number}` : "Support request"} sub={t ? categoryLabel(t.category) : undefined} back />
      {error && !data ? (
        error.code === "P0002"
          ? <EmptyState title="Request not found" body="This support request doesn't exist, or it belongs to a different account." action="Your requests" href="/support/tickets" />
          : <EmptyState tone="error" title="Couldn't load this request" body={error.message} action="Retry" onAction={() => void load()} />
      ) : !data || !t ? <CenterSpinner /> : (
        <div className="max-w-[760px] pb-24">
          <header className="border-b border-ab-line px-4 py-4">
            <h2 className="break-words text-[22px] font-extrabold leading-7 text-ab-text">{t.subject}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
              <StatusChip status={t.status} />
              <span className="text-[13px] text-ab-muted">Opened {fullDateTime(t.created_at)}</span>
            </div>
            <p className="mt-2 text-[14px] leading-5 text-ab-muted">
              {t.status === "open" && !t.answered ? "We have your request. A member of the support team will answer here — you'll get a notification in Alienbook (email updates are not available yet)." : STATUS_TEXT[t.status].help}
            </p>
            {Object.keys(t.context).length ? (
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
                {t.context.transmission_id ? <Link href={`/post/${t.context.transmission_id}`} className="font-bold text-ab-ink hover:underline">Related transmission</Link> : null}
                {t.context.report_id ? <Link href="/safety" className="font-bold text-ab-ink hover:underline">Related report</Link> : null}
                {t.context.business_id ? <span className="text-ab-muted">About your business{t.context.campaign_id ? " campaign" : ""}</span> : t.context.campaign_id ? <span className="text-ab-muted">About an ad campaign</span> : null}
              </p>
            ) : null}
          </header>

          <ol aria-label="Conversation" className="space-y-3 px-4 py-4">
            {data.messages.map((m) => m.kind === "event" ? (
              <li key={m.id} className="text-center text-[13px] leading-5 text-ab-muted">{eventText(m)} · <time dateTime={m.created_at}>{fullDateTime(m.created_at)}</time></li>
            ) : (
              <li key={m.id} className={`flex ${m.from === "you" ? "justify-end" : "justify-start"}`}>
                <article className={`max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[75%] ${m.from === "you" ? "bg-ab-surf2" : "border border-ab-accent/40 bg-ab-accent/10"}`}>
                  <p className="flex items-center gap-1.5 text-[13px] font-bold text-ab-text">
                    {m.from === "you" ? "You" : <><Headset className="h-4 w-4 text-ab-ink" aria-hidden />Alienbook Support</>}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-[22px] text-ab-text">{m.body}</p>
                  <time dateTime={m.created_at} className="mt-1 block text-[12px] text-ab-muted">{fullDateTime(m.created_at)}</time>
                </article>
              </li>
            ))}
          </ol>
          <div ref={endRef} />

          {data.can.rate ? <Rating key={t.rated_at ?? "new"} current={t.satisfaction} comment={t.satisfaction_comment} busy={busy} onRate={(r, c) => act(() => rateTicket(id, r, c), "Thanks for the feedback")} /> : null}

          <section aria-label={data.can.reply ? "Reply" : "Reopen"} className="border-t border-ab-line px-4 py-4">
            {data.can.reply || data.can.reopen ? (
              <>
                <label htmlFor={`${ids}-reply`} className="mb-1 block text-[14px] font-bold text-ab-text">
                  {data.can.reply ? "Your reply" : "Still need help? Tell us what's left and we'll reopen this request"}
                </label>
                <textarea dir="auto" id={`${ids}-reply`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} rows={3} maxLength={5000} aria-describedby={`${ids}-reply-h`}
                  placeholder={data.can.reply ? "Write a message to support" : "What still needs attention?"} className={`${fieldCls} min-h-[96px] resize-y`} />
                <p id={`${ids}-reply-h`} className="mt-1 text-[13px] leading-[18px] text-ab-muted">
                  Plain text. Ctrl/⌘ + Enter sends.{!data.can.reply && t.reopen_until ? ` You can reopen this request until ${fullDateTime(t.reopen_until)}.` : ""}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button onClick={() => void send()} disabled={busy || text.trim().length < (data.can.reply ? 1 : 3)} className={data.can.reply ? primaryBtn : ghostBtn}>
                    {busy ? <Spinner size={5} /> : null}{data.can.reply ? "Send reply" : "Reopen request"}
                  </button>
                  {data.can.close ? <button onClick={() => setConfirmClose(true)} disabled={busy} className={ghostBtn}>{t.status === "resolved" ? "Close request" : "I no longer need help"}</button> : null}
                </div>
              </>
            ) : (
              <p className="text-[14px] leading-5 text-ab-muted">
                {done ? "This request can no longer be reopened. " : ""}<Link href="/support#contact" className="font-bold text-ab-ink hover:underline">Open a new request</Link> if you need more help.
              </p>
            )}
          </section>
        </div>
      )}
      <ConfirmDialog open={confirmClose} onClose={() => setConfirmClose(false)} title="Close this request?" confirmLabel="Close request"
        body="Support will stop working on it. You can reopen it for a while if the problem comes back."
        onConfirm={async () => { setConfirmClose(false); await act(() => closeTicket(id), "Request closed"); }} />
    </main>
  );
}

function Rating({ current, comment, busy, onRate }: { current: number | null; comment: string | null; busy: boolean; onRate: (rating: number, comment: string | null) => Promise<boolean> }) {
  const [value, setValue] = useState<number>(current ?? 0);
  const [note, setNote] = useState(comment ?? "");
  const ids = useId();
  const labels = ["Very unhappy", "Unhappy", "It was okay", "Happy", "Very happy"];
  const dirty = value !== (current ?? 0) || note.trim() !== (comment ?? "");
  return (
    <section aria-labelledby={`${ids}-h`} className="border-t border-ab-line px-4 py-4">
      <h3 id={`${ids}-h`} className="text-[15px] font-bold text-ab-text">{current ? "Your rating" : "How did we do?"}</h3>
      <p className="text-[13px] leading-[18px] text-ab-muted">Your rating is shared with the support team and helps us improve.</p>
      <div role="radiogroup" aria-labelledby={`${ids}-h`} className="mt-2 flex gap-1">
        {labels.map((l, i) => {
          const n = i + 1; const on = n <= value;
          return (
            <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} of 5 — ${l}`} title={l} onClick={() => setValue(n)}
              className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-ab-text/[0.08]">
              <Star className={`h-6 w-6 ${on ? "fill-ab-accent text-ab-accent" : "text-ab-muted"}`} strokeWidth={2} aria-hidden />
            </button>
          );
        })}
      </div>
      {value ? (
        <>
          <p className="mt-1 text-[13px] text-ab-muted" aria-live="polite">{labels[value - 1]}</p>
          <label htmlFor={`${ids}-c`} className="mb-1 mt-3 block text-[14px] font-bold text-ab-text">Anything to add? <span className="font-normal text-ab-muted">(optional)</span></label>
          <textarea dir="auto" id={`${ids}-c`} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className={`${fieldCls} resize-y`} />
          <button onClick={() => void onRate(value, note.trim() || null)} disabled={busy || !dirty} className={`${ghostBtn} mt-3`}>{current ? "Update rating" : "Send rating"}</button>
        </>
      ) : null}
    </section>
  );
}
