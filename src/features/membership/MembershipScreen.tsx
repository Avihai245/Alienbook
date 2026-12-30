"use client";
// /membership: the plans, what each one gives in numbers, and the member's own plan.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BadgeCheck, CalendarClock, Check, ChevronDown, Coins, Headphones, ImagePlus, PenLine, ScanFace, Sparkles, Text, TrendingUp, type LucideIcon } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ScreenHeader } from "@/features/discovery/ui";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { CheckMark } from "@/components/ui/VerifiedBadge";
import { toast } from "@/components/ui/toast";
import { isLaunched } from "@/components/shell/nav";
import { errMessage, useAsync } from "@/features/extras/shared/api";
import { getCatalog, myWaitlist, openCheckout, openPortal, setWaitlist } from "./api";
import { FALLBACK, cardRows, membershipLine, money, perMonth, perkRows, yearlySaving, type Interval, type PerkKey, type Tier } from "./plans";

const ICON: Record<PerkKey, LucideIcon> = {
  mark: BadgeCheck, ali_per_day: Sparkles, ali_images_per_day: ImagePlus, reach_pct: TrendingUp, post_chars: Text, edit_hours: PenLine,
  scheduled_posts: CalendarClock, credits_per_month: Coins, portraits_per_day: ScanFace, priority_support: Headphones,
};
const FAQ: [string, string][] = [
  ["What does the check mean?", "That the account has an Alienbook membership. It isn't an identity check, and anyone who taps it is told so."],
  ["Do I need to pay to use Alienbook?", "No. Reading, posting, communities, messages, lessons, sound and games stay free, and so do 2 requests to Ali every day."],
  ["Can I cancel?", "Any time, in two taps from this page. You keep the plan until the end of the time you paid for, and it doesn't renew."],
  ["What happens to my posts if I leave?", "They stay as they are, long ones too. The check goes, and the free limits apply to new posts."],
  ["Can I change plan?", "Yes. Moving up starts at once, and you only pay the difference for the time left."],
  ["Does paying guarantee views?", "No. It adds weight to your posts in For You, and people still decide what they like. Rules, reports and limits on reach apply to members as to everyone."],
];

export function MembershipScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const mine = profile?.membership ?? null;
  const cat = useAsync(getCatalog, [user?.id]);
  const { plans, free, on_sale, test } = cat.data ?? FALLBACK;
  const [picked, setPicked] = useState<Tier | null>(null);
  const [interval, setIntervalOf] = useState<Interval>("month");
  const [busy, setBusy] = useState(false);
  const [faq, setFaq] = useState(-1);
  const [arrival, setArrival] = useState<"no" | "waiting" | "done" | "slow">("no");
  const wl = useAsync(() => (user && !on_sale ? myWaitlist() : Promise.resolve([] as Tier[])), [user?.id, on_sale]);

  const tier = picked ?? mine?.tier ?? "premium";
  const plan = plans.find((p) => p.tier === tier) ?? plans[0];
  const rows = perkRows(isLaunched("/avatar"));
  const waiting = (wl.data ?? []).includes(plan.tier);
  const isMine = mine?.tier === plan.tier && (!mine.interval || mine.interval === interval);
  const myPlan = plans.find((p) => p.tier === mine?.tier);

  useEffect(() => { if (mine?.interval) setIntervalOf(mine.interval); }, [mine?.interval]);

  // Back from Stripe: the payment reaches us through Stripe's own message, usually within seconds.
  const latest = useRef(mine?.tier); latest.current = mine?.tier;
  useEffect(() => {
    if (!user || !new URLSearchParams(window.location.search).has("welcome")) return;
    let alive = true;
    setArrival("waiting");
    (async () => {
      for (let i = 0; alive && i < 20; i++) {
        if (latest.current) { setArrival("done"); window.history.replaceState(null, "", "/membership"); return; }
        await refreshProfile();
        await new Promise((r) => setTimeout(r, 1500));
      }
      if (alive) setArrival("slow");
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const run = async (title: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast.error(title, errMessage(e)); } finally { setBusy(false); }
  };
  const act = () => {
    if (!user) { window.location.assign("/auth?next=/membership"); return; }
    if (on_sale || mine?.managed) return void run("Couldn't open the payment page", () => openCheckout(plan.tier, interval));
    void run("Couldn't update the waitlist", async () => {
      await setWaitlist(user.id, plan.tier, !waiting);
      toast(waiting ? `You left the ${plan.name} waitlist` : `You're on the ${plan.name} waitlist`, waiting ? undefined : "We'll tell you when it opens. Nothing is charged.");
      wl.reload();
    });
  };
  const cta = isMine ? "Your plan" : mine?.tier ? (mine.tier === plan.tier ? `Switch to ${interval === "year" ? "yearly" : "monthly"}` : `Switch to ${plan.name}`)
    : on_sale ? `Get ${plan.name}` : waiting ? "On the waitlist" : `Join the ${plan.name} waitlist`;
  const saving = Math.max(...plans.map(yearlySaving));

  return (
    <main className="@container min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Membership" />

      {arrival === "done" && myPlan ? (
        <p role="status" className="flex items-center gap-3 border-b border-ab-line bg-ab-accent/10 px-4 py-4 text-[15px] font-bold text-ab-text"><CheckMark mark={myPlan.mark} size={24} />Welcome to {myPlan.name}. Your check is on.</p>
      ) : arrival === "waiting" ? <p role="status" className="border-b border-ab-line px-4 py-4 text-[15px] text-ab-text2">Payment received. Turning your plan on…</p>
      : arrival === "slow" ? <p role="status" className="border-b border-ab-line px-4 py-4 text-[15px] text-ab-text2">Your plan is taking longer than usual to turn on. Reload in a few minutes, or <Link href="/support" className="font-bold underline">contact support</Link>.</p> : null}

      {mine?.tier && myPlan ? (
        <section aria-label="Your membership" className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-ab-line px-4 py-4">
          <CheckMark mark={myPlan.mark} size={32} />
          <div className="min-w-0 flex-1"><p className="text-[17px] font-extrabold text-ab-text">You&apos;re on {myPlan.name}</p><p className={`text-[14px] ${mine.status === "past_due" ? "font-bold text-ab-danger" : "text-ab-muted"}`}>{membershipLine(mine)}</p></div>
          {mine.managed ? <button disabled={busy} onClick={() => void run("Couldn't open your billing page", openPortal)} className="h-10 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.08] disabled:opacity-60">Manage plan</button> : null}
        </section>
      ) : null}

      <section className="px-4 pb-8 pt-9">
        <h2 className="max-w-[13ch] text-[40px] font-extrabold leading-[42px] tracking-[-0.035em] text-ab-text @lg:text-[52px] @lg:leading-[54px]">Get the check. Go further.</h2>
        <p className="mt-3 max-w-[46ch] text-[16px] leading-6 text-ab-muted">A membership puts a check on your name and raises your limits: more Ali, longer posts, more reach.</p>
        <div className="mt-6 flex items-center gap-3" aria-label="How your name looks with a check">
          <span className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={profile ?? { display_name: "You" }} /></span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[20px] font-extrabold leading-6 text-ab-text"><span className="truncate">{profile?.display_name ?? "Your name"}</span><CheckMark mark={plan.mark} size={22} /></span>
            <span className="block truncate text-[14px] text-ab-muted">@{profile?.handle ?? "you"}{mine?.tier ? "" : " · preview"}</span>
          </span>
        </div>
      </section>

      <section aria-label="Plans" className="border-t border-ab-line px-4 pb-8 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[20px] font-extrabold text-ab-text">Choose a plan</h2>
          <div role="group" aria-label="Billing period" className="flex rounded-full border border-ab-line p-0.5">
            {(["month", "year"] as Interval[]).map((i) => (
              <button key={i} aria-pressed={interval === i} onClick={() => setIntervalOf(i)} className={`h-8 rounded-full px-3.5 text-[13px] font-bold transition-colors ${interval === i ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}`}>
                {i === "month" ? "Monthly" : `Yearly, save up to ${saving}%`}
              </button>
            ))}
          </div>
        </div>

        <div role="radiogroup" aria-label="Plan" className="mt-4 grid grid-cols-3 gap-2">
          {plans.map((p) => {
            const on = p.tier === plan.tier;
            return (
              <button key={p.tier} role="radio" aria-checked={on} onClick={() => setPicked(p.tier)}
                className={`min-w-0 rounded-2xl border-2 px-2 py-3 text-left transition-colors @lg:px-4 ${on ? "border-ab-accent bg-ab-surf" : "border-ab-line hover:border-ab-line2"}`}>
                <span className="flex items-center gap-1 text-[13px] max-[21.9rem]:flex-col max-[21.9rem]:items-start font-extrabold text-ab-text min-[380px]:text-[14px] @lg:text-[16px]"><span>{p.name}</span><CheckMark mark={p.mark} size={15} /></span>
                <span className="mt-1.5 block text-[19px] font-extrabold leading-6 tracking-[-0.02em] text-ab-text @lg:text-[26px] @lg:leading-8">{money(perMonth(p, interval), p.currency)}</span>
                <span className="block text-[12px] leading-4 text-ab-muted">a month</span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 rounded-2xl bg-ab-surf p-5">
          <p className="text-[17px] font-extrabold text-ab-text">{plan.tagline}</p>
          <ul className="mt-4 grid gap-x-6 gap-y-3 @lg:grid-cols-2">
            {cardRows(rows, plan, free).map((r) => {
              const I = ICON[r.key];
              return <li key={r.key} className="flex items-start gap-3 text-[15px] leading-5 text-ab-text">{r.key === "mark" ? <CheckMark mark={plan.mark} size={20} /> : <I aria-hidden className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={2} />}{r.say(plan.perks, plan.mark)}</li>;
            })}
          </ul>
          <button onClick={act} disabled={busy || isMine} aria-pressed={!on_sale && !mine?.tier && user ? waiting : undefined}
            className={`mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[16px] font-extrabold transition-colors disabled:opacity-60 ${waiting && !on_sale ? "border border-ab-line2 text-ab-text" : "bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover"}`}>
            {(waiting && !on_sale) || isMine ? <Check aria-hidden className="h-5 w-5" strokeWidth={2.5} /> : null}{busy ? "One moment…" : cta}
          </button>
          <p className="mt-3 text-[13px] leading-5 text-ab-muted">
            {on_sale || mine?.managed
              ? <>{money(interval === "year" ? plan.year_cents : plan.month_cents, plan.currency)} every {interval}, plus tax where it applies. Renews until you cancel. By paying you accept the <Link href="/legal/terms#membership" className="underline">membership terms</Link>.{test ? " Test sales: only admins see this, and no real card is charged." : ""}</>
              : "Plans aren't on sale yet. Join the waitlist and we'll tell you when they open. Nothing is charged."}
          </p>
        </div>
      </section>

      <section aria-label="Compare plans" className="border-t border-ab-line pb-8 pt-6">
        <h2 className="px-4 text-[20px] font-extrabold text-ab-text">Side by side</h2>
        <table className="mt-3 w-full table-fixed text-[12px] max-[21.9rem]:text-[11px] min-[380px]:text-[13px] @lg:text-[14px]">
          <thead><tr className="border-b border-ab-line"><th scope="col" className="w-[27%] py-2.5 pl-4 text-left font-medium text-ab-muted"><span className="sr-only">Limit</span></th>
            <th scope="col" className="px-1 py-2.5 text-center font-bold text-ab-muted">Free</th>
            {plans.map((p) => <th key={p.tier} scope="col" className={`px-0.5 py-2.5 text-center font-bold text-ab-text ${p.tier === plan.tier ? "bg-ab-surf" : ""}`}>{p.name}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.key} className="border-b border-ab-line last:border-0">
              <th scope="row" className="py-3 pl-4 pr-1 text-left font-medium leading-[18px] text-ab-text2">{r.label}</th>
              <td className="px-1 py-3 text-center tabular-nums leading-[18px] text-ab-muted">{r.cell(free, null)}</td>
              {plans.map((p) => (
                <td key={p.tier} className={`px-1 py-3 text-center font-bold tabular-nums leading-[18px] text-ab-text ${p.tier === plan.tier ? "bg-ab-surf" : ""}`}>
                  {r.key === "mark" ? <span className="inline-flex justify-center"><CheckMark mark={p.mark} size={20} /><span className="sr-only">{r.cell(p.perks, p.mark)}</span></span> : r.cell(p.perks, p.mark)}
                </td>
              ))}
            </tr>
          ))}</tbody>
        </table>
      </section>

      <section aria-label="Questions" className="border-t border-ab-line pb-16 pt-6">
        <h2 className="px-4 text-[20px] font-extrabold text-ab-text">Questions</h2>
        <div className="mt-2">
          {FAQ.map(([q, a], i) => (
            <div key={q} className="border-b border-ab-line">
              <button onClick={() => setFaq(faq === i ? -1 : i)} aria-expanded={faq === i} aria-controls={`mfaq-${i}`} className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-ab-text/[0.03]"><span className="text-[16px] font-bold text-ab-text">{q}</span><ChevronDown aria-hidden className={`h-5 w-5 shrink-0 text-ab-muted transition-transform ${faq === i ? "rotate-180" : ""}`} strokeWidth={2} /></button>
              {faq === i ? <p id={`mfaq-${i}`} className="max-w-[60ch] px-4 pb-4 text-[15px] leading-6 text-ab-muted">{a}</p> : null}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
