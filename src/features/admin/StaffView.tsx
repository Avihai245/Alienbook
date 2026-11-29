"use client";
import Link from "next/link";
import { useState } from "react";
import { Check, Minus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/toast";
import { useAdmin } from "./AdminShell";
import { adminLookup, approveStaffFactors, listStaff, setRole } from "./api";
import { Card, Empty, ErrorBlock, Field, Loading, NoAccess, Pill, ReasonDialog, RoleBadge, Section, Who, ago, btnGhost, btnPrimary, fmtDateTime, inputCls, roleLabel, useAsync } from "./ui";
import type { StaffMember, StaffRole } from "./types";

const ROLES: StaffRole[] = ["super_admin", "admin", "moderator", "support", "analyst"];

// Mirrors what the database enforces (admin_session permissions + each RPC's role list). "read" = can see, cannot change.
const MATRIX: { area: string; cells: Record<StaffRole, "yes" | "read" | "no"> ; note?: string }[] = [
  { area: "Overview and Health (attention, faults)", cells: { super_admin: "yes", admin: "yes", moderator: "yes", support: "yes", analyst: "yes" }, note: "Analysts see counts without account names." },
  { area: "Users: list and detail, notes", cells: { super_admin: "yes", admin: "yes", moderator: "yes", support: "yes", analyst: "no" } },
  { area: "Reveal email (audited)", cells: { super_admin: "yes", admin: "yes", moderator: "no", support: "yes", analyst: "no" } },
  { area: "Suspend, restore, reduce reach", cells: { super_admin: "yes", admin: "yes", moderator: "yes", support: "read", analyst: "no" } },
  { area: "Ban, unban", cells: { super_admin: "yes", admin: "yes", moderator: "no", support: "no", analyst: "no" } },
  { area: "Content: hide, remove, restore, pin", cells: { super_admin: "yes", admin: "yes", moderator: "yes", support: "read", analyst: "no" } },
  { area: "Reports and appeals: assign, resolve, decide", cells: { super_admin: "yes", admin: "yes", moderator: "yes", support: "read", analyst: "no" } },
  { area: "Communities: suspend / archive, transfer", cells: { super_admin: "yes", admin: "yes", moderator: "yes", support: "read", analyst: "no" }, note: "Moderators suspend; archive and transfer need admin." },
  { area: "Support desk", cells: { super_admin: "yes", admin: "yes", moderator: "yes", support: "yes", analyst: "no" }, note: "Moderators handle safety and content tickets." },
  { area: "Advertisers and campaign review", cells: { super_admin: "yes", admin: "yes", moderator: "yes", support: "no", analyst: "no" }, note: "Moderators review campaigns." },
  { area: "Revenue", cells: { super_admin: "yes", admin: "yes", moderator: "no", support: "no", analyst: "read" } },
  { area: "Growth and engagement", cells: { super_admin: "yes", admin: "yes", moderator: "no", support: "no", analyst: "read" } },
  { area: "Exposure model: parameters, recompute, feed preview", cells: { super_admin: "yes", admin: "yes", moderator: "no", support: "no", analyst: "read" }, note: "Analysts read parameters and health; no preview." },
  { area: "Demo and automation statistics", cells: { super_admin: "yes", admin: "yes", moderator: "no", support: "no", analyst: "read" } },
  { area: "Settings and feature flags", cells: { super_admin: "yes", admin: "yes", moderator: "no", support: "no", analyst: "no" }, note: "security.* settings: super admin only." },
  { area: "Staff list", cells: { super_admin: "yes", admin: "read", moderator: "no", support: "no", analyst: "no" } },
  { area: "Roles, authenticator approval, delete account", cells: { super_admin: "yes", admin: "no", moderator: "no", support: "no", analyst: "no" } },
  { area: "Audit log (CSV export: super admin)", cells: { super_admin: "yes", admin: "read", moderator: "no", support: "no", analyst: "no" } },
  { area: "Private messages", cells: { super_admin: "no", admin: "no", moderator: "no", support: "no", analyst: "no" }, note: "End-to-end encrypted. No role can read them." },
];

export function StaffView() {
  const { can } = useAdmin();
  const allowed = can("staff");
  const manage = can("roles");
  const { data, error, reload } = useAsync(() => (allowed ? listStaff() : Promise.resolve(null)), [allowed]);
  const [approve, setApprove] = useState<StaffMember | null>(null);
  const [roles, setRoles] = useState<{ id: string; handle: string; roles: StaffRole[] } | null>(null);
  const [handle, setHandle] = useState("");
  const [finding, setFinding] = useState(false);
  if (!allowed) return <NoAccess what="the staff list" />;
  const pending = data?.items.filter((m) => m.factors_pending > 0) ?? [];

  const find = async () => {
    const h = handle.trim(); if (!h) return;
    setFinding(true);
    try {
      const r = await adminLookup(h);
      if (r.kind !== "user") { toast.error("No being with that handle", "Enter the exact @handle."); return; }
      const existing = data?.items.find((m) => m.being.id === r.id);
      setRoles({ id: r.id, handle: r.handle, roles: existing?.roles ?? [] }); setHandle("");
    } catch (e) { toast.error("Couldn't look that up", (e as { message?: string })?.message); }
    finally { setFinding(false); }
  };

  return (
    <div>
      {error ? <ErrorBlock error={error} onRetry={reload} /> : !data ? <Loading rows={4} /> : (
        <>
          {pending.length ? (
            <Section title="Authenticators waiting for approval" id="st-pending"
              sub="A staff member verified a new authenticator after getting their role. Until another super admin approves it, the database refuses all their staff requests. Confirm with them directly (not by email or chat alone) that they enrolled a new device.">
              <ul className="space-y-2">
                {pending.map((m) => (
                  <Card as="li" key={m.being.id} className="flex flex-col gap-3 border-ab-danger/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <Who p={m.being} />
                      <p className="mt-1.5 text-[13px] text-ab-muted">{m.factors_pending} new authenticator{m.factors_pending > 1 ? "s" : ""} · verified {ago(m.pending_since)} · {m.roles.map(roleLabel).join(", ")}</p>
                    </div>
                    {manage && !m.is_self ? <button className={btnPrimary} onClick={() => setApprove(m)}>Review and approve</button>
                      : <span className="text-[13px] text-ab-muted">{m.is_self ? "Another super admin must approve yours." : "A super admin approves this."}</span>}
                  </Card>
                ))}
              </ul>
            </Section>
          ) : null}

          <Section title="Staff" id="st-list" sub={data.mfa_required ? "Two-factor is required: staff tools answer only to sessions verified with an approved authenticator." : "Two-factor is currently NOT required for staff (security.require_staff_mfa is off)."}>
            {data.items.length === 0 ? <Empty title="No staff members" /> : (
              <ul className="space-y-2">
                {data.items.map((m) => (
                  <Card as="li" key={m.being.id} className="p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <Who p={m.being} />
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {m.roles.map((r) => <RoleBadge key={r} role={r} />)}
                          {m.legacy_admin ? <Pill title="profiles.is_admin (legacy flag) counts as admin">legacy admin flag</Pill> : null}
                          {m.is_self ? <Pill>you</Pill> : null}
                          <Pill tone={m.factors_pending ? "danger" : m.factors_ok ? "accent" : "warn"}>
                            {m.factors_pending ? "Authenticator waiting for approval" : m.factors_ok ? "Authenticator approved" : "No authenticator yet"}
                          </Pill>
                        </div>
                        <p className="mt-1.5 text-[12px] text-ab-muted">Last sign-in {m.last_sign_in_at ? fmtDateTime(m.last_sign_in_at) : "never"}</p>
                      </div>
                      {manage ? <button className={btnGhost} onClick={() => setRoles({ id: m.being.id, handle: m.being.handle, roles: m.roles })}>Change roles</button> : null}
                    </div>
                  </Card>
                ))}
              </ul>
            )}
            {manage ? (
              <form className="mt-4 flex max-w-[520px] flex-col gap-2 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); void find(); }}>
                <div className="flex-1"><Field label="Add a staff member"><input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@handle" autoComplete="off" spellCheck={false} className={inputCls} /></Field></div>
                <button disabled={finding || !handle.trim()} className={`${btnGhost} h-10`}>{finding ? "Looking up…" : "Choose roles"}</button>
              </form>
            ) : <p className="mt-3 text-[12px] text-ab-muted">Only a super admin can grant or revoke roles and approve authenticators.</p>}
          </Section>
        </>
      )}

      <Section title="What each role can do" id="st-matrix" sub="Enforced by the database on every request. The console only hides what a role cannot use.">
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <caption className="sr-only">Role permissions</caption>
            <thead><tr className="border-b border-ab-line text-[12px] text-ab-muted"><th scope="col" className="px-3 py-2 font-semibold">Area</th>{ROLES.map((r) => <th key={r} scope="col" className="px-2 py-2 text-center font-semibold">{roleLabel(r)}</th>)}</tr></thead>
            <tbody>
              {MATRIX.map((row) => (
                <tr key={row.area} className="border-b border-ab-line last:border-0">
                  <th scope="row" className="px-3 py-2 font-semibold text-ab-text">{row.area}{row.note ? <span className="block text-[12px] font-normal text-ab-muted">{row.note}</span> : null}</th>
                  {ROLES.map((r) => {
                    const c = row.cells[r];
                    return (
                      <td key={r} className="px-2 py-2 text-center">
                        {c === "yes" ? <Check className="mx-auto h-4 w-4 text-ab-ink" strokeWidth={2.5} aria-label="Yes" /> : c === "read" ? <span className="text-[12px] font-semibold text-ab-text">read</span> : <Minus className="mx-auto h-4 w-4 text-ab-muted" aria-label="No" />}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        {can("audit") ? <p className="mt-3 text-[13px] text-ab-muted">Role changes and approvals are in the <Link href="/admin/audit" prefetch={false} className="font-bold text-ab-ink hover:underline">audit log</Link> (actions role_grant, role_revoke, staff_factor_approve).</p> : null}
      </Section>

      {approve ? (
        <ReasonDialog open onClose={() => setApprove(null)} title={`Approve authenticator of @${approve.being.handle}`} confirmLabel="Approve" hideReason confirmText={approve.being.handle}
          body={<>Approving lets <b className="text-ab-text">@{approve.being.handle}</b> ({approve.roles.map(roleLabel).join(", ")}) use staff tools with the authenticator verified {ago(approve.pending_since)}. If they did not enroll a new device themselves, do not approve — their password may be compromised: revoke their roles instead.</>}
          onConfirm={async () => { const r = await approveStaffFactors(approve.being.id); toast("Authenticator approved", `${r.approved} factor${r.approved === 1 ? "" : "s"} for @${approve.being.handle}`); await reload(); }} />
      ) : null}
      {roles ? <RolesDialog target={roles} onClose={() => setRoles(null)} onChanged={(r) => { setRoles({ ...roles, roles: r }); void reload(); }} /> : null}
    </div>
  );
}

function RolesDialog({ target, onClose, onChanged }: { target: { id: string; handle: string; roles: StaffRole[] }; onClose: () => void; onChanged: (roles: StaffRole[]) => void }) {
  const [busy, setBusy] = useState<StaffRole | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const toggle = async (r: StaffRole, grant: boolean) => {
    setBusy(r); setErr(null);
    try { const res = await setRole(target.id, r, grant); toast(grant ? `Granted ${roleLabel(r)}` : `Revoked ${roleLabel(r)}`, `@${target.handle}`); onChanged(res.roles); }
    catch (e) { setErr((e as { message?: string })?.message ?? "Couldn't change the role."); }
    finally { setBusy(null); }
  };
  return (
    <Modal open onClose={onClose} title={`Roles of @${target.handle}`} width={480} footer={<div className="flex justify-end"><button className={btnGhost} onClick={onClose}>Done</button></div>}>
      <div className="px-4 pb-4">
        <p className="text-[13px] leading-5 text-ab-muted">Each change takes effect immediately and is audited. A new staff member must set up an authenticator before the tools answer; one enrolled before the first role is approved automatically.</p>
        <ul className="mt-3 divide-y divide-ab-line rounded-xl border border-ab-line">
          {ROLES.map((r) => {
            const has = target.roles.includes(r);
            return (
              <li key={r} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <span className="text-[14px] font-bold text-ab-text">{roleLabel(r)}{has ? <span className="ml-2 text-[12px] font-normal text-ab-muted">granted</span> : null}</span>
                <button disabled={busy !== null} onClick={() => void toggle(r, !has)} className={has ? btnGhost : btnPrimary}>{busy === r ? "Saving…" : has ? "Revoke" : "Grant"}</button>
              </li>
            );
          })}
        </ul>
        {err ? <p role="alert" className="mt-3 text-[13px] leading-5 text-ab-danger">{err}</p> : null}
        <p className="mt-3 text-[12px] text-ab-muted"><Link href={`/admin/users/${target.id}`} prefetch={false} className="font-bold text-ab-ink hover:underline">Open this being&apos;s page</Link></p>
      </div>
    </Modal>
  );
}
