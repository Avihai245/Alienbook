"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useSentinel } from "@/features/feed/useFeed";
import { subjectFeed } from "@/features/social/api";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { onPostRemoved } from "@/features/posts/events";
import { Spinner } from "@/components/ui/Spinner";
import type { Post } from "@/lib/types";

const SIZE = 20;

/** The server sends the first page (so it is in the HTML); a signed-in reader's own view replaces it, and scrolling adds more. */
export function Discussions({ subject, initial }: { subject: string | null; initial: Post[] }) {
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState(initial);
  const [next, setNext] = useState<number | null>(initial.length === SIZE ? SIZE : null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (authLoading || !user) return;
    let on = true;
    subjectFeed(subject, 0, SIZE).then((r) => { if (on) { setItems(r.items); setNext(r.next ? Number(r.next.offset) : null); } }).catch(() => undefined);   // the server's page stays
    return () => { on = false; };
  }, [subject, user, authLoading]);
  useEffect(() => onPostRemoved((id) => setItems((xs) => xs.filter((x) => x.id !== id))), []);

  const more = () => {
    if (next == null || busy) return;
    setBusy(true); setFailed(false);
    subjectFeed(subject, next, SIZE)
      .then((r) => { setItems((xs) => [...xs, ...r.items.filter((p) => !xs.some((x) => x.id === p.id))]); setNext(r.next ? Number(r.next.offset) : null); })
      .catch(() => setFailed(true)).finally(() => setBusy(false));
  };
  const sentinel = useSentinel(more, next != null && !busy && !failed);
  return (
    <>
      {items.map((p) => <TransmissionCard key={p.id} post={p} />)}
      {failed ? <p role="alert" className="py-6 text-center text-[15px] text-ab-muted">Couldn&apos;t load more. <button onClick={more} className="font-bold text-ab-ink underline underline-offset-2">Try again</button></p>
        : next != null ? <div ref={sentinel} className="flex justify-center py-8">{busy ? <Spinner size={5} /> : null}</div> : null}
    </>
  );
}
