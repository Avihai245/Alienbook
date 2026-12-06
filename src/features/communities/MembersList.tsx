"use client";
import { Portal } from "./Portal";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Bot, MoreHorizontal, Shield, Crown } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner, Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import { getMembers, manage, type ManageAction } from "./api";
import type { CommunityDetail, Member } from "./types";

export function RoleBadge({ role }: { role: Member["role"] }) {
  if (role === "member") return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ab-accent/15 px-2 py-0.5 text-[11px] font-bold text-ab-ink">
      {role === "owner" ? <Crown className="h-3 w-3" strokeWidth={2.25} /> : <Shield className="h-3 w-3" strokeWidth={2.25} />}{role === "owner" ? "Owner" : "Moderator"}
    </span>
  );
}

type BeingLike = { handle: string; display_name: string; is_demo?: boolean; species?: string | null; aura_color?: string | null; avatar_url?: string | null };

export function BeingRow({ p, right, sub }: { p: BeingLike; right?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Link href={`/profile/${p.handle}`} className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2" aria-label={`@${p.handle}`}><BeingAvatar being={p} /></Link>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-1.5 text-[15px] leading-5">
          <Link href={`/profile/${p.handle}`} className="truncate font-bold text-ab-text hover:underline">{p.display_name}</Link>
          {p.is_demo ? <span title="Guide profile run by Alienbook, not a real person" className="inline-flex shrink-0 items-center gap-0.5 rounded bg-ab-text/[0.08] px-1.5 text-[11px] font-bold leading-4 text-ab-muted"><Bot className="h-3 w-3" strokeWidth={2} />Guide</span> : null}
        </p>
        <p className="truncate text-[13px] text-ab-muted">@{p.handle}</p>
        {sub}
      </div>
      {right}
    </div>
  );
}

type Pending = { action: ManageAction; member: Member } | null;
const COPY: Partial<Record<ManageAction, { title: (n: string) => string; body: string; label: string; danger?: boolean }>> = {
  promote: { title: (n) => `Make ${n} a moderator?`, body: "Moderators can approve members, remove posts, ban beings and edit rules and flair.", label: "Make moderator" },
  demote: { title: (n) => `Remove ${n} as moderator?`, body: "They stay a member of the community.", label: "Remove moderator", danger: true },
  kick: { title: (n) => `Remove ${n} from the community?`, body: "They can join again (or request to) later.", label: "Remove", danger: true },
  ban: { title: (n) => `Ban ${n}?`, body: "They are removed and can't join or post here until a moderator unbans them.", label: "Ban", danger: true },
  transfer: { title: (n) => `Transfer ownership to ${n}?`, body: "They become the owner and you become a moderator. Only they can undo this.", label: "Transfer ownership", danger: true },
};

export function MembersList({ c, onChanged }: { c: CommunityDetail; onChanged: () => void }) {
  const { user } = useAuth();
  const [items, setItems] = useState<Member[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<AppError | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const isOwner = c.viewer.role === "owner";

  const load = useCallback(async (offset: number) => {
    setBusy(true); setErr(null);
    try { const r = await getMembers(c.id, offset); setItems((xs) => (offset === 0 ? r.items : [...(xs ?? []), ...r.items])); setNext(r.next); }
    catch (e) { setErr(e as AppError); }
    finally { setBusy(false); }
  }, [c.id]);
  useEffect(() => { void load(0); }, [load]);

  async function run(p: NonNullable<Pending>) {
    try {
      await manage(c.id, p.action, { user: p.member.id });
      toast({ promote: "Moderator added", demote: "Moderator removed", kick: "Member removed", ban: "Banned from the community", transfer: "Ownership transferred" }[p.action as "promote"] ?? "Done");
      onChanged(); void load(0);
    } catch (e) { toast.error("Couldn't update", (e as AppError).message); }
  }

  if (items === null) return err ? <EmptyState tone="error" title="Couldn't load members" body={err.message} action="Try again" onAction={() => load(0)} /> : <CenterSpinner />;
  if (items.length === 0) return <EmptyState title="No members yet" body="Members appear here when they join." />;

  return (
    <div>
      <ul>
        {items.map((m) => {
          const me = m.id === user?.id;
          const actions: ManageAction[] = me ? [] : [
            ...(isOwner && m.role === "member" ? ["promote" as const] : []),
            ...(isOwner && m.role === "mod" ? ["demote" as const] : []),
            ...(c.viewer.is_mod && m.role !== "owner" && (isOwner || m.role === "member") ? ["kick" as const, "ban" as const] : []),
            ...(isOwner && m.role !== "owner" ? ["transfer" as const] : []),
          ];
          return (
            <li key={m.id} className="border-b border-ab-line">
              <BeingRow p={m} sub={<p className="mt-0.5 text-[12px] text-ab-muted">Joined {new Date(m.joined_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>}
                right={<div className="flex items-center gap-2"><RoleBadge role={m.role} />
                  {actions.length ? (
                    <div className="relative">
                      <button aria-label={`Manage @${m.handle}`} aria-haspopup="menu" aria-expanded={menu === m.id} onClick={() => setMenu(menu === m.id ? null : m.id)}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08] hover:text-ab-text"><MoreHorizontal className="h-[18px] w-[18px]" /></button>
                      {menu === m.id ? (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
                          <div role="menu" className="absolute right-0 top-10 z-50 w-56 overflow-hidden rounded-xl border border-ab-line bg-ab-bg py-1 shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]">
                            {actions.map((a) => (
                              <button key={a} role="menuitem" onClick={() => { setMenu(null); setPending({ action: a, member: m }); }}
                                className={`flex w-full px-4 py-2.5 text-left text-[15px] font-bold hover:bg-ab-text/[0.04] ${COPY[a]?.danger ? "text-ab-danger" : "text-ab-text"}`}>{COPY[a]?.label}</button>
                            ))}
                          </div>
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>} />
            </li>
          );
        })}
      </ul>
      {next != null ? <button disabled={busy} onClick={() => load(next)} className="flex w-full items-center justify-center gap-2 px-4 py-3 text-[15px] font-semibold text-ab-ink hover:bg-ab-text/[0.03]">{busy ? <Spinner size={5} /> : "Show more members"}</button> : null}
      {pending ? (
        <Portal><ConfirmDialog open onClose={() => setPending(null)} title={COPY[pending.action]!.title(pending.member.display_name)} body={COPY[pending.action]!.body}
          confirmLabel={COPY[pending.action]!.label} danger={COPY[pending.action]!.danger} onConfirm={() => run(pending)} /></Portal>
      ) : null}
    </div>
  );
}
