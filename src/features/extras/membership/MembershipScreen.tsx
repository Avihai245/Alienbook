"use client";
import Link from "next/link";
import { useState } from "react";
import {
  AtSign, AudioLines, Ban, BadgeCheck, BarChart3, Check, ChevronDown, Clapperboard, EyeOff, Headphones, Image as ImageIcon, Megaphone, Mic,
  PenLine, Rocket, Sparkles, TrendingUp, Users, Zap, type LucideIcon,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import { useAuth } from "@/features/auth/AuthProvider";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { toast } from "@/components/ui/toast";
import { errMessage, useAsync } from "@/features/extras/shared/api";
import { Notice } from "@/features/extras/shared/ui";

type Tier = "plus" | "premium" | "authority";

async function myWaitlist(): Promise<Tier[]> {
  const { data, error } = await supabase().from("membership_waitlist").select("tier");
  if (error) throw toAppError(error);
  return (data ?? []).map((r) => (r as { tier: Tier }).tier);
}
async function setWaitlist(userId: string, tier: Tier, on: boolean) {
  const q = on ? supabase().from("membership_waitlist").insert({ user_id: userId, tier }) : supabase().from("membership_waitlist").delete().eq("tier", tier);
  const { error } = await q;
  if (error && error.code !== "23505") throw toAppError(error);
}

// Plans as designed (S:4652-4660). Prices are the planned prices; nothing can be bought yet.
const PLANS: { key: Tier; name: string; mo: number; an: number; sub: string; popular?: boolean; groups: [string, [LucideIcon, string][]][] }[] = [
  { key: "plus", name: "Plus", mo: 4.99, an: 3.99, sub: "Cancel anytime", groups: [["Alienbook benefits", [[BadgeCheck, "Verified blue check"], [TrendingUp, "Higher ranking in For You"], [PenLine, "Edit posts and write longer posts"], [Clapperboard, "1080p and longer Beams"], [AudioLines, "Host recorded Spaces"], [EyeOff, "Fewer ads in your feed"]]]] },
  { key: "premium", name: "Premium", mo: 11.99, an: 9.49, sub: "Everything in Plus, and more", popular: true, groups: [["Everything in Plus, and", [[Ban, "Ad-free feed"], [AtSign, "Preferred @handle"], [Rocket, "Biggest reply and post boost"], [Users, "Paid communities and subscriptions"]]], ["Ali benefits", [[Sparkles, "4× more Ali messages"], [ImageIcon, "AI images and video in chat"], [Zap, "Latest Ali models, faster replies"], [Mic, "Two-host lesson podcasts"]]]] },
  { key: "authority", name: "Authority", mo: 39, an: 32, sub: "For creators and businesses", groups: [["Everything in Premium, and", [[BadgeCheck, "Gold check for organizations"], [BarChart3, "Advanced analytics"], [Megaphone, "$50 monthly ad credit"], [Headphones, "Priority support"]]]] },
];
const TIERS = [{ glyph: "🌑", short: "Wanderer" }, { glyph: "✦", short: "Star" }, { glyph: "💎", short: "Council" }, { glyph: "👑", short: "Authority" }];
const COMPARE: [string, string[]][] = [
  ["Transmission length", ["2,200", "2,200", "4,000", "4,000"]], ["Communities", ["3 / day", "1", "5", "Unlimited"]], ["Channels", ["—", "—", "Yes", "Unlimited"]],
  ["Media uploads", ["Images and video", "Images and video", "Images and video", "Images and video"]], ["Stars / cycle", ["—", "500 ✦", "1,500 ✦", "5,000 ✦"]],
  ["Analytics", ["Creator Studio", "Creator Studio", "Full", "Full"]], ["Live events", ["—", "—", "—", "Yes"]], ["Revenue share", ["—", "—", "—", "10%"]],
];
const FAQ: [string, string][] = [
  ["Can I buy a membership today?", "Not yet. Payments aren't connected, so no plan can be bought and nothing is ever charged. Join a waitlist and we'll let you know when plans open."],
  ["Does the waitlist turn anything on?", "No. It only records that you're interested in a plan. No badge, check, ranking boost or perk is switched on, and you can leave the waitlist any time."],
  ["Can I get the blue check?", "Verification isn't available yet. Blue checks will only ever be granted by Alienbook after a real verification step, never by choosing a plan in your browser."],
  ["Do I need to pay to enjoy Alienbook?", "Never. Wanderers are welcome here forever. Posting, communities, messages, games and missions are free."],
  ["Is verification different from membership?", "Yes. Verified is the blue check after identity verification. Membership tiers add creator tools. They will be separate when they launch."],
];

export function MembershipScreen() {
  const { user, profile } = useAuth();
  const [annual, setAnnual] = useState(false);
  const [faq, setFaq] = useState(-1);
  const [busy, setBusy] = useState<Tier | null>(null);
  const wl = useAsync(() => (user ? myWaitlist() : Promise.resolve([] as Tier[])), [user?.id]);
  const joined = new Set(wl.data ?? []);

  const toggle = async (t: Tier, name: string) => {
    if (!user) { window.location.href = "/auth?next=/membership"; return; }
    setBusy(t);
    try {
      const on = !joined.has(t);
      await setWaitlist(user.id, t, on);
      toast(on ? `You're on the ${name} waitlist` : `Left the ${name} waitlist`, on ? "Nothing is charged and no perks are switched on." : undefined);
      wl.reload();
    } catch (e) { toast.error("Couldn't update the waitlist", errMessage(e)); }
    finally { setBusy(null); }
  };

  return (
    <main className="@container min-h-screen border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 flex min-h-[53px] items-center border-b border-ab-line bg-ab-bg/80 px-4 py-2 backdrop-blur-xl md:top-0"><h1 className="text-[20px] font-bold leading-6 text-ab-text">Premium</h1></div>
      <section className="mx-auto w-full max-w-[1100px] px-4 pb-4 pt-10 text-center">
        <div className="relative mx-auto flex h-24 w-24 items-center justify-center"><span className="absolute inset-0 rounded-full bg-[#1d9bf0]/25 blur-2xl" /><BadgeCheck aria-hidden className="relative drop-shadow-[0_8px_24px_rgba(29,155,240,0.55)]" fill="#1d9bf0" strokeWidth={1.6} style={{ color: "#ffffff", width: 96, height: 96 }} /></div>
        <h2 className="mt-4 text-[34px] font-extrabold leading-[40px] tracking-[-0.03em] text-ab-text @xl:text-[44px] @xl:leading-[50px]">One membership. Everything on Alienbook.</h2>
        <p className="mx-auto mt-2 max-w-[520px] text-[16px] text-ab-muted">The blue check, more reach, Ali at full power and every creator tool. Coming soon.</p>
        <div className="mx-auto mt-6 max-w-[720px] text-left"><Notice title="Plans aren't on sale yet" tone="warn">Payments aren&apos;t integrated, so nothing can be bought and nothing is charged. Join a waitlist to hear when a plan opens. Joining switches nothing on.</Notice></div>
        <div className="mx-auto mt-5 grid max-w-[720px] gap-3 text-left sm:grid-cols-2" aria-label="Preview of the verified check">
          <div className="rounded-2xl border border-ab-line bg-ab-surf p-4"><p className="text-[12px] font-bold uppercase tracking-[0.12em] text-ab-muted">Your profile</p><div className="mt-3 flex items-center gap-3"><span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile} size="lg" /></span><div className="min-w-0"><p className="flex items-center gap-1 text-[18px] font-extrabold text-ab-text"><span className="truncate">{profile?.display_name ?? "Your name"}</span><BadgeCheck aria-hidden className="shrink-0" fill="#1d9bf0" strokeWidth={2} style={{ color: "#fff", width: 22, height: 22 }} /></p><p className="truncate text-[14px] text-ab-muted">@{profile?.handle ?? "you"}</p></div></div></div>
          <div className="rounded-2xl border border-ab-line bg-ab-surf p-4"><p className="text-[12px] font-bold uppercase tracking-[0.12em] text-ab-muted">Every post and reply</p><div className="mt-3 flex gap-2.5"><span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile} size="md" /></span><div className="min-w-0"><p className="flex items-center gap-1 text-[15px] font-bold text-ab-text"><span className="truncate">{profile?.display_name ?? "Your name"}</span><BadgeCheck aria-hidden className="shrink-0" fill="#1d9bf0" strokeWidth={2} style={{ color: "#fff", width: 18, height: 18 }} /><span className="truncate font-normal text-ab-muted">· now</span></p><p className="text-[15px] leading-5 text-ab-text">Ranked higher. Trusted at a glance.</p></div></div></div>
        </div>
        <p className="mt-3 text-[13px] font-semibold text-[#1d9bf0]">Preview only. Your profile does not show a check.</p>
        <div className="mt-5 inline-flex items-center gap-1 rounded-full border border-ab-line bg-ab-surf p-1" role="group" aria-label="Billing period">
          <button aria-pressed={!annual} onClick={() => setAnnual(false)} className={`h-8 rounded-full px-4 text-[13px] font-bold ${!annual ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}`}>Monthly</button>
          <button aria-pressed={annual} onClick={() => setAnnual(true)} className={`h-8 rounded-full px-4 text-[13px] font-bold ${annual ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}`}>Annual · save up to 20%</button>
        </div>
      </section>
      <section className="mx-auto w-full max-w-[1100px] px-4 pt-6">
        <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-3">
          {PLANS.map((pl) => {
            const p = annual ? pl.an : pl.mo, on = joined.has(pl.key);
            return (
              <div key={pl.key} className={`relative flex min-w-0 flex-col rounded-3xl border p-6 ${pl.popular ? "border-ab-accent bg-ab-surf shadow-[0_0_60px_rgba(211,248,43,0.10)]" : "border-ab-line bg-ab-surf"}`}>
                <div className="flex items-center justify-between gap-2"><p className="text-[18px] font-extrabold text-ab-text">{pl.name}</p><span className="rounded-full bg-ab-text/[0.08] px-2.5 py-1 text-[12px] font-bold text-ab-text2">Coming soon</span></div>
                <p className="mt-3 text-ab-text"><span className="text-[44px] font-extrabold leading-none tracking-[-0.03em]">${p.toFixed(2).replace(/\.00$/, "")}</span><span className="text-[14px] text-ab-muted">/month</span></p>
                <p className="mt-2 min-h-[20px] text-[14px] font-semibold text-ab-text2">{annual ? `Planned: $${(p * 12).toFixed(2)} yearly · save ${Math.round((1 - pl.an / pl.mo) * 100)}%` : `Planned price · ${pl.sub}`}</p>
                <button onClick={() => toggle(pl.key, pl.name)} disabled={busy === pl.key} aria-pressed={on}
                  className={`mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[16px] font-extrabold transition-colors disabled:opacity-60 ${on ? "border border-ab-line2 text-ab-text" : pl.popular ? "bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover" : "bg-ab-text text-ab-bg hover:opacity-90"}`}>
                  {on ? <><Check className="h-4 w-4" strokeWidth={2.5} />On the waitlist</> : busy === pl.key ? "Saving…" : user ? "Join the waitlist" : "Sign in to join the waitlist"}
                </button>
                <div className="mt-6 flex flex-col gap-5">
                  {pl.groups.map(([g, items]) => (
                    <div key={g}><p className="border-b border-ab-line pb-2 text-[13px] font-semibold text-ab-muted">{g}</p>
                      <ul className="mt-3 flex flex-col gap-2.5">{items.map(([I, t]) => <li key={t} className="flex items-center gap-2.5 text-[14px] text-ab-text"><I className="h-4 w-4 shrink-0 text-ab-ink" strokeWidth={2} />{t}</li>)}</ul></div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-center text-[12px] text-ab-muted">Real perks only. We never inflate followers, views or engagement. Payments are not connected yet.</p>
      </section>
      <section className="mx-auto w-full max-w-[900px] px-4 pt-14">
        <h2 className="mb-1 text-center text-[26px] font-extrabold tracking-[-0.02em] text-ab-text">Compare the frequencies</h2>
        <p className="mb-5 text-center text-[13px] text-ab-muted">Planned tiers. Today every being has the Wanderer column.</p>
        <div className="overflow-hidden rounded-2xl border border-ab-line">
          <table className="w-full table-fixed text-[13px] @xl:text-[14px]">
            <thead><tr className="border-b border-ab-line bg-ab-surf"><th scope="col" className="w-[28%] p-2.5 text-left font-semibold text-ab-muted @xl:p-3">Feature</th>{TIERS.map((h) => <th scope="col" key={h.short} className="p-2.5 text-center text-[12px] font-bold leading-4 text-ab-text @xl:p-3 @xl:text-[13px]"><span className="block text-[18px]" aria-hidden>{h.glyph}</span><span className="sr-only @xl:not-sr-only @xl:block">{h.short}</span></th>)}</tr></thead>
            <tbody>{COMPARE.map(([l, cells]) => <tr key={l} className="border-b border-ab-line last:border-0"><th scope="row" className="p-2.5 text-left font-medium leading-4 text-ab-text @xl:p-3">{l}</th>{cells.map((c, i) => <td key={i} className="break-words p-2.5 text-center leading-4 text-ab-text2 @xl:p-3">{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </section>
      <section className="mx-auto w-full max-w-[680px] px-4 pb-20 pt-14">
        <h2 className="mb-5 text-center text-[26px] font-extrabold tracking-[-0.02em] text-ab-text">Frequencies answered</h2>
        <div className="space-y-2.5">
          {FAQ.map(([q, a], i) => (
            <div key={q} className="overflow-hidden rounded-2xl border border-ab-line bg-ab-surf">
              <button onClick={() => setFaq(faq === i ? -1 : i)} aria-expanded={faq === i} aria-controls={`faq-${i}`} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"><span className="text-[16px] font-bold text-ab-text">{q}</span><ChevronDown className={`h-5 w-5 shrink-0 text-ab-ink transition-transform ${faq === i ? "rotate-180" : ""}`} strokeWidth={2} /></button>
              {faq === i ? <p id={`faq-${i}`} className="px-5 pb-4 text-[15px] leading-6 text-ab-muted">{a}</p> : null}
            </div>
          ))}
        </div>
        <p className="mt-8 text-center text-[13px] text-ab-muted">Billing isn&apos;t connected. Choosing a plan only adds you to its waitlist. <Link href="/shop" className="font-semibold text-ab-text hover:underline">Visit the shop</Link></p>
      </section>
    </main>
  );
}
