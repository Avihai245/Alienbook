"use client";
// Shown when today's requests are used up. When memberships are on sale it leads there; until then it takes a place in line.
import Link from "next/link";
import { useEffect, useState } from "react";
import { BadgeCheck, Check } from "lucide-react";
import { isLaunched } from "@/components/shell/nav";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import { errMessage } from "@/features/extras/shared/api";
import type { Quota } from "./api";

export function AliLimit({ quota, userId }: { quota: Quota; userId: string }) {
  const [more, setMore] = useState<[string, number][]>([]);
  const [on, setOn] = useState(false), [busy, setBusy] = useState(false);
  const open = isLaunched("/membership");
  useEffect(() => {
    if (quota.tier === "authority") return;
    void supabase().from("app_settings").select("key,value").in("key", ["limits.ali_per_day_plus", "limits.ali_per_day_premium", "limits.ali_per_day_authority"]).then(({ data }) => {
      const v = new Map((data ?? []).map((r) => [r.key as string, Number(r.value)]));
      setMore((["plus", "premium", "authority"] as const).map((t) => [t[0].toUpperCase() + t.slice(1), v.get(`limits.ali_per_day_${t}`) ?? 0] as [string, number]).filter(([, n]) => n > quota.limit));
    });
    if (!open) void supabase().from("membership_waitlist").select("tier").limit(1).then(({ data }) => { if (data?.length) setOn(true); });
  }, [quota.tier, quota.limit, open]);
  const wait = async () => {
    setBusy(true);
    try { const { error } = await supabase().from("membership_waitlist").insert({ user_id: userId, tier: "plus" }); if (error && error.code !== "23505") throw toAppError(error); setOn(true); toast("You're on the list", "We'll tell you when memberships open. Nothing is charged."); }
    catch (e) { toast.error("Couldn't save", errMessage(e)); } finally { setBusy(false); }
  };
  const back = new Date(quota.resets_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (
    <div role="status" className="rounded-3xl border border-ab-accent bg-ab-surf p-5 text-center">
      <p className="text-[18px] font-extrabold text-ab-text">That&apos;s your {quota.limit} {quota.limit === 1 ? "request" : "requests"} for today</p>
      <p className="mt-1 text-[14px] leading-5 text-ab-muted">Ali is back at {back}.{more.length ? " Members get much more every day:" : ""}</p>
      {more.length ? (
        <>
          <ul className="mt-4 grid grid-cols-3 gap-2">{more.map(([name, n]) => <li key={name} className="rounded-2xl border border-ab-line bg-ab-bg px-1 py-3"><span className="block text-[22px] font-extrabold leading-6 text-ab-text">{n}</span><span className="mt-0.5 block text-[12px] text-ab-muted">a day · {name}</span></li>)}</ul>
          {open ? <Link href="/membership" className="mt-4 flex h-11 items-center justify-center gap-2 rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><BadgeCheck className="h-5 w-5" />See memberships</Link>
            : <button type="button" disabled={on || busy} onClick={wait} className={`mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full text-[15px] font-bold ${on ? "border border-ab-line2 text-ab-text" : "bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-60"}`}>{on ? <><Check className="h-4 w-4" strokeWidth={2.5} />We&apos;ll tell you when it opens</> : "Memberships open soon. Tell me"}</button>}
        </>
      ) : null}
    </div>
  );
}
