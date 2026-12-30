"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AudioLines, Clapperboard, Image as ImageIcon, Megaphone, PenLine, ScanFace, Users, Wallet, Landmark, Waves } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { compose } from "@/components/shell/compose-store";
import { useAuth } from "@/features/auth/AuthProvider";
import { toast } from "@/components/ui/toast";
import { InsightsSummary } from "./Insights";

export function CreatorStudio() {
  const { user } = useAuth();
  const router = useRouter();
  const need = (fn: () => void) => () => { if (!user) { toast("Sign in to create"); router.push("/auth?next=/creator"); return; } fn(); };
  const tools: { icon: React.ReactNode; title: string; sub: string; go: () => void }[] = [
    { icon: <PenLine className="h-6 w-6" strokeWidth={2} />, title: "Post", sub: "Text, photos, polls", go: need(() => compose.open({})) },
    { icon: <ImageIcon className="h-6 w-6" strokeWidth={2} />, title: "Editor", sub: "Filters, text, music", go: need(() => router.push("/create")) },
    { icon: <Clapperboard className="h-6 w-6" strokeWidth={2} />, title: "Reel", sub: "Short videos", go: need(() => router.push("/beams/create")) },
    { icon: <AudioLines className="h-6 w-6" strokeWidth={2} />, title: "Space", sub: "Live audio", go: need(() => router.push("/spaces")) },
    { icon: <ScanFace className="h-6 w-6" strokeWidth={2} />, title: "Avatar", sub: "Your lineage portrait", go: need(() => router.push("/avatar")) },
    { icon: <Users className="h-6 w-6" strokeWidth={2} />, title: "Community", sub: "Build your group", go: need(() => router.push("/communities")) },
    { icon: <AliGlyph size={26} still />, title: "Ali", sub: "Your AI agent: research, write, make pictures", go: need(() => router.push("/ali")) },
    { icon: <Megaphone className="h-6 w-6" strokeWidth={2} />, title: "Campaign", sub: "Ads (private beta)", go: need(() => router.push("/ads")) },
  ];
  return (
    <main className="@container min-h-screen w-full pb-24 md:border-x md:border-ab-line">
      <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/85 px-4 py-3 backdrop-blur-xl md:top-0">
        <h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-ab-text">Creator Studio</h1>
        <p className="text-[13px] text-ab-muted">Everything you can make on Alienbook, in one place</p>
      </div>
      <section className="px-4 pt-6" aria-labelledby="cs-create">
        <p id="cs-create" className="text-[13px] font-bold uppercase tracking-[0.14em] text-ab-ink">Create</p>
        <div className="mt-3 grid grid-cols-2 gap-3 @lg:grid-cols-4">
          {tools.map((t) => (
            <button key={t.title} onClick={t.go} className="group flex h-full min-w-0 flex-col items-center justify-start gap-3 rounded-2xl border border-ab-line bg-ab-surf px-3 py-5 text-center transition-colors hover:border-ab-accent">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ab-accent/15 text-ab-ink transition-colors group-hover:bg-ab-accent group-hover:text-ab-onaccent">{t.icon}</span>
              <span className="flex min-w-0 flex-col gap-1"><span className="block text-[15px] font-bold leading-5 text-ab-text">{t.title}</span><span className="block text-[12px] leading-4 text-ab-muted">{t.sub}</span></span>
            </button>
          ))}
        </div>
      </section>
      {user ? <InsightsSummary /> : (
        <section className="px-4 pt-7"><div className="rounded-2xl border border-ab-line p-5"><p className="text-[17px] font-bold text-ab-text">Your analytics live here</p><p className="mt-1 text-[14px] text-ab-muted">Sign in to see views, reactions, replies and follower growth for your posts.</p><Link href="/auth?next=/creator" className="mt-4 inline-flex h-10 items-center rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent">Sign in</Link></div></section>
      )}
      <section className="px-4 pt-7" aria-labelledby="cs-programs">
        <p id="cs-programs" className="text-[13px] font-bold uppercase tracking-[0.14em] text-ab-ink">Programs</p>
        <div className="mt-3 flex flex-col overflow-hidden rounded-2xl border border-ab-line">
          {[[Waves, "Channel creator", "Paid Academy channels"], [Landmark, "Community builder", "Paid communities and subscriptions"], [Wallet, "Revenue share", "Earnings and payouts"]].map(([I, t, s]) => {
            const Icon = I as typeof Waves;
            return (
              <div key={t as string} className="flex items-center gap-3 border-b border-ab-line px-4 py-3.5 last:border-0">
                <Icon className="h-6 w-6 shrink-0 text-ab-text" strokeWidth={1.75} />
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold text-ab-text">{t as string}</span><span className="block text-[13px] text-ab-muted">{s as string}</span></span>
                <span className="shrink-0 rounded-full bg-ab-surf2 px-2.5 py-1 text-[12px] font-semibold text-ab-text2">Not available yet</span>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[12px] text-ab-muted">Creator payouts need a payment provider, which isn&apos;t connected. Nothing here pays out or charges.</p>
      </section>
    </main>
  );
}
