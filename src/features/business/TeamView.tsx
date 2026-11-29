"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { UserPlus } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { getTeam, invite, removeMember, revokeInvitation, ROLES, setMemberRole, type Mini, type Role } from "./api";
import { useBusiness } from "./BusinessShell";
import { btnGhost, btnPrimary, Card, ErrorBlock, errText, Field, fmtDay, inputCls, Loading, Pill, Section, selectCls, useAsync } from "./ui";

function Being({ p }: { p: Mini | null }) {
  if (!p) return <span className="text-[14px] text-ab-muted">Deleted account</span>;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p as any} /></span>
      <span className="min-w-0"><span className="block truncate text-[15px] font-bold leading-5 text-ab-text">{p.display_name}</span><span className="block truncate text-[13px] leading-4 text-ab-muted">@{p.handle}</span></span>
    </span>
  );
}

export function TeamView() {
  const { ctx, id, reload } = useBusiness();
  const { user } = useAuth();
  const router = useRouter();
  const q = useAsync(() => getTeam(id), [id]);
  const [handle, setHandle] = useState(""), [role, setRole] = useState<Role>("advertiser");
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const [remove, setRemove] = useState<{ user: Mini; self: boolean } | null>(null);
  const canTeam = ctx.caps.team && ctx.business.status === "active";
  const grantable = ROLES.filter((r) => ctx.role === "owner" || r.key !== "owner");
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); toast(ok); await q.reload(); } catch (e) { toast("That didn't work", errText(e), "error"); } finally { setBusy(false); } };
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await invite(id, handle.trim(), role); toast("Invitation sent"); setHandle(""); await q.reload(); } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  return (
    <>
      <Section title="Team" sub="People who can work in this business. Access ends the moment someone is removed.">
        {q.error ? <ErrorBlock error={q.error} onRetry={() => void q.reload()} /> : !q.data ? <Loading /> : (
          <ul className="overflow-hidden rounded-2xl border border-ab-line">
            {q.data.members.map((m, i) => {
              const self = m.user?.id === user?.id;
              const editable = canTeam && !!m.user && !self && (ctx.role === "owner" || m.role !== "owner");
              return (
                <li key={m.user?.id ?? i} className={`flex flex-wrap items-center gap-3 bg-ab-surf px-4 py-3 ${i ? "border-t border-ab-line" : ""}`}>
                  <span className="min-w-0 flex-1 basis-[200px]"><Being p={m.user} /></span>
                  {editable ? (
                    <><label className="sr-only" htmlFor={`role-${m.user!.id}`}>Role of @{m.user!.handle}</label>
                      <select id={`role-${m.user!.id}`} className={selectCls} value={m.role} disabled={busy} onChange={(e) => run(() => setMemberRole(id, m.user!.id, e.target.value as Role), "Role updated")}>{grantable.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select></>
                  ) : <Pill tone={m.role === "owner" ? "accent" : "muted"}>{ROLES.find((r) => r.key === m.role)?.label}{self ? " · you" : ""}</Pill>}
                  {m.user && (editable || self) ? <button className={btnGhost} disabled={busy} onClick={() => setRemove({ user: m.user!, self })}>{self ? "Leave" : "Remove"}</button> : null}
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {canTeam ? (
        <Section title="Invite a being" sub="They get a notification and choose to accept or decline.">
          <Card className="p-4">
            <form onSubmit={send} className="grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end">
              <Field label="Handle"><input required value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@handle" className={inputCls} autoCapitalize="none" autoComplete="off" /></Field>
              <Field label="Role"><select value={role} onChange={(e) => setRole(e.target.value as Role)} className={`${selectCls} w-full`}>{grantable.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select></Field>
              <button className={btnPrimary} disabled={busy || !handle.trim()}><UserPlus className="h-4 w-4" />Send invitation</button>
            </form>
            {err ? <p role="alert" className="mt-2 text-[13px] text-ab-danger">{err}</p> : null}
          </Card>
          {q.data && q.data.invitations.length > 0 ? (
            <ul className="mt-3 overflow-hidden rounded-2xl border border-ab-line" aria-label="Pending invitations">
              {q.data.invitations.map((i, n) => (
                <li key={i.id} className={`flex flex-wrap items-center gap-3 bg-ab-surf px-4 py-3 ${n ? "border-t border-ab-line" : ""}`}>
                  <span className="min-w-0 flex-1 basis-[200px]"><Being p={i.user} /></span>
                  <span className="text-[13px] text-ab-muted">Invited as {ROLES.find((r) => r.key === i.role)?.label} · {fmtDay(i.created_at)}</span>
                  <button className={btnGhost} disabled={busy} onClick={() => run(() => revokeInvitation(i.id), "Invitation withdrawn")}>Withdraw</button>
                </li>
              ))}
            </ul>
          ) : null}
        </Section>
      ) : null}

      <Section title="What each role can do">
        <div className="overflow-x-auto rounded-2xl border border-ab-line">
          <table className="w-full min-w-[560px] text-left text-[13px]">
            <caption className="sr-only">Role permissions</caption>
            <thead className="bg-ab-surf text-[12px] font-semibold text-ab-muted"><tr><th scope="col" className="px-4 py-2.5">Permission</th>{ROLES.map((r) => <th key={r.key} scope="col" className="px-2 py-2.5 text-center">{r.label}</th>)}</tr></thead>
            <tbody>
              {([["View campaigns and results", "11111"], ["Create and manage campaigns, ads, audiences", "11100"], ["See balance, ledger and invoices", "11001"], ["Edit billing details and spend cap", "11001"],
                ["Invite, remove and change roles", "11000"], ["Rename the business", "11000"], ["Add or remove owners", "10000"]] as [string, string][]).map(([label, bits]) => (
                <tr key={label} className="border-t border-ab-line"><th scope="row" className="px-4 py-2.5 font-medium text-ab-text">{label}</th>
                  {bits.split("").map((b, i) => <td key={i} className="px-2 py-2.5 text-center text-ab-text">{b === "1" ? <span aria-label="Yes">✓</span> : <span aria-label="No" className="text-ab-muted">–</span>}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <ConfirmDialog open={!!remove} onClose={() => setRemove(null)} danger title={remove?.self ? "Leave this business?" : `Remove @${remove?.user.handle}?`} confirmLabel={remove?.self ? "Leave" : "Remove"}
        body={remove?.self ? "You lose access to its campaigns and billing immediately." : "They lose access immediately. Campaigns they created stay with the business."}
        onConfirm={async () => {
          if (!remove) return;
          try { await removeMember(id, remove.user.id); if (remove.self) { toast("You left the business"); router.push("/business"); } else { toast("Member removed"); await Promise.all([q.reload(), reload()]); } }
          catch (e) { toast("That didn't work", errText(e), "error"); }
        }} />
    </>
  );
}
