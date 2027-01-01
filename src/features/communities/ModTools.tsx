"use client";
import { SUBJECTS } from "@/features/subjects/subjects";
import { Portal } from "./Portal";
import { useCallback, useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Check, ImagePlus, Pencil, Plus, Trash2, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CenterSpinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { uploadMedia } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import type { AppError } from "@/lib/errors";
import { addFlair, addRule, deleteCommunity, deleteFlair, deleteRule, getModQueue, manage, updateCommunity, updateRule, type CommunityPatch } from "./api";
import { ACCENTS, COVER_PRESETS, coverBackground, presetFor } from "./art";
import { roomPicFor } from "./rooms";
import { BeingRow } from "./MembersList";
import type { CommunityDetail, ModQueue, Rule, Visibility } from "./types";

const card = "rounded-2xl border border-ab-line";
const h2 = "text-[16px] font-extrabold text-ab-text";
const input = "h-10 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent";
const pill = "h-9 rounded-full px-4 text-[14px] font-bold transition-colors disabled:opacity-50";

function Section({ title, sub, children, right }: { title: string; sub?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className={`${card} overflow-hidden`}>
      <div className="flex items-start justify-between gap-3 px-4 pt-4"><div><h2 className={h2}>{title}</h2>{sub ? <p className="mt-0.5 text-[13px] text-ab-muted">{sub}</p> : null}</div>{right}</div>
      <div className="pt-2">{children}</div>
    </section>
  );
}

export function ModTools({ c, onChanged, onPending }: { c: CommunityDetail; onChanged: () => void; onPending?: (n: number) => void }) {
  const [q, setQ] = useState<ModQueue | null>(null);
  const [err, setErr] = useState<AppError | null>(null);
  const isOwner = c.viewer.role === "owner";
  const load = useCallback(async () => { try { setErr(null); const r = await getModQueue(c.id); setQ(r); onPending?.(r.requests.length); } catch (e) { setErr(e as AppError); } }, [c.id, onPending]);
  useEffect(() => { void load(); }, [load]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast(ok); await load(); onChanged(); } catch (e) { toast.error("Couldn't update", (e as AppError).message); }
  };

  return (
    <div className="space-y-4 p-4">
      {err ? <p role="alert" className="rounded-xl bg-ab-danger/10 px-3 py-2 text-[14px] text-ab-danger">{err.message}</p> : null}
      {!q && !err ? <CenterSpinner /> : null}
      {q ? (
        <>
          <Section title="Join requests" sub={c.visibility === "public" ? "This community is public, so people join without approval." : "People waiting for approval."}>
            {q.requests.length === 0 ? <p className="px-4 pb-4 text-[14px] text-ab-muted">No pending requests.</p> : (
              <ul>{q.requests.map((r) => r.user ? (
                <li key={r.user.id} className="border-t border-ab-line">
                  <BeingRow p={r.user} sub={<>{r.message ? <p className="mt-1 whitespace-pre-wrap break-words text-[14px] text-ab-text2">“{r.message}”</p> : null}<p className="mt-0.5 text-[12px] text-ab-muted">Requested {formatRelative(r.created_at, Date.now())}</p></>}
                    right={<div className="flex shrink-0 gap-2">
                      <button onClick={() => act(() => manage(c.id, "approve", { user: r.user!.id }), "Request approved")} className={`${pill} bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover`}>Approve</button>
                      <button onClick={() => act(() => manage(c.id, "reject", { user: r.user!.id }), "Request declined")} className={`${pill} border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]`}>Decline</button>
                    </div>} />
                </li>) : null)}</ul>
            )}
          </Section>

          <Section title="Removed posts" sub="Posts moderators removed from this community. Their authors still see them, marked as removed.">
            {q.removed.length === 0 ? <p className="px-4 pb-4 text-[14px] text-ab-muted">Nothing removed.</p> : (
              <ul>{q.removed.map((p) => (
                <li key={p.id} className="border-t border-ab-line">
                  <div className="flex items-center justify-between gap-3 px-4 pt-3 text-[13px] text-ab-muted">
                    <span className="min-w-0 truncate">{(p.moderation_reason ?? "").replace(/^community:\s*/, "") || "Removed"}{p.moderated_at ? ` · ${formatRelative(p.moderated_at, Date.now())}` : ""}</span>
                    <button onClick={() => act(() => manage(c.id, "restore_post", { transmission: p.id }), "Post restored")} className={`${pill} shrink-0 border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]`}>Restore</button>
                  </div>
                  <TransmissionCard post={p} compactCard />
                </li>
              ))}</ul>
            )}
          </Section>

          <Section title="Banned" sub="Banned people can't join, request to join or post here.">
            {q.bans.length === 0 ? <p className="px-4 pb-4 text-[14px] text-ab-muted">No one is banned.</p> : (
              <ul>{q.bans.map((b) => b.user ? (
                <li key={b.user.id} className="border-t border-ab-line">
                  <BeingRow p={b.user} sub={<p className="mt-0.5 text-[12px] text-ab-muted">{b.reason ? `“${b.reason}” · ` : ""}{b.banned_by ? `by @${b.banned_by} · ` : ""}{formatRelative(b.created_at, Date.now())}</p>}
                    right={<button onClick={() => act(() => manage(c.id, "unban", { user: b.user!.id }), "Unbanned")} className={`${pill} border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]`}>Unban</button>} />
                </li>) : null)}</ul>
            )}
          </Section>
        </>
      ) : null}

      <RulesEditor c={c} onChanged={onChanged} />
      <FlairEditor c={c} onChanged={onChanged} />
      {isOwner ? <SettingsForm c={c} onChanged={onChanged} /> : <p className="px-1 text-[13px] text-ab-muted">Only the owner can change the community&apos;s settings, appoint moderators or delete it.</p>}
    </div>
  );
}

function RulesEditor({ c, onChanged }: { c: CommunityDetail; onChanged: () => void }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [title, setTitle] = useState(""); const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const rules = c.rules;
  const start = (r?: Rule) => { setEditing(r ? r.id : "new"); setTitle(r?.title ?? ""); setBody(r?.body ?? ""); };
  const save = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try {
      if (editing === "new") await addRule(c.id, title, body, (rules.at(-1)?.position ?? 0) + 1);
      else if (editing) await updateRule(editing, { title: title.trim(), body: body.trim() || null });
      setEditing(null); onChanged(); toast("Rules saved");
    } catch (e) { toast.error("Couldn't save the rule", (e as AppError).message); }
    finally { setBusy(false); }
  };
  const move = async (i: number, d: -1 | 1) => {
    const a = rules[i], b = rules[i + d]; if (!a || !b) return;
    try { await updateRule(a.id, { position: b.position }); await updateRule(b.id, { position: a.position === b.position ? a.position + d : a.position }); onChanged(); }
    catch (e) { toast.error("Couldn't reorder", (e as AppError).message); }
  };
  const form = (
    <div className="space-y-2 px-4 pb-4 pt-2">
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Rule, e.g. Be kind and respectful" aria-label="Rule title" className={input} autoFocus />
      <textarea dir="auto" value={body} onChange={(e) => setBody(e.target.value)} maxLength={600} rows={2} placeholder="Details (optional)" aria-label="Rule details"
        className="w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[14px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" />
      <div className="flex justify-end gap-2">
        <button onClick={() => setEditing(null)} className={`${pill} text-ab-muted hover:text-ab-text`}>Cancel</button>
        <button onClick={save} disabled={busy || !title.trim()} className={`${pill} bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover`}>{busy ? "Saving…" : "Save rule"}</button>
      </div>
    </div>
  );
  return (
    <Section title="Rules" sub={`${rules.length} of 15`} right={rules.length < 15 && editing === null ? <button onClick={() => start()} className={`${pill} flex items-center gap-1.5 border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]`}><Plus className="h-4 w-4" />Add rule</button> : null}>
      {rules.length === 0 && editing !== "new" ? <p className="px-4 pb-4 text-[14px] text-ab-muted">No rules yet. Clear rules make people stay.</p> : null}
      <ol>
        {rules.map((r, i) => (
          <li key={r.id} className="border-t border-ab-line">
            {editing === r.id ? form : (
              <div className="flex items-start gap-3 px-4 py-3">
                <span className="mt-0.5 w-5 shrink-0 text-[13px] font-bold text-ab-muted">{i + 1}.</span>
                <div className="min-w-0 flex-1"><p className="text-[15px] font-semibold text-ab-text">{r.title}</p>{r.body ? <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-5 text-ab-text2">{r.body}</p> : null}</div>
                <div className="flex shrink-0 items-center">
                  <button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="flex h-8 w-8 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08] disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                  <button aria-label="Move down" disabled={i === rules.length - 1} onClick={() => move(i, 1)} className="flex h-8 w-8 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08] disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                  <button aria-label={`Edit rule ${i + 1}`} onClick={() => start(r)} className="flex h-8 w-8 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08]"><Pencil className="h-4 w-4" /></button>
                  <button aria-label={`Delete rule ${i + 1}`} onClick={async () => { try { await deleteRule(r.id); onChanged(); } catch (e) { toast.error("Couldn't delete", (e as AppError).message); } }} className="flex h-8 w-8 items-center justify-center rounded-full text-ab-muted hover:bg-ab-danger/10 hover:text-ab-danger"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      {editing === "new" ? <div className="border-t border-ab-line">{form}</div> : null}
    </Section>
  );
}

function FlairEditor({ c, onChanged }: { c: CommunityDetail; onChanged: () => void }) {
  const [label, setLabel] = useState(""); const [color, setColor] = useState(ACCENTS[0]); const [busy, setBusy] = useState(false);
  const add = async () => {
    if (!label.trim()) return;
    setBusy(true);
    try { await addFlair(c.id, label, color); setLabel(""); onChanged(); toast("Flair added"); }
    catch (e) { toast.error("Couldn't add flair", (e as AppError).message); }
    finally { setBusy(false); }
  };
  return (
    <Section title="Flair" sub="Labels for this community's topics.">
      <div className="flex flex-wrap gap-2 px-4">
        {c.flair.length === 0 ? <p className="text-[14px] text-ab-muted">No flair yet.</p> : c.flair.map((f) => (
          <span key={f.id} className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[13px] font-semibold" style={{ borderColor: f.color + "66", background: f.color + "1f", color: f.color }}>
            {f.label}
            <button aria-label={`Delete flair ${f.label}`} onClick={async () => { try { await deleteFlair(f.id); onChanged(); } catch (e) { toast.error("Couldn't delete", (e as AppError).message); } }} className="-mr-1 flex h-5 w-5 items-center justify-center rounded-full hover:bg-black/20"><X className="h-3 w-3" /></button>
          </span>
        ))}
      </div>
      {c.flair.length < 24 ? (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-4 pt-3">
          <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={32} placeholder="New flair" aria-label="New flair label" className={`${input} max-w-[200px]`} onKeyDown={(e) => { if (e.key === "Enter") void add(); }} />
          <div className="flex gap-1.5" role="radiogroup" aria-label="Flair color">
            {ACCENTS.map((a) => <button key={a} role="radio" aria-checked={color === a} aria-label={a} onClick={() => setColor(a)} className="h-7 w-7 rounded-full" style={{ background: a, boxShadow: color === a ? `0 0 0 2px var(--ab-bg), 0 0 0 4px ${a}` : "none" }} />)}
          </div>
          <button onClick={add} disabled={busy || !label.trim()} className={`${pill} bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover`}>Add</button>
        </div>
      ) : null}
    </Section>
  );
}

const VIS: { key: Visibility; label: string; sub: string }[] = [
  { key: "public", label: "Public", sub: "Anyone can read and join" },
  { key: "restricted", label: "Approval", sub: "Anyone can read, moderators approve members" },
  { key: "private", label: "Private", sub: "Only approved members see posts" },
];

function SettingsForm({ c, onChanged }: { c: CommunityDetail; onChanged: () => void }) {
  const { user } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ name: c.name, description: c.description ?? "", topic: c.topic ?? "", subject: c.subject ?? "", visibility: c.visibility, accent: c.accent ?? ACCENTS[0], cover_preset: presetFor(c.slug, c.cover_preset) });
  const [cover, setCover] = useState<string | null>(c.cover_url);
  const [avatar, setAvatar] = useState<string | null>(c.avatar_url);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmPrivate, setConfirmPrivate] = useState(false);

  const upload = (set: (u: string) => void) => async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file || !user) return;
    try { set(await uploadMedia(user.id, file, "post-media")); } catch (err) { toast.error("Upload failed", (err as AppError).message); }
  };
  const dirty = f.name !== c.name || f.description !== (c.description ?? "") || f.topic !== (c.topic ?? "") || f.subject !== (c.subject ?? "") || f.visibility !== c.visibility
    || f.accent !== (c.accent ?? ACCENTS[0]) || f.cover_preset !== presetFor(c.slug, c.cover_preset) || cover !== c.cover_url || avatar !== c.avatar_url;

  const save = async () => {
    setBusy(true);
    const patch: CommunityPatch = {};
    if (f.name !== c.name) patch.name = f.name.trim();
    if (f.description !== (c.description ?? "")) patch.description = f.description.trim() || null;
    if (f.subject !== (c.subject ?? "")) patch.subject = f.subject || null;
    if (f.topic !== (c.topic ?? "")) patch.topic = f.topic.trim() || null;
    if (f.visibility !== c.visibility) patch.visibility = f.visibility;
    if (f.accent !== (c.accent ?? ACCENTS[0])) patch.accent = f.accent;
    if (f.cover_preset !== presetFor(c.slug, c.cover_preset)) patch.cover_preset = f.cover_preset;
    if (cover !== c.cover_url) patch.cover_url = cover;
    if (avatar !== c.avatar_url) patch.avatar_url = avatar;
    try { await updateCommunity(c.id, patch); toast("Settings saved"); onChanged(); }
    catch (e) { toast.error("Couldn't save", (e as AppError).message); }
    finally { setBusy(false); }
  };

  return (
    <Section title="Community settings" sub="Only you, the owner, can change these.">
      <div className="space-y-4 px-4 pb-4">
        <div><label className="mb-1.5 block text-[13px] font-semibold text-ab-text" htmlFor="cs-name">Name</label>
          <input id="cs-name" value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} className={input} /></div>
        <div><label className="mb-1.5 block text-[13px] font-semibold text-ab-text" htmlFor="cs-desc">Description</label>
          <textarea dir="auto" id="cs-desc" value={f.description} maxLength={1000} rows={3} onChange={(e) => setF({ ...f, description: e.target.value })}
            className="w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none focus:border-ab-accent" /></div>
        <div><label className="mb-1.5 block text-[13px] font-semibold text-ab-text" htmlFor="cs-subject">Listed under</label>
          <select id="cs-subject" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} className={input}>{f.subject ? null : <option value="">Choose a topic</option>}{SUBJECTS.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select></div>
        <div><label className="mb-1.5 block text-[13px] font-semibold text-ab-text" htmlFor="cs-topic">Topic in one or two words</label>
          <input id="cs-topic" value={f.topic} maxLength={40} onChange={(e) => setF({ ...f, topic: e.target.value })} className={input} /></div>
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-ab-text">Who can join</p>
          <div role="radiogroup" aria-label="Who can join" className="grid gap-2 sm:grid-cols-3">
            {VIS.map((v) => {
              const disabled = c.visibility === "private" && v.key !== "private";
              return (
                <button key={v.key} type="button" role="radio" aria-checked={f.visibility === v.key} disabled={disabled}
                  onClick={() => { if (v.key === "private" && c.visibility !== "private") setConfirmPrivate(true); else setF({ ...f, visibility: v.key }); }}
                  className={`rounded-xl border p-3 text-left disabled:opacity-40 ${f.visibility === v.key ? "border-ab-accent bg-ab-accent/10" : "border-ab-line hover:bg-ab-text/[0.04]"}`}>
                  <span className="block text-[15px] font-bold text-ab-text">{v.label}</span><span className="block text-[12px] leading-4 text-ab-muted">{v.sub}</span>
                </button>
              );
            })}
          </div>
          {c.visibility === "private" ? <p className="mt-1.5 text-[12px] text-ab-muted">Private communities stay private: their posts were shared with members only.</p> : null}
        </div>
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-ab-text">Cover</p>
          {!cover && roomPicFor({ slug: c.slug, name: f.name, topic: f.topic }) ? <p className="text-[14px] leading-5 text-ab-muted">The picture comes from the community&apos;s name. Upload a photo to replace it.</p> : (
          <div className="grid grid-cols-3 gap-2">
            {COVER_PRESETS.map((p) => (
              <button key={p.key} type="button" aria-pressed={!cover && f.cover_preset === p.key} onClick={() => { setCover(null); setF({ ...f, cover_preset: p.key }); }} style={{ background: coverBackground(p.key, f.accent) }}
                className={`h-14 rounded-xl border-2 p-1.5 text-left text-[11px] font-bold text-white ${!cover && f.cover_preset === p.key ? "border-ab-accent" : "border-transparent"}`}>{p.label}</button>
            ))}
          </div>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <label className="flex h-9 cursor-pointer items-center gap-2 rounded-full border border-ab-line2 px-4 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><ImagePlus className="h-4 w-4" />{cover ? "Replace cover photo" : "Upload cover photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="sr-only" onChange={upload(setCover)} /></label>
            {cover ? <button onClick={() => setCover(null)} className="h-9 rounded-full px-3 text-[13px] font-semibold text-ab-muted hover:text-ab-danger">Remove photo</button> : null}
            <label className="flex h-9 cursor-pointer items-center gap-2 rounded-full border border-ab-line2 px-4 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><ImagePlus className="h-4 w-4" />{avatar ? "Replace picture" : "Community picture"}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="sr-only" onChange={upload(setAvatar)} /></label>
            {avatar ? <button onClick={() => setAvatar(null)} className="h-9 rounded-full px-3 text-[13px] font-semibold text-ab-muted hover:text-ab-danger">Remove picture</button> : null}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-ab-text">Color</p>
          <div className="flex flex-wrap gap-2.5">{ACCENTS.map((a) => <button key={a} aria-label={`Color ${a}`} aria-pressed={f.accent === a} onClick={() => setF({ ...f, accent: a })} className="h-8 w-8 rounded-full" style={{ background: a, boxShadow: f.accent === a ? `0 0 0 2px var(--ab-bg), 0 0 0 4px ${a}` : "none" }} />)}</div>
        </div>
        <div className="flex justify-end"><button onClick={save} disabled={!dirty || busy || f.name.trim().length < 3} className={`${pill} flex items-center gap-1.5 bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover`}><Check className="h-4 w-4" />{busy ? "Saving…" : "Save settings"}</button></div>
        <div className="rounded-xl border border-ab-danger/30 p-3">
          <p className="text-[15px] font-bold text-ab-text">Delete community</p>
          <p className="mt-0.5 text-[13px] text-ab-muted">Removes the community, its rules and memberships. {c.visibility === "private" ? "Posts stay with their authors and become followers-only." : "Posts stay on their authors' profiles."}</p>
          <button onClick={() => setConfirmDelete(true)} className="mt-2 text-[14px] font-semibold text-ab-danger hover:underline">Delete community</button>
        </div>
      </div>
      <Portal><ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title={`Delete ${c.name}?`} danger confirmLabel="Delete"
        body="This can't be undone." onConfirm={async () => { try { await deleteCommunity(c.id); toast("Community deleted"); router.push("/communities"); } catch (e) { toast.error("Couldn't delete", (e as AppError).message); } }} />
      <ConfirmDialog open={confirmPrivate} onClose={() => setConfirmPrivate(false)} title="Make this community private?" confirmLabel="Make private"
        body="Only members will see its posts. A private community can't be made public again later." onConfirm={() => setF({ ...f, visibility: "private" })} /></Portal>
    </Section>
  );
}
