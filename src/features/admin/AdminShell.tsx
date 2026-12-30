"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Search, ShieldCheck } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { CenterSpinner } from "@/components/ui/Spinner";
import { adminLookup, adminSession, adsStats, supportStats, type AdminError } from "./api";
import { MfaGate } from "./MfaGate";
import { ErrorBlock, Pill, RoleBadge } from "./ui";
import { Spinner } from "@/components/ui/Spinner";
import type { AdminPermissions, AdminSession, AdsStats, SupportStats } from "./types";

/** Aggregates of the Support and Ads workstreams: undefined = still loading, null = not available (RPC missing or not for this role).
 * `live` says whether that workstream's backend is deployed at all (its pages are linked once it is). */
export type Extras = { support: SupportStats | null | undefined; ads: AdsStats | null | undefined; live: { support: boolean; ads: boolean } };
type Ctx = { session: AdminSession; can: (p: keyof AdminPermissions) => boolean; refresh: () => Promise<void>; extras: Extras };
const AdminCtx = createContext<Ctx | null>(null);
export function useAdmin(): Ctx {
  const v = useContext(AdminCtx);
  if (!v) throw new Error("useAdmin must be used inside <AdminShell>");
  return v;
}

type NavItem = { href: string; label: string; perm: keyof AdminPermissions; needs?: "support" | "ads" };
type NavGroup = { key: string; label: string; items: NavItem[] };
// One place per job. `needs` marks pages another workstream owns: they appear once its backend answers.
export const NAV: NavGroup[] = [
  { key: "overview", label: "Overview", items: [{ href: "/admin", label: "Overview", perm: "dashboard" }] },
  { key: "waitlist", label: "Waitlist", items: [{ href: "/admin/waitlist", label: "Waitlist", perm: "settings" }] },
  { key: "people", label: "People", items: [
    { href: "/admin/users", label: "Users", perm: "users" },
    { href: "/admin/restrictions", label: "Restrictions", perm: "restrictions" },
  ] },
  { key: "safety", label: "Content & Safety", items: [
    { href: "/admin/reports", label: "Reports & appeals", perm: "reports" },
    { href: "/admin/content", label: "Content", perm: "content" },
    { href: "/admin/communities", label: "Communities", perm: "communities" },
  ] },
  { key: "support", label: "Support", items: [{ href: "/admin/support", label: "Support desk", perm: "support", needs: "support" }] },
  { key: "ads", label: "Advertising", items: [
    { href: "/admin/ads", label: "Advertisers & campaigns", perm: "ads", needs: "ads" },
    { href: "/admin/revenue", label: "Revenue", perm: "revenue", needs: "ads" },
  ] },
  { key: "growth", label: "Growth", items: [
    { href: "/admin/growth", label: "Growth & engagement", perm: "growth" },
    { href: "/admin/ranking", label: "Exposure model", perm: "ranking" },
  ] },
  { key: "system", label: "System", items: [
    { href: "/admin/health", label: "Health", perm: "health" },
    { href: "/admin/automation", label: "Demo & automation", perm: "automation" },
    { href: "/admin/settings", label: "Settings", perm: "settings" },
    { href: "/admin/staff", label: "Staff", perm: "staff" },
    { href: "/admin/audit", label: "Audit log", perm: "audit" },
  ] },
];

// Chart tokens per theme (validated: categorical slots 1–3 of the reference palette; the single
// series uses the brand accent in dark mode and the accessible ink in light mode).
const VIZ_CSS = `
.ab-admin { --viz-mark: var(--ab-accent); --viz-real: #338ced; --viz-test: #e76624; --viz-demo: #00a888; --viz-grid: var(--ab-line); }
html[data-theme="light"] .ab-admin { --viz-mark: var(--ab-ink); --viz-real: #257de0; --viz-test: #f47230; --viz-demo: #00b894; }
`;

/** Same copy as the app's 404 so the console's existence isn't revealed to non-staff. */
function NotFoundLike() {
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <div className="mx-auto max-w-[380px] px-6 py-20">
        <p className="text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">This page doesn&apos;t exist</p>
        <p className="mt-2 text-[15px] leading-5 text-ab-muted">Try searching for something else.</p>
        <Link href="/explore" className="mt-7 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">Search</Link>
      </div>
    </main>
  );
}

type State = { kind: "loading" } | { kind: "denied" } | { kind: "error"; error: unknown } | { kind: "mfa"; s: AdminSession } | { kind: "ok"; s: AdminSession };

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/admin";
  const { user, loading, session: auth, profile, isStaff } = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });
  const ready = useRef(false);
  const token = auth?.access_token ?? null;
  const [extras, setExtras] = useState<Extras>({ support: undefined, ads: undefined, live: { support: false, ads: false } });
  const okPerms = state.kind === "ok" ? state.s.permissions : null;
  const wantSupport = !!okPerms, wantAds = !!okPerms && (okPerms.ads || okPerms.revenue);
  useEffect(() => {
    if (!wantSupport) return;
    let on = true;
    void supportStats().then((v) => { if (on) setExtras((x) => ({ ...x, support: v.data, live: { ...x.live, support: v.deployed } })); });
    if (wantAds) void adsStats().then((v) => { if (on) setExtras((x) => ({ ...x, ads: v.data, live: { ...x.live, ads: v.deployed } })); });
    else setExtras((x) => ({ ...x, ads: null }));
    return () => { on = false; };
  }, [wantSupport, wantAds]);

  const load = useCallback(async () => {
    try {
      const s = await adminSession();
      ready.current = true;
      setState(s.mfa_required && !s.mfa_ok ? { kind: "mfa", s } : { kind: "ok", s });
    } catch (e) {
      const err = e as AdminError;
      setState(err.denied || err.code === "forbidden" || err.code === "auth" ? { kind: "denied" } : { kind: "error", error: e });
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) { setState({ kind: "denied" }); return; }
    // A loaded profile without staff roles can skip the round trip (the database would refuse anyway).
    if (profile && !isStaff) { setState({ kind: "denied" }); return; }
    if (!ready.current) setState({ kind: "loading" });
    void load();            // re-checked whenever the access token changes (sign-in, MFA verify, refresh)
  }, [loading, user, token, load, profile, isStaff]);

  if (state.kind === "loading") return <main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>;
  if (state.kind === "denied") return <NotFoundLike />;
  if (state.kind === "error") return <main className="min-h-screen border-ab-line px-4 py-10 md:border-x"><ErrorBlock error={state.error} onRetry={() => void load()} /></main>;

  const s = state.s;
  const can = (p: keyof AdminPermissions) => !!s.permissions[p];
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter((n) => can(n.perm) && (!n.needs || extras.live[n.needs])) })).filter((g) => g.items.length > 0);
  const isOn = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(href + "/"));
  const current = groups.find((g) => g.items.some((n) => isOn(n.href)));

  return (
    <main data-admin-shell className="ab-admin min-h-screen w-full min-w-0 border-ab-line md:border-x xl:max-w-[1180px]">
      <style>{VIZ_CSS}</style>
      <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/80 backdrop-blur-xl md:top-0">
        <div className="flex min-h-[53px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
          <ShieldCheck className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={2} aria-hidden />
          <h1 className="text-[20px] font-bold leading-6 text-ab-text">Admin</h1>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {s.roles.map((r) => <RoleBadge key={r} role={r} />)}
            <Pill tone={s.aal === "aal2" ? "accent" : "muted"} title={s.mfa_required ? "Staff MFA is required" : "Staff MFA is not required"}>{s.aal === "aal2" ? "MFA verified" : "MFA not verified"}</Pill>
          </div>
          {state.kind === "ok" && can("users") ? <Jump /> : null}
        </div>
        {state.kind === "ok" ? (
          <>
            <nav aria-label="Admin areas" className="ab-noscroll flex overflow-x-auto px-1">
              {groups.map((g) => {
                const on = g === current;
                return (
                  <Link key={g.key} href={g.items[0].href} prefetch={false} aria-current={on ? (g.items.length === 1 ? "page" : "true") : undefined}
                    className={`relative flex h-[44px] shrink-0 items-center px-3 text-[15px] transition-colors hover:bg-ab-text/[0.06] ${on ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`}>
                    {g.label}
                    {on ? <span className="absolute inset-x-3 bottom-0 h-1 rounded-full bg-ab-accent" /> : null}
                  </Link>
                );
              })}
            </nav>
            {current && current.items.length > 1 ? (
              <nav aria-label={`${current.label} pages`} className="ab-noscroll flex gap-1.5 overflow-x-auto border-t border-ab-line px-3 py-2">
                {current.items.map((n) => {
                  const on = isOn(n.href);
                  return (
                    <Link key={n.href} href={n.href} prefetch={false} aria-current={on ? "page" : undefined}
                      className={`inline-flex h-8 shrink-0 items-center rounded-full px-3.5 text-[13px] font-bold transition-colors ${on ? "bg-ab-text text-ab-bg" : "text-ab-text hover:bg-ab-text/[0.08]"}`}>
                      {n.label}
                    </Link>
                  );
                })}
              </nav>
            ) : null}
          </>
        ) : null}
      </div>
      {state.kind === "mfa" ? (
        <MfaGate session={s} onVerified={load} />
      ) : (
        <AdminCtx.Provider value={{ session: s, can, refresh: load, extras }}>
          <div className="px-4 pb-24 pt-5">{children}</div>
        </AdminCtx.Provider>
      )}
    </main>
  );
}

/** Global jump: @handle, being id or transmission id → the place where staff act on it. */
function Jump() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form role="search" className="order-last flex w-full items-center gap-2 sm:order-none sm:w-[300px]" onSubmit={async (e) => {
      e.preventDefault();
      const v = q.trim(); if (!v || busy) return;
      setBusy(true);
      try {
        const r = await adminLookup(v);
        if (r.kind === "user") { setQ(""); router.push(`/admin/users/${r.id}`); }
        else if (r.kind === "post") { setQ(""); router.push(`/admin/content?id=${r.id}`); }
        else toast.error("Nothing found", "Enter an exact @handle, a being id or a transmission id.");
      } catch (x) { toast.error("Couldn't look that up", (x as { message?: string })?.message); }
      finally { setBusy(false); }
    }}>
      <label htmlFor="admin-jump" className="sr-only">Jump to a being or transmission</label>
      <div className="relative min-w-0 flex-1">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ab-muted" strokeWidth={2} />
        <input id="admin-jump" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jump to @handle or id" autoComplete="off" spellCheck={false}
          className="h-9 w-full rounded-full border border-ab-line2 bg-transparent pl-9 pr-3 text-[14px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none" />
      </div>
      <button disabled={busy || !q.trim()} className="inline-flex h-9 shrink-0 items-center rounded-full border border-ab-line2 px-3.5 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-50">{busy ? <Spinner size={5} label="Looking up" /> : "Go"}</button>
    </form>
  );
}
