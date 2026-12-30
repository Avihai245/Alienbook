"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Compass, Link2, Megaphone, Users, X, type LucideIcon } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { createChannel, createGroup, discoverChannels, followChannel, startConversation } from "./api";
import { ChannelAvatar, OfficialMark } from "./ChannelBits";
import { PeopleList } from "./PeopleList";
import { chatLink, shareLink } from "./share";
import type { Channel } from "./types";

export type NewView = "chat" | "group" | "channel" | "discover";
const TITLE: Record<NewView, string> = { chat: "New chat", group: "New group", channel: "New channel", discover: "Find channels" };
const PRIMARY = "h-11 w-full rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent disabled:opacity-40";
const INPUT = "mt-1 h-12 w-full rounded-xl border border-ab-line2 bg-ab-bg px-3 text-[16px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none";

export const skippedNote = (skipped: string[]) => {
  if (skipped.length) toast("Some people couldn't be added", `${skipped.map((h) => `@${h}`).join(", ")} ${skipped.length === 1 ? "doesn't" : "don't"} accept chats from you.`);
};

/** One tap on a person opens the chat. Groups and channels start here too. */
export function NewChatDialog({ myId, myHandle, start = "chat", onClose, onStarted, onChannel }: {
  myId: string; myHandle: string | null; start?: NewView; onClose: () => void; onStarted: (id: string) => void; onChannel: (slug: string) => void;
}) {
  const [view, setView] = useState<NewView>(start);
  const [busy, setBusy] = useState<string | null>(null);
  const [sel, setSel] = useState<Profile[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState<string | null>(null);
  const [about, setAbout] = useState("");
  const link = slug ?? name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);

  const open = async (p: Profile) => {
    setBusy(p.id);
    try { onStarted(await startConversation(p.id)); } catch (e) { toast.error("Couldn't start the chat", (e as AppError).message); setBusy(null); }
  };
  const group = async () => {
    setBusy("group");
    try { const r = await createGroup(name.trim(), sel.map((p) => p.id)); skippedNote(r.skipped); onStarted(r.id); }
    catch (e) { toast.error("Couldn't create the group", (e as AppError).message); setBusy(null); }
  };
  const channel = async () => {
    setBusy("channel");
    try { onChannel((await createChannel(name.trim(), link, about.trim())).slug); }
    catch (e) { toast.error("Couldn't create the channel", (e as AppError).message); setBusy(null); }
  };
  const Action = ({ icon: Icon, label, sub, onClick }: { icon: LucideIcon; label: string; sub: string; onClick: () => void }) => (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-ab-text/[0.05]">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><Icon className="h-5 w-5" strokeWidth={1.9} /></span>
      <span className="min-w-0"><span className="block text-[15px] font-bold text-ab-text">{label}</span><span className="block truncate text-[13px] text-ab-muted">{sub}</span></span>
    </button>
  );

  const footer = view === "group" ? <button type="button" onClick={() => void group()} disabled={!name.trim() || !sel.length || !!busy} className={PRIMARY}>{busy ? "Creating…" : sel.length ? `Create group with ${sel.length} ${sel.length === 1 ? "person" : "people"}` : "Choose people to add"}</button>
    : view === "channel" ? <button type="button" onClick={() => void channel()} disabled={!name.trim() || link.length < 3 || !!busy} className={PRIMARY}>{busy ? "Creating…" : "Create channel"}</button> : undefined;

  return (
    <Modal open onClose={onClose} title={TITLE[view]} width={480} footer={footer}>
      {view === "chat" ? (
        <>
          <PeopleList myId={myId} myHandle={myHandle} onPick={(p) => void open(p)} busyId={busy} />
          <div className="mt-1 border-t border-ab-line py-1.5">
            <Action icon={Users} label="New group" sub="Up to 200 people, end-to-end encrypted" onClick={() => setView("group")} />
            <Action icon={Megaphone} label="New channel" sub="You post, anyone can follow" onClick={() => setView("channel")} />
            <Action icon={Compass} label="Find channels" sub="Follow what interests you" onClick={() => setView("discover")} />
            {myHandle ? <Action icon={Link2} label="Share your chat link" sub="Anyone can write to you, no phone number needed" onClick={() => void shareLink(chatLink(myHandle), "Chat with me on Alienbook")} /> : null}
          </div>
        </>
      ) : view === "group" ? (
        <>
          <div className="px-4 pb-3">
            <label className="text-[13px] font-semibold text-ab-muted">Group name
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Night sky crew" className={INPUT} /></label>
            {sel.length ? <div className="mt-3 flex flex-wrap gap-1.5">{sel.map((p) => (
              <button key={p.id} type="button" onClick={() => setSel((s) => s.filter((x) => x.id !== p.id))} aria-label={`Remove ${p.display_name}`} className="flex h-9 items-center gap-1.5 rounded-full bg-ab-surf2 pl-1 pr-2.5 text-[13px] font-semibold text-ab-text">
                <span className="h-7 w-7 overflow-hidden rounded-full"><BeingAvatar being={p} /></span><span className="max-w-[120px] truncate">{p.display_name}</span><X className="h-3.5 w-3.5 text-ab-muted" strokeWidth={2.5} />
              </button>))}</div> : null}
          </div>
          <PeopleList myId={myId} myHandle={myHandle} picked={sel.map((p) => p.id)} onPick={(p) => setSel((s) => (s.some((x) => x.id === p.id) ? s.filter((x) => x.id !== p.id) : [...s, p]))} />
        </>
      ) : view === "channel" ? (
        <div className="space-y-4 px-4 pb-4">
          <label className="block text-[13px] font-semibold text-ab-muted">Channel name<input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Desert sightings" className={INPUT} /></label>
          <label className="block text-[13px] font-semibold text-ab-muted">Link
            <span className="mt-1 flex h-12 items-center rounded-xl border border-ab-line2 px-3 text-[16px] focus-within:border-ab-accent"><span className="hidden text-ab-muted sm:inline">alienbook.io/messages/channel/</span><span className="text-ab-muted sm:hidden">…/</span>
              <input value={link} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 30))} aria-label="Link" className="min-w-0 flex-1 bg-transparent text-ab-text focus:outline-none" /></span>
            {name.trim() && link.length < 3 ? <span className="mt-1 block font-normal">Choose at least 3 English letters or numbers.</span> : null}</label>
          <label className="block text-[13px] font-semibold text-ab-muted">What is it about?<textarea value={about} onChange={(e) => setAbout(e.target.value)} maxLength={300} rows={3} dir="auto" className={`${INPUT} h-auto py-2.5`} /></label>
          <p className="text-[13px] leading-[18px] text-ab-muted">Channels are public: anyone on Alienbook can find and read them, so they are not end-to-end encrypted. For a private talk, make a group.</p>
        </div>
      ) : <Discover onChannel={onChannel} />}
    </Modal>
  );
}

function Discover({ onChannel }: { onChannel: (slug: string) => void }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<Channel[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => { discoverChannels(q).then((l) => { if (alive) { setList(l); setErr(null); } }).catch((e) => { if (alive) { setList([]); setErr((e as AppError).message); } }); }, q ? 220 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  const follow = async (c: Channel) => {
    try { await followChannel(c.id, true); onChannel(c.slug); } catch (e) { toast.error("Couldn't follow the channel", (e as AppError).message); }
  };
  return (
    <div className="pb-4">
      <div className="px-4 pb-2"><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search channels" aria-label="Search channels" className={`${INPUT} mt-0 rounded-full px-4`} /></div>
      {list === null ? <div className="flex justify-center py-8"><Spinner size={5} /></div> : null}
      {list?.map((c) => (
        <div key={c.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-ab-text/[0.04]">
          <button type="button" onClick={() => onChannel(c.slug)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <span className="h-12 w-12 shrink-0"><ChannelAvatar c={c} /></span>
            <span className="min-w-0"><span className="block truncate text-[15px] font-bold text-ab-text">{c.name}{c.official ? <OfficialMark size={14} /> : null}</span>
              <span className="block truncate text-[13px] text-ab-muted">{c.followers.toLocaleString("en-US")} {c.followers === 1 ? "follower" : "followers"}{c.about ? ` · ${c.about}` : ""}</span></span>
          </button>
          {c.following ? <button type="button" onClick={() => onChannel(c.slug)} aria-label={`Open ${c.name}`} className="flex h-9 w-9 items-center justify-center rounded-full text-ab-muted"><ArrowRight className="h-5 w-5" /></button>
            : <button type="button" onClick={() => void follow(c)} className="h-9 shrink-0 rounded-full bg-ab-text px-4 text-[13px] font-bold text-ab-bg">Follow</button>}
        </div>
      ))}
      {list && !list.length ? <p className="px-4 py-4 text-[15px] text-ab-muted">{err ?? (q ? "No channels match your search." : "No channels yet. Yours can be the first.")}</p> : null}
    </div>
  );
}
