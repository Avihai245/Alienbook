"use client";
import { useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { NameMark } from "@/components/ui/VerifiedBadge";
import { Spinner } from "@/components/ui/Spinner";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { getFollowList, search } from "./api";

/** Search and pick people. Guides are automated accounts and don't take messages, so they aren't listed. */
export function PeopleList({ myId, myHandle, onPick, picked, exclude = [], busyId }: {
  myId: string; myHandle: string | null; onPick: (p: Profile) => void; picked?: string[]; exclude?: string[]; busyId?: string | null;
}) {
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<Profile[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const out = exclude.join(",");
  useEffect(() => {
    let alive = true;
    const term = q.trim();
    const t = setTimeout(async () => {
      try {
        const list = term ? (await search(term, "beings", 20)).beings : myHandle ? (await getFollowList(myHandle, "following")).items : [];
        if (!alive) return;
        setPeople(list.filter((p) => p.id !== myId && !p.is_demo && p.account_status === "active" && !out.split(",").includes(p.id)));
        setErr(null);
      } catch (e) { if (alive) { setErr((e as AppError).message); setPeople([]); } }
    }, term ? 220 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [q, myId, myHandle, out]);

  return (
    <>
      <div className="px-4 pb-2 pt-1">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or @handle" aria-label="Search people"
          className="h-11 w-full rounded-full border border-ab-line2 bg-transparent px-4 text-[16px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none" />
      </div>
      <div className="min-h-[120px]">
        {people === null ? <div className="flex justify-center py-8"><Spinner size={5} /></div> : null}
        {people && !q.trim() && people.length ? <p className="px-4 pb-1 pt-1 text-[13px] font-semibold text-ab-muted">People you follow</p> : null}
        {people?.map((p) => {
          const on = picked?.includes(p.id) ?? false;
          return (
            <button key={p.id} type="button" onClick={() => onPick(p)} aria-pressed={picked ? on : undefined} disabled={!!busyId}
              className={`flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-ab-text/[0.05] disabled:opacity-60 ${on ? "bg-ab-accent/10" : ""}`}>
              <span className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-ab-text">{p.display_name}<NameMark being={p} className="ml-1 align-[-3px]" size={14} /></span>
                <span className="block truncate text-[13px] text-ab-muted">@{p.handle}</span>
              </span>
              {busyId === p.id ? <Spinner size={5} /> : on ? <CircleCheck className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={2} /> : null}
            </button>
          );
        })}
        {people && people.length === 0 ? <p className="px-4 py-4 text-[15px] text-ab-muted">{err ?? (q.trim() ? "No people found." : "Search for anyone on Alienbook to write to them.")}</p> : null}
      </div>
    </>
  );
}
