"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { CenterSpinner } from "@/components/ui/Spinner";
import { adminSession, type AdminError } from "./api";
import { MfaGate } from "./MfaGate";
import { ErrorBlock, Pill, RoleBadge } from "./ui";
import type { AdminPermissions, AdminSession } from "./types";

type Ctx = { session: AdminSession; can: (p: keyof AdminPermissions) => boolean; refresh: () => Promise<void> };
const AdminCtx = createContext<Ctx | null>(null);
export function useAdmin(): Ctx {
  const v = useContext(AdminCtx);
  if (!v) throw new Error("useAdmin must be used inside <AdminShell>");
  return v;
}

const NAV: { href: string; label: string; perm: keyof AdminPermissions }[] = [
  { href: "/admin", label: "Dashboard", perm: "dashboard" },
  { href: "/admin/users", label: "Users", perm: "users" },
  { href: "/admin/content", label: "Content", perm: "content" },
  { href: "/admin/reports", label: "Reports", perm: "reports" },
  { href: "/admin/communities", label: "Communities", perm: "communities" },
  { href: "/admin/automation", label: "Demo & automation", perm: "automation" },
  { href: "/admin/settings", label: "Settings", perm: "settings" },
  { href: "/admin/audit", label: "Audit log", perm: "audit" },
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
  const nav = NAV.filter((n) => can(n.perm));
  const isOn = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(href + "/"));

  return (
    <main className="ab-admin min-h-screen w-full min-w-0 border-ab-line md:border-x xl:max-w-[1180px]">
      <style>{VIZ_CSS}</style>
      <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/80 backdrop-blur-xl md:top-0">
        <div className="flex min-h-[53px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
          <ShieldCheck className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={2} aria-hidden />
          <h1 className="text-[20px] font-bold leading-6 text-ab-text">Admin</h1>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {s.roles.map((r) => <RoleBadge key={r} role={r} />)}
            <Pill tone={s.aal === "aal2" ? "accent" : "muted"} title={s.mfa_required ? "Staff MFA is required" : "Staff MFA is not required"}>{s.aal === "aal2" ? "MFA verified" : "MFA not verified"}</Pill>
          </div>
        </div>
        {state.kind === "ok" ? (
          <nav aria-label="Admin sections" className="ab-noscroll flex overflow-x-auto px-1">
            {nav.map((n) => {
              const on = isOn(n.href);
              return (
                <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                  className={`relative flex h-[46px] shrink-0 items-center px-3 text-[15px] transition-colors hover:bg-ab-text/[0.06] ${on ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`}>
                  {n.label}
                  {on ? <span className="absolute inset-x-3 bottom-0 h-1 rounded-full bg-ab-accent" /> : null}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>
      {state.kind === "mfa" ? (
        <MfaGate session={s} onVerified={load} />
      ) : (
        <AdminCtx.Provider value={{ session: s, can, refresh: load }}>
          <div className="px-4 pb-24 pt-5">{children}</div>
        </AdminCtx.Provider>
      )}
    </main>
  );
}
