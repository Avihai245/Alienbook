"use client";
// The being's scheduled transmissions (own rows only, RLS) with cancel. Published ones link to the post.
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarClock, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BackHeader } from "@/features/thread/PostDetail";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";

type Row = { id: string; content: string; media_urls: string[]; publish_at: string; status: "pending" | "published" | "failed" | "cancelled"; transmission_id: string | null; error: string | null };

export function ScheduledView() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = () => supabase().from("scheduled_transmissions").select("id,content,media_urls,publish_at,status,transmission_id,error").order("publish_at", { ascending: true }).limit(200)
    .then(({ data, error }) => { if (error) throw toAppError(error); setRows((data ?? []) as Row[]); }).catch(() => setRows([]));
  useEffect(() => { if (user) void load(); }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const cancel = async (id: string) => {
    const { error } = await supabase().rpc("cancel_scheduled_transmission", { _id: id });
    if (error) toast.error("Couldn't cancel", toAppError(error).message); else { toast("Cancelled"); void load(); }
  };
  if (!user) return <main className="min-h-screen border-ab-line md:border-x"><BackHeader title="Scheduled" /><EmptyState title="Sign in to see your scheduled transmissions" action="Sign in" href="/auth?next=/scheduled" /></main>;
  const pending = (rows ?? []).filter((r) => r.status === "pending");
  const past = (rows ?? []).filter((r) => r.status !== "pending").reverse();
  const item = (r: Row) => (
    <li key={r.id} className="flex gap-3 border-b border-ab-line px-4 py-3">
      <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-ab-ink" />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-ab-muted">{new Date(r.publish_at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · {r.status === "pending" ? "Scheduled" : r.status === "published" ? "Published" : r.status === "failed" ? `Didn't publish: ${r.error ?? "error"}` : "Cancelled"}</p>
        <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap break-words text-[15px] text-ab-text">{r.content || (r.media_urls.length ? `${r.media_urls.length} attachment${r.media_urls.length > 1 ? "s" : ""}` : "")}</p>
        {r.transmission_id ? <Link href={`/post/${r.transmission_id}`} className="text-[13px] font-bold text-ab-ink hover:underline">View post</Link> : null}
      </div>
      {r.status === "pending" ? <button onClick={() => cancel(r.id)} aria-label="Cancel scheduled transmission" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08]"><X className="h-4 w-4" /></button> : null}
    </li>
  );
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="Scheduled" sub="Transmissions waiting for their moment" />
      {rows === null ? <div className="space-y-2 p-4">{[0, 1].map((i) => <div key={i} className="ab-skeleton h-16 rounded-xl" />)}</div>
        : !rows.length ? <EmptyState title="Nothing scheduled" body="In the composer, tap the calendar icon to choose a time — or the next full moon." />
        : <>{pending.length ? <ul>{pending.map(item)}</ul> : null}{past.length ? <><h2 className="px-4 pb-1 pt-5 text-[13px] font-bold uppercase tracking-[0.14em] text-ab-muted">History</h2><ul>{past.map(item)}</ul></> : null}</>}
    </main>
  );
}
