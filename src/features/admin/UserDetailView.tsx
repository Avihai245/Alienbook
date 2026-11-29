"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ExternalLink, Eye } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/toast";
import { useAdmin } from "./AdminShell";
import { addNote, deleteUser, getUser, listRestrictions, revealEmail, setAccountStatus, setRank, setRole, setTestAccount, updateProfile } from "./api";
import { ReachDialog, ReachLiftDialog, reachLabel } from "./reach";
import {
  ActionList, Card, DemoBadge, ErrorBlock, Field, KV, Loading, NoAccess, NotesPanel, Pill, ReasonDialog, RoleBadge, Section, Stat, StatusBadge, TestBadge,
  ago, btnDanger, btnGhost, btnPrimary, fmtDate, fmtDateTime, inputCls, nf, roleLabel, selectCls, useAsync,
} from "./ui";
import type { StaffRole, UserDetail } from "./types";

const ROLES: StaffRole[] = ["super_admin", "admin", "moderator", "support", "analyst"];
type Dialog = null | "suspend" | "ban" | "restore" | "test" | "edit" | "rank" | "delete" | "reach" | "reachLift" | { role: StaffRole; grant: boolean };

export function UserDetailView({ id }: { id: string }) {
  const { can, session } = useAdmin();
  const allowed = can("users");
  const { data, error, loading, reload } = useAsync(() => (allowed ? getUser(id) : Promise.resolve(null)), [id, allowed]);
  if (!allowed) return <NoAccess what="user records" />;
  return (
    <div>
      <Link href="/admin/users" className="mb-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-ab-muted hover:text-ab-text"><ArrowLeft className="h-4 w-4" />All users</Link>
      {error ? <ErrorBlock error={error} onRetry={reload} /> : !data ? <Loading rows={6} /> : (
        <div className={loading ? "opacity-60" : ""}><Detail d={data} reload={reload} me={session.user_id} /></div>
      )}
    </div>
  );
}

function Detail({ d, reload, me }: { d: UserDetail; reload: () => Promise<void>; me: string }) {
  const { can } = useAdmin();
  const router = useRouter();
  const p = d.profile;
  const [dialog, setDialog] = useState<Dialog>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [days, setDays] = useState(7);
  const isSelf = p.id === me;
  const isStaff = d.roles.length > 0;
  const status = p.effective_status;
  const staffGuard = isStaff && !can("roles");      // only super admins act on staff accounts (DB-enforced)
  // Reduced reach lives with the exposure model; shown to every role that can see restrictions.
  const reachQ = useAsync(() => (can("restrictions") ? listRestrictions("reach", p.id) : Promise.resolve(null)), [p.id]);
  const reach = reachQ.data?.items[0] ?? null;
  const done = async (msg: string) => { toast(msg); await Promise.all([reload(), reachQ.reload()]); };

  return (
    <>
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p} size="lg" /></div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-words text-[24px] font-extrabold leading-7 tracking-[-0.02em] text-ab-text">{p.display_name}</h2>
              {p.is_demo ? <DemoBadge /> : null}{p.is_test && !p.is_demo ? <TestBadge /> : null}<StatusBadge status={status} />
              {p.is_protected ? <Pill>Protected</Pill> : null}
            </div>
            <p className="text-[15px] text-ab-muted">@{p.handle}</p>
            {d.roles.length ? <div className="mt-2 flex flex-wrap gap-1.5">{d.roles.map((r) => <RoleBadge key={r} role={r} />)}{p.is_admin_legacy ? <Pill title="profiles.is_admin (legacy flag) counts as admin">legacy admin flag</Pill> : null}</div> : null}
            {status === "suspended" ? <p className="mt-2 text-[13px] text-ab-text">Suspended until {fmtDateTime(p.suspended_until)}{p.status_reason ? ` — ${p.status_reason}` : ""}</p> : null}
            {status === "banned" ? <p className="mt-2 text-[13px] text-ab-text">Banned{p.status_reason ? ` — ${p.status_reason}` : ""}</p> : null}
            {reach ? <p className="mt-2 text-[13px] text-ab-text"><Pill tone="warn">Reduced reach · {reachLabel(reach.multiplier)}</Pill> {reach.expires_at ? `until ${fmtDateTime(reach.expires_at)}` : "until lifted"}{reach.reason ? ` — ${reach.reason}` : ""}{reach.set_by ? ` (by @${reach.set_by})` : ""}</p> : null}
            {p.is_demo ? <p className="mt-2 text-[13px] text-ab-muted">Automated demo profile written by the daily content automation. Not a real person; never counted as a real user.</p> : null}
          </div>
          <Link href={`/profile/${p.handle}`} className={`${btnGhost} shrink-0`}><ExternalLink className="h-4 w-4" />Public profile</Link>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-ab-line pt-4">
          {!isSelf && can("suspend") && status !== "banned" && !staffGuard ? <button className={btnGhost} onClick={() => setDialog("suspend")}>{status === "suspended" ? "Change suspension" : "Suspend"}</button> : null}
          {!isSelf && can("ban") && status !== "banned" && !staffGuard ? <button className={btnDanger} onClick={() => setDialog("ban")}>Ban</button> : null}
          {!isSelf && status !== "active" && (status === "banned" ? can("ban") : can("suspend")) && !staffGuard ? <button className={btnPrimary} onClick={() => setDialog("restore")}>Restore account</button> : null}
          {can("reach") && !isSelf && !isStaff && status === "active" ? <button className={btnGhost} onClick={() => setDialog("reach")}>{reach ? "Change reach limit" : "Reduce reach"}</button> : null}
          {can("reach") && reach ? <button className={btnGhost} onClick={() => setDialog("reachLift")}>Restore full reach</button> : null}
          {can("moderate") && !staffGuard ? <button className={btnGhost} onClick={() => setDialog("edit")}>Edit name / bio</button> : null}
          {can("mark_test") ? <button className={btnGhost} onClick={() => setDialog("test")}>{p.is_test ? "Unmark test account" : "Mark as test account"}</button> : null}
          {can("set_rank") ? <button className={btnGhost} onClick={() => setDialog("rank")}>Set rank / tier</button> : null}
          {can("delete_users") && !isSelf && !isStaff ? <button className={`${btnGhost} text-ab-danger`} onClick={() => setDialog("delete")}>Delete permanently</button> : null}
        </div>
        {staffGuard ? <p className="mt-2 text-[12px] text-ab-muted">This is a staff account — only a super admin can suspend, ban or edit it.</p> : null}
      </Card>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Posts" value={nf(d.counts.posts)} sub={`${nf(d.counts.replies)} replies`} />
        <Stat label="Followers" value={nf(p.followers_count)} sub={`following ${nf(p.following_count)}`} />
        <Stat label="Reports against" value={nf(d.counts.reports_against)} sub={`${nf(d.counts.reports_filed)} filed by them`} tone={d.counts.reports_against ? "danger" : undefined} />
        <Stat label="Moderated posts" value={nf(d.counts.moderated)} sub={`${nf(d.counts.reactions_given)} reactions given`} />
      </div>

      <Section title="Account">
        <Card className="p-4">
          <KV rows={[
            ["Email", can("emails") ? (email ?? <button className="inline-flex items-center gap-1 font-semibold text-ab-ink hover:underline" onClick={async () => {
              try { const r = await revealEmail(p.id); setEmail(r.email ?? "(none)"); } catch (e) { toast.error("Couldn't reveal email", (e as Error).message); }
            }}><Eye className="h-3.5 w-3.5" />Reveal (audited)</button>) : <span className="text-ab-muted">Hidden for your role</span>],
            ["Joined", fmtDateTime(p.created_at)],
            ["Last sign-in", d.auth ? fmtDateTime(d.auth.last_sign_in_at) : "—"],
            ["Last active", p.last_active_at ? `${fmtDateTime(p.last_active_at)} (${ago(p.last_active_at)})` : "never recorded"],
            ["Active days recorded", `${nf(d.counts.activity_days)}${d.last_activity_day ? ` · last ${fmtDate(d.last_activity_day)}` : ""}`],
            ["Email confirmed", d.auth ? (d.auth.email_confirmed ? "yes" : "no") : "—"],
            ["Two-factor", d.auth ? (d.auth.mfa_factors ? `${d.auth.mfa_factors} verified factor${d.auth.mfa_factors > 1 ? "s" : ""}` : "none") : "—"],
            ["Auth ban until", d.auth?.banned_until ? fmtDateTime(d.auth.banned_until) : "—"],
            ["Onboarding", p.onboarding_complete ? "complete" : "not complete"],
            ["Communities owned", nf(d.counts.communities_owned)],
          ]} />
        </Card>
      </Section>

      <Section title="Profile">
        <Card className="p-4">
          <KV rows={[
            ["Bio", p.bio ? <span className="whitespace-pre-wrap">{p.bio}</span> : <span className="text-ab-muted">—</span>],
            ["Species", p.species ?? "—"], ["Location", p.location ?? "—"],
            ["Frequency", p.frequency ?? "—"], ["Mission", p.mission ?? "—"],
            ["Rank / dimension tier", `${p.rank ?? "—"} / ${p.dimension_tier ?? "—"}D`],
            ["Links", p.links?.length ? p.links.map((l) => `${l.label}: ${l.url}`).join(" · ") : p.profile_link ?? "—"],
            ["Handle changed", fmtDateTime(p.handle_changed_at)],
          ]} />
        </Card>
      </Section>

      {can("roles") ? (
        <Section title="Staff roles" sub="Super admins only. The last super admin cannot be removed; demo profiles cannot hold roles.">
          <Card className="divide-y divide-ab-line">
            {ROLES.map((r) => {
              const has = d.roles.includes(r);
              return (
                <div key={r} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div><p className="text-[15px] font-bold text-ab-text">{roleLabel(r)}</p><p className="text-[12px] text-ab-muted">{ROLE_HELP[r]}</p></div>
                  <button disabled={p.is_demo && !has} onClick={() => setDialog({ role: r, grant: !has })} className={has ? btnGhost : btnPrimary}>{has ? "Revoke" : "Grant"}</button>
                </div>
              );
            })}
          </Card>
        </Section>
      ) : null}

      <Section title="Reports against">
        {d.reports_against.length === 0 ? <p className="text-[13px] text-ab-muted">No reports against this being.</p> : (
          <ul className="divide-y divide-ab-line rounded-2xl border border-ab-line">
            {d.reports_against.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-[13px]">
                <Pill tone={r.status === "open" || r.status === "reviewing" ? "danger" : "muted"}>{r.status}</Pill>
                <span className="font-semibold text-ab-text">{r.reason}</span>
                <span className="text-ab-muted">on {r.target_type} · by @{r.reporter?.handle ?? "deleted"} · {fmtDate(r.created_at)}{r.resolution ? ` · ${r.resolution.replace(/_/g, " ")}` : ""}</span>
                <Link href={`/admin/reports?id=${r.id}`} className="ml-auto font-semibold text-ab-ink hover:underline">Open</Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Reports filed">
        {d.reports_filed.length === 0 ? <p className="text-[13px] text-ab-muted">This being hasn&apos;t filed reports.</p> : (
          <ul className="divide-y divide-ab-line rounded-2xl border border-ab-line">
            {d.reports_filed.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-[13px]">
                <Pill>{r.status}</Pill><span className="font-semibold text-ab-text">{r.reason}</span>
                <span className="text-ab-muted">on {r.target_type} · {fmtDate(r.created_at)}</span>
                <Link href={`/admin/reports?id=${r.id}`} className="ml-auto font-semibold text-ab-ink hover:underline">Open</Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Moderation history"><ActionList items={d.moderation} /></Section>

      <Section title="Appeals">
        {d.appeals.length === 0 ? <p className="text-[13px] text-ab-muted">No appeals.</p> : (
          <ul className="space-y-2">{d.appeals.map((a) => (
            <li key={a.id} className="rounded-xl border border-ab-line px-3 py-2 text-[13px]">
              <div className="flex flex-wrap items-center gap-2"><Pill tone={a.status === "open" ? "warn" : "muted"}>{a.status}</Pill><span className="text-ab-muted">{a.target_type} · {fmtDate(a.created_at)}</span></div>
              <p className="mt-1 whitespace-pre-wrap break-words text-ab-text">{a.message}</p>
              {a.decision_note ? <p className="mt-1 text-ab-muted">Decision: {a.decision_note}</p> : null}
            </li>
          ))}</ul>
        )}
      </Section>

      <Section title="Staff notes" sub="Visible to staff only; every note is audited.">
        <NotesPanel notes={d.notes} canAdd={can("notes")} onAdd={async (body) => { await addNote("profile", p.id, body); await reload(); }} />
      </Section>

      {/* ── dialogs ── */}
      <ReasonDialog open={dialog === "suspend"} onClose={() => setDialog(null)} title={`Suspend @${p.handle}`} confirmLabel={`Suspend for ${days} day${days === 1 ? "" : "s"}`} reasonRequired
        body="They can't post, reply, react, follow or message, and can't sign in until the suspension ends (existing sessions are revoked)."
        onConfirm={async (r) => { await setAccountStatus(p.id, "suspended", days, r); await done("Account suspended"); }}>
        <Field label="Days (1–365)"><input type="number" min={1} max={365} value={days} onChange={(e) => setDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))} className={inputCls} /></Field>
      </ReasonDialog>
      <ReasonDialog open={dialog === "ban"} onClose={() => setDialog(null)} title={`Ban @${p.handle}`} confirmLabel="Ban account" danger reasonRequired
        body="Bans are indefinite: the account can't sign in and all sessions are revoked. Content stays unless you remove it."
        onConfirm={async (r) => { await setAccountStatus(p.id, "banned", null, r); await done("Account banned"); }} />
      <ReasonDialog open={dialog === "restore"} onClose={() => setDialog(null)} title={`Restore @${p.handle}`} confirmLabel="Restore account"
        body="Lifts the suspension or ban and allows sign-in again."
        onConfirm={async (r) => { await setAccountStatus(p.id, "active", null, r || null); await done("Account restored"); }} />
      <ReasonDialog open={dialog === "test"} onClose={() => setDialog(null)} title={p.is_test ? "Unmark test account" : "Mark as test account"} hideReason
        confirmLabel={p.is_test ? "Count as a real user" : "Mark as test"} body={p.is_test ? "This account will count as a real user in analytics again." : "Test accounts are excluded from real-user metrics."}
        onConfirm={async () => { await setTestAccount(p.id, !p.is_test); await done("Saved"); }} />
      {typeof dialog === "object" && dialog ? (
        <ReasonDialog open onClose={() => setDialog(null)} title={`${dialog.grant ? "Grant" : "Revoke"} ${roleLabel(dialog.role)}`} hideReason danger={!dialog.grant}
          confirmLabel={dialog.grant ? `Grant ${roleLabel(dialog.role)}` : `Revoke ${roleLabel(dialog.role)}`}
          body={`${dialog.grant ? "Gives" : "Removes"} @${p.handle} ${dialog.grant ? "" : "from "}the ${roleLabel(dialog.role)} role. Staff must verify two-factor before using staff tools.`}
          onConfirm={async () => { await setRole(p.id, dialog.role, dialog.grant); await done("Roles updated"); }} />
      ) : null}
      <ReasonDialog open={dialog === "delete"} onClose={() => setDialog(null)} title={`Delete @${p.handle} permanently`} danger hideReason confirmText={p.handle}
        confirmLabel="Delete forever"
        body={<>This removes the login, profile, follows, reactions and messages. Posts other beings replied under become “deleted” tombstones; owned communities pass to their longest-standing moderator. <b className="text-ab-text">This cannot be undone.</b></>}
        onConfirm={async () => { await deleteUser(p.id, p.handle); toast("Account deleted"); router.push("/admin/users"); }} />
      <ReachDialog open={dialog === "reach"} onClose={() => setDialog(null)} id={p.id} handle={p.handle} onDone={() => done("Reach reduced")} />
      <ReachLiftDialog open={dialog === "reachLift"} onClose={() => setDialog(null)} id={p.id} handle={p.handle} onDone={() => done("Full reach restored")} />
      {dialog === "edit" ? <EditProfileDialog open onClose={() => setDialog(null)} d={d} onSaved={() => done("Profile updated")} /> : null}
      {dialog === "rank" ? <RankDialog open onClose={() => setDialog(null)} d={d} onSaved={() => done("Rank updated")} /> : null}
    </>
  );
}

const ROLE_HELP: Record<StaffRole, string> = {
  super_admin: "Everything, including roles, security settings and permanent deletion.",
  admin: "Everything except roles, security settings and deletion. Can ban.",
  moderator: "Reports, appeals, content and community moderation; can suspend and reduce reach.",
  support: "Reads users (email on request, audited), reports and content; adds notes.",
  analyst: "Overview, growth, exposure health, revenue and automation statistics. Read-only, no personal data.",
};

function EditProfileDialog({ open, onClose, d, onSaved }: { open: boolean; onClose: () => void; d: UserDetail; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(d.profile.display_name);
  const [bio, setBio] = useState(d.profile.bio ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal open={open} onClose={onClose} title="Edit name and bio" width={520}
      footer={<div className="flex justify-end gap-2"><button className={btnGhost} onClick={onClose}>Cancel</button>
        <button className={btnPrimary} disabled={busy || reason.trim().length < 3 || !name.trim()} onClick={async () => {
          setBusy(true); setErr(null);
          try {
            await updateProfile(d.profile.id, name !== d.profile.display_name ? name : null, bio !== (d.profile.bio ?? "") ? bio : null, reason.trim());
            onClose(); await onSaved();
          } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
        }}>{busy ? "Saving…" : "Save"}</button></div>}>
      <div className="space-y-3 px-4 pb-4">
        <p className="text-[13px] text-ab-muted">Use this to remove abusive or impersonating text. The being is notified with your reason.</p>
        <Field label="Display name (1–50)"><input value={name} maxLength={50} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
        <Field label="Bio (≤280, empty clears it)"><textarea value={bio} maxLength={280} rows={3} onChange={(e) => setBio(e.target.value)} className="w-full rounded-md border border-ab-line2 bg-transparent px-3 py-2 text-[15px] text-ab-text focus:border-ab-accent focus:outline-none" /></Field>
        <Field label="Reason (required)"><input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className={inputCls} /></Field>
        {err ? <p role="alert" className="text-[13px] text-ab-danger">{err}</p> : null}
      </div>
    </Modal>
  );
}

function RankDialog({ open, onClose, d, onSaved }: { open: boolean; onClose: () => void; d: UserDetail; onSaved: () => Promise<void> }) {
  const [rank, setR] = useState(d.profile.rank ?? 0);
  const [tier, setT] = useState(d.profile.dimension_tier ?? 3);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal open={open} onClose={onClose} title="Set rank and dimension tier" width={480}
      footer={<div className="flex justify-end gap-2"><button className={btnGhost} onClick={onClose}>Cancel</button>
        <button className={btnPrimary} disabled={busy} onClick={async () => {
          setBusy(true); setErr(null);
          try { await setRank(d.profile.id, rank, tier); onClose(); await onSaved(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
        }}>{busy ? "Saving…" : "Save"}</button></div>}>
      <div className="space-y-3 px-4 pb-4">
        <p className="text-[13px] text-ab-muted">Rank and tier are normally derived from Frequency (karma). When the being opens their own Frequency, the computed values replace manual ones.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Rank (0–6)"><select value={rank} onChange={(e) => setR(Number(e.target.value))} className={`${selectCls} w-full`}>{[0, 1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</select></Field>
          <Field label="Dimension tier"><select value={tier} onChange={(e) => setT(Number(e.target.value))} className={`${selectCls} w-full`}>{[3, 5, 7, 12].map((n) => <option key={n} value={n}>{n}D</option>)}</select></Field>
        </div>
        {err ? <p role="alert" className="text-[13px] text-ab-danger">{err}</p> : null}
      </div>
    </Modal>
  );
}
