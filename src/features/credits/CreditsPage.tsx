"use client";
// /credits: balance, daily check-in, how credits are earned and spent, and the being's history.
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarCheck, Coins, Gift, Heart, ImagePlus, MessageCircle, ScanFace, Sparkles, UserPlus } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { supabase } from "@/lib/supabase/client";
import { formatRelative } from "@/lib/format";
import { isLaunched } from "@/components/shell/nav";
import { claimDaily, refreshCredits, useCredits } from "./credits";

type Row = { id: number; delta: number; reason: string; created_at: string };
const REASON: Record<string, string> = { welcome: "Welcome gift", karma: "Karma earned", daily: "Daily check-in", portrait: "Lineage portrait", scene: "Kit photo", refund: "Refund (creation didn’t finish)", purchase: "Purchase", grant: "Gift from Alienbook", membership: "Monthly member credits" };

export function CreditsPage() {
  const { user } = useAuth();
  const c = useCredits(!!user);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => supabase().from("credit_ledger").select("id,delta,reason,created_at").order("created_at", { ascending: false }).limit(60).then(({ data }) => setRows((data ?? []) as Row[]));
  useEffect(() => { if (user) { void refreshCredits(); void load(); } }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!user) return <main className="min-h-screen border-ab-line md:border-x"><BackHeader title="Credits" /><EmptyState title="Sign in to see your credits" body="Every new being starts with 1,000 credits." action="Sign in" href="/auth?next=/credits" /></main>;
  const claim = async () => { setBusy(true); const b = await claimDaily(); setBusy(false); if (b !== null) { toast(`+${c?.daily ?? 25} credits`, "See you tomorrow."); void load(); } };
  const earn = [
    { icon: Gift, title: "Welcome gift", body: "1,000 credits when you join." },
    { icon: CalendarCheck, title: "Daily check-in", body: `${c?.daily ?? 25} credits every day you come back.` },
    { icon: Heart, title: "Karma", body: `1 credit for every karma point others give you (likes, replies, follows), up to ${c?.karma_cap ?? 200} a day.` },
    { icon: UserPlus, title: "Grow the circle", body: "Posts that resonate earn karma, and karma earns credits and reach." },
  ];
  const spend = [
    { icon: ScanFace, title: "Lineage portrait", cost: c?.costs.portrait ?? 40, href: "/avatar" },
    { icon: ImagePlus, title: "Kit photo", cost: c?.costs.scene ?? 20, href: "/avatar" },
    { icon: Sparkles, title: "Full photo kit (3 photos)", cost: (c?.costs.scene ?? 20) * 3, href: "/avatar" },
    { icon: MessageCircle, title: "Ali, translations, games, Beams", cost: 0, href: "/ali" },
  ].filter((s) => isLaunched(s.href));
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="Credits" sub="Your balance for creations" />
      <section className="relative overflow-hidden border-b border-ab-line px-5 py-8 text-center">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(211,248,43,0.22),transparent_60%)]" />
        <Coins className="relative mx-auto h-10 w-10 text-ab-ink" />
        <p className="relative mt-2 text-[52px] font-black tabular-nums leading-none text-ab-text">{c ? c.balance.toLocaleString() : "…"}</p>
        <p className="relative mt-1 text-[14px] text-ab-muted">credits{c ? ` · ${c.karma_today} earned from karma today` : ""}</p>
        <button disabled={busy || !c || c.daily_claimed} onClick={claim} className="relative mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent disabled:opacity-50">
          <CalendarCheck className="h-5 w-5" />{c?.daily_claimed ? "Today’s check-in collected" : `Collect today’s ${c?.daily ?? 25} credits`}
        </button>
      </section>
      <section className="border-b border-ab-line px-5 py-6">
        <h2 className="text-[18px] font-extrabold text-ab-text">How to earn</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">{earn.map((e) => <li key={e.title} className="flex gap-3 rounded-2xl border border-ab-line p-3"><e.icon className="mt-0.5 h-5 w-5 shrink-0 text-ab-ink" /><span><b className="block text-[15px] text-ab-text">{e.title}</b><span className="text-[13px] leading-5 text-ab-muted">{e.body}</span></span></li>)}</ul>
      </section>
      <section className="border-b border-ab-line px-5 py-6">
        <h2 className="text-[18px] font-extrabold text-ab-text">What credits are for</h2>
        <ul className="mt-3 divide-y divide-ab-line rounded-2xl border border-ab-line">{spend.map((s) => <li key={s.title}><Link href={s.href} className="flex items-center gap-3 px-4 py-3 hover:bg-ab-text/[0.03]"><s.icon className="h-5 w-5 text-ab-ink" /><span className="flex-1 text-[15px] font-semibold text-ab-text">{s.title}</span><span className="text-[14px] font-bold tabular-nums text-ab-text">{s.cost ? `${s.cost} credits` : "Free"}</span></Link></li>)}</ul>
        <p className="mt-3 text-[13px] text-ab-muted">If a creation doesn’t finish, its credits come back automatically. Credit packs to buy are coming soon.</p>
      </section>
      <section className="px-5 py-6">
        <h2 className="text-[18px] font-extrabold text-ab-text">History</h2>
        {rows === null ? <div className="ab-skeleton mt-3 h-24 rounded-2xl" /> : !rows.length ? <p className="mt-2 text-[14px] text-ab-muted">Nothing yet.</p> : (
          <ul className="mt-2 divide-y divide-ab-line">{rows.map((r) => <li key={r.id} className="flex items-center justify-between py-2.5"><span><span className="block text-[14px] font-semibold text-ab-text">{REASON[r.reason] ?? r.reason}</span><span className="text-[12px] text-ab-muted">{formatRelative(r.created_at)}</span></span><span className={`text-[15px] font-bold tabular-nums ${r.delta > 0 ? "text-emerald-500" : "text-ab-text"}`}>{r.delta > 0 ? "+" : ""}{r.delta}</span></li>)}</ul>
        )}
      </section>
    </main>
  );
}
