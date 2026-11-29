"use client";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { BriefcaseBusiness, ChevronLeft, LifeBuoy } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { CenterSpinner } from "@/components/ui/Spinner";
import { getBusiness, ROLES, type BusinessCtx } from "./api";
import { Banner, btnGhost, btnPrimary, ErrorBlock, Pill, useAsync } from "./ui";

type Ctx = { ctx: BusinessCtx; id: string; base: string; reload: () => Promise<void> };
const BizCtx = createContext<Ctx | null>(null);
export function useBusiness(): Ctx {
  const v = useContext(BizCtx);
  if (!v) throw new Error("useBusiness must be used inside <BusinessShell>");
  return v;
}

// Chart tokens (same validated pair the admin console uses: accent in dark, accessible ink in light).
const VIZ_CSS = `
.ab-biz { --viz-mark: var(--ab-accent); --viz-grid: var(--ab-line); }
html[data-theme="light"] .ab-biz { --viz-mark: var(--ab-ink); }
@media print { .ab-biz-chrome, aside, header.sticky, nav[aria-label="Primary"], nav[aria-label="Tabs"] { display: none !important; } .ab-biz { border: 0 !important; max-width: none !important; } body { background: #fff !important; } }
`;

export function BusinessFrame({ children, title = "Business", right, nav }: { children: ReactNode; title?: string; right?: ReactNode; nav?: ReactNode }) {
  return (
    <main className="ab-biz min-h-screen w-full min-w-0 border-ab-line md:border-x xl:max-w-[1180px]">
      <style>{VIZ_CSS}</style>
      <div className="ab-biz-chrome sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/80 backdrop-blur-xl md:top-0">
        <div className="flex min-h-[53px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
          <BriefcaseBusiness className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={2} aria-hidden />
          <h1 className="min-w-0 truncate text-[20px] font-bold leading-6 text-ab-text">{title}</h1>
          {right ? <div className="ml-auto flex flex-wrap items-center gap-1.5">{right}</div> : null}
        </div>
        {nav}
      </div>
      <div className="px-4 pb-24 pt-5">{children}</div>
    </main>
  );
}

export function SignedOut() {
  return (
    <BusinessFrame>
      <div className="mx-auto max-w-[460px] py-12 text-center">
        <p className="text-[23px] font-extrabold leading-7 text-ab-text">Advertise on Alienbook</p>
        <p className="mt-2 text-[15px] leading-5 text-ab-muted">Sign in to open a business account, build campaigns and reach beings by lineage, community and interest.</p>
        <Link href="/auth?next=/business" className={`${btnPrimary} mt-6`}>Sign in</Link>
      </div>
    </BusinessFrame>
  );
}

export function BusinessShell({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname() || "";
  const { user, loading } = useAuth();
  const q = useAsync(() => (user ? getBusiness(id) : Promise.resolve(null)), [id, user?.id]);
  if (loading || (q.loading && !q.data)) return <BusinessFrame><CenterSpinner /></BusinessFrame>;
  if (!user) return <SignedOut />;
  if (q.error || !q.data) {
    return (
      <BusinessFrame>
        <ErrorBlock error={q.error ?? { message: "Business not found." }} onRetry={() => void q.reload()} />
        <Link href="/business" className={`${btnGhost} mt-4`}><ChevronLeft className="h-4 w-4" />Your businesses</Link>
      </BusinessFrame>
    );
  }
  const ctx = q.data; const base = `/business/${id}`;
  const tabs = [
    { href: base, label: "Overview", show: true },
    { href: `${base}/campaigns`, label: "Campaigns", show: true },
    { href: `${base}/audiences`, label: "Audiences", show: true },
    { href: `${base}/billing`, label: "Billing", show: ctx.caps.billing_view },
    { href: `${base}/team`, label: "Team", show: true },
  ].filter((t) => t.show);
  const isOn = (href: string) => (href === base ? pathname === base : pathname === href || pathname.startsWith(href + "/"));
  const supportHref = `/support?topic=ads&business=${id}`;
  const b = ctx.business;
  return (
    <BusinessFrame title={b.name}
      right={<><Pill tone="accent">{ROLES.find((r) => r.key === ctx.role)?.label ?? ctx.role}</Pill><Link href="/business" className="rounded-full px-2 py-1 text-[13px] font-bold text-ab-ink hover:underline">Switch</Link></>}
      nav={
        <nav aria-label="Business sections" className="ab-noscroll flex overflow-x-auto px-1">
          {tabs.map((t) => {
            const on = isOn(t.href);
            return (
              <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
                className={`relative flex h-[44px] shrink-0 items-center px-3 text-[15px] transition-colors hover:bg-ab-text/[0.06] ${on ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`}>
                {t.label}{on ? <span className="absolute inset-x-3 bottom-0 h-1 rounded-full bg-ab-accent" /> : null}
              </Link>
            );
          })}
          <Link href={supportHref} className="ml-auto flex h-[44px] shrink-0 items-center gap-1.5 px-3 text-[15px] font-medium text-ab-muted transition-colors hover:bg-ab-text/[0.06]"><LifeBuoy className="h-4 w-4" aria-hidden />Support</Link>
        </nav>
      }>
      <div className="ab-biz-chrome space-y-2 empty:hidden [&:not(:empty)]:mb-5">
        {b.status !== "active" ? (
          <Banner tone="danger" title={`This business is ${b.status}`} action={<Link href={supportHref} className={btnGhost}>Contact support</Link>}>
            {b.status_reason ?? "Delivery is stopped and changes are disabled."} Results, billing and invoices stay available.
          </Banner>
        ) : null}
        {!ctx.ads_live ? (
          <Banner title="Sponsored delivery is switched off on Alienbook right now">
            You can build campaigns and have them reviewed. Nothing is shown to beings and nothing is charged until delivery is switched on.
          </Banner>
        ) : null}
        {b.status === "active" && !ctx.has_funds && ctx.counts.on > 0 ? (
          <Banner tone="warn" title="No funds — campaigns are not delivering" action={ctx.caps.billing_view ? <Link href={`${base}/billing`} className={btnGhost}>Open billing</Link> : undefined}>
            The prepaid balance is used up.{ctx.caps.billing_view ? "" : " Ask an owner, admin or finance member of this business."}
          </Banner>
        ) : null}
      </div>
      <BizCtx.Provider value={{ ctx, id, base, reload: q.reload }}>{children}</BizCtx.Provider>
    </BusinessFrame>
  );
}
