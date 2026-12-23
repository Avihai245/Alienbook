"use client";
import { Portal } from "./Portal";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, ImagePlus, Link as LinkIcon, MessageSquare, Send, Sparkles, X, Trash2 } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { createTransmission, uploadMedia } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import { siteUrl } from "@/lib/site";
import type { AppError } from "@/lib/errors";
import { addRule, createCommunity, isSlugTaken, postWelcome } from "./api";
import { ACCENTS, COVER_PRESETS, CosmicArt, coverBackground, initialOf } from "./art";
import type { CoverPreset, Visibility } from "./types";

// Categories, name ideas, rule presets and copy from the design's Community studio (script L5076-5081).
const CATS: Record<string, [string, string, string[]]> = {
  Awakening: ["Awakening", "A calm place to share awakening experiences, questions and the practices that help.", ["First Light", "The Awakening Table", "Soft Awakening"]],
  Healing: ["Healing", "A supportive circle for healing practices, sound, breath and rest.", ["The Healing Hearth", "Slow Healing", "Resonance Room"]],
  Sound: ["Sound", "Singing bowls, tuning and listening practices for anyone curious about sound.", ["Low Hum", "The Sound Garden", "Tone Circle"]],
  Dreams: ["Dreams", "Share dreams, decode symbols and compare notes on lucid practice.", ["Dreamwalkers", "Night Letters", "The Dream Journal"]],
  Astrology: ["Astrology", "Charts, cycles and cosmic weather explained in plain language.", ["Star Charts", "The Moon Room", "Sky Notes"]],
  Nature: ["Nature", "Walks, plants, seasons and the grounding that comes from being outside.", ["Rooted", "The Green Hour", "Wild Quiet"]],
  Learning: ["Learning", "A study group for people who like to learn together and share what works.", ["The Study Circle", "Deep Notes", "Curious Minds"]],
  "Love and dating": ["Love and dating", "Real talk about connection, dating and building loving relationships.", ["Open Hearts", "The Love Lounge", "Soul Meets"]],
  Business: ["Business", "Creators and founders sharing wins, lessons and honest numbers.", ["Builders Circle", "The Founder Room", "Make It Real"]],
  Humor: ["Humor", "Memes and good laughs for people who take the path lightly.", ["Cosmic Comedy", "Light Relief", "The Laugh Track"]],
  Local: ["Local", "Meet people nearby. Plan walks, circles and gatherings.", ["Nearby People", "The Local Circle", "City Lights"]],
};
const RULES = ["Be kind and respectful", "No spam or self-promotion without context", "Share from your own experience", "No medical or financial advice",
  "Stay on topic", "Keep personal stories private", "Credit the source", "No hate or harassment"];
const VIS: { key: Visibility; label: string; sub: string }[] = [
  { key: "public", label: "Public", sub: "Anyone can read and join" },
  { key: "restricted", label: "Approval", sub: "Anyone can read, moderators approve members" },
  { key: "private", label: "Private", sub: "Only approved members see posts" },
];
const STEPS = ["", "Idea", "Look", "Culture", "Launch", "Live"];

export const slugify = (n: string) => n.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 41).replace(/-+$/, "");
const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,40}$/;

type Form = {
  step: number; cat: string; name: string; slug: string; slugEdited: boolean; desc: string; topic: string;
  cover: CoverPreset; color: string; coverFile: File | null; avatarFile: File | null;
  rules: string[]; welcome: string; vis: Visibility; wpost: boolean; announce: boolean;
};
const blank = (): Form => ({ step: 1, cat: "", name: "", slug: "", slugEdited: false, desc: "", topic: "", cover: "aurora", color: "#d3f82b", coverFile: null, avatarFile: null,
  rules: ["Be kind and respectful", "Share from your own experience"], welcome: "", vis: "public", wpost: true, announce: true });

const input = "h-11 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[16px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent";
const label = "mb-1.5 block text-[13px] font-semibold text-ab-text";

export function CreateCommunityModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const router = useRouter();
  const [f, setF] = useState<Form>(blank);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ slug: string; name: string; desc: string } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>("input,button")?.focus(), 30);
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const coverPreview = useMemo(() => (f.coverFile ? URL.createObjectURL(f.coverFile) : null), [f.coverFile]);
  const avatarPreview = useMemo(() => (f.avatarFile ? URL.createObjectURL(f.avatarFile) : null), [f.avatarFile]);
  useEffect(() => () => { if (coverPreview) URL.revokeObjectURL(coverPreview); }, [coverPreview]);
  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);

  if (!open) return null;
  function close() { onClose(); setTimeout(() => { setF(blank()); setDone(null); setErr(""); }, 200); }

  const st = done ? 5 : f.step;
  const nameOk = f.name.trim().length >= 3 && f.name.trim().length <= 60;
  const v1 = nameOk && f.desc.trim().length >= 10 && SLUG_RE.test(f.slug);
  const welcomeFor = () => `Welcome to ${f.name.trim() || "the community"}. This is a space for ${(f.cat || "sharing").toLowerCase()}. Introduce yourself below: who you are and what brought you here.`;
  const welcome = f.welcome || welcomeFor();
  const link = done ? `${siteUrl()}/communities/${done.slug}` : "";

  const pickFile = (kind: "coverFile" | "avatarFile") => (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type)) { toast.error("Unsupported image", "Use JPG, PNG, WebP or GIF."); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error("Image too large", "Images up to 10 MB."); return; }
    set({ [kind]: file } as Partial<Form>);
  };

  async function next() {
    if (busy) return;
    setErr("");
    if (st === 1) {
      if (!v1) return;
      setBusy(true);
      try { if (await isSlugTaken(f.slug)) { setErr("That address is taken. Try another."); return; } } catch { /* the insert re-checks */ }
      finally { setBusy(false); }
    }
    setF((x) => ({ ...x, step: Math.min(4, x.step + 1) }));
  }

  async function create() {
    if (!user || !v1 || busy) return;
    setBusy(true); setErr("");
    try {
      const cover_url = f.coverFile ? await uploadMedia(user.id, f.coverFile, "post-media") : null;
      const avatar_url = f.avatarFile ? await uploadMedia(user.id, f.avatarFile, "post-media") : null;
      const c = await createCommunity(user.id, {
        slug: f.slug, name: f.name.trim(), description: f.desc.trim() || null, topic: (f.topic || f.cat).trim() || null,
        visibility: f.vis, accent: f.color, cover_preset: f.cover, cover_url, avatar_url,
      });
      // Follow-ups are real writes; a failure here must not hide that the community exists.
      const problems: string[] = [];
      for (const [i, r] of f.rules.entries()) { try { await addRule(c.id, r, null, i + 1); } catch { problems.push("rules"); break; } }
      if (f.wpost && welcome.trim()) { try { await postWelcome(user.id, c.id, welcome.trim()); } catch { problems.push("welcome post"); } }
      if (f.announce) {
        try { await createTransmission(user.id, { content: `I just started ${f.name.trim()} on Alienbook. ${f.desc.trim()}\n\n${siteUrl()}/communities/${c.slug}`.slice(0, 2200), visibility: "public" }); }
        catch { problems.push("announcement"); }
      }
      if (problems.length) toast.error("Community created", `We couldn't add the ${problems.join(" and ")}. You can do it from Moderation.`);
      setDone({ slug: c.slug, name: f.name.trim(), desc: f.desc.trim() });
    } catch (e) {
      const m = (e as AppError).message;
      setErr(m);
      if (/address|taken|slug/i.test(m)) set({ step: 1 });
    } finally { setBusy(false); }
  }

  const copy = async () => { try { await navigator.clipboard.writeText(link); toast("Invite link copied"); } catch { toast.error("Couldn't copy the link"); } };
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: done?.name, text: done?.desc, url: link }); } catch { /* dismissed */ } }
    else void copy();
  };

  const prev = { name: f.name.trim() || "Your community", desc: f.desc.trim() || "Say what it is about.", style: { background: coverBackground(f.cover, f.color) } };
  const toggle = (on: boolean) => (
    <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-ab-accent" : "bg-ab-line2"}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} /></span>
  );

  return (
    <Portal><div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/70" onClick={close} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Create a community" className="relative flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-ab-line bg-ab-bg sm:rounded-3xl">
        <div className="flex items-center gap-3 border-b border-ab-line px-5 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-ab-ink">Community studio · {STEPS[st]}</p>
            {st !== 5 ? <div className="mt-2 flex gap-1.5" aria-hidden>{[1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= st ? "bg-ab-accent" : "bg-ab-surf2"}`} />)}</div> : null}
          </div>
          <button onClick={close} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08] hover:text-ab-text"><X className="h-5 w-5" strokeWidth={2} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          {st === 1 ? (
            <>
              <h3 className="text-[26px] font-extrabold leading-8 text-ab-text">What will it be about?</h3>
              <p className="mt-1 text-[14px] text-ab-muted">Pick a topic and we will start the details for you. You can create up to 3 communities a day.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {Object.keys(CATS).map((k) => (
                  <button key={k} type="button" aria-pressed={f.cat === k} onClick={() => set({ cat: k, topic: f.topic || CATS[k][0], desc: f.desc || CATS[k][1] })}
                    className={`h-9 rounded-full border px-3.5 text-[13px] font-semibold ${f.cat === k ? "border-ab-accent bg-ab-accent/15 text-ab-ink" : "border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"}`}>{k}</button>
                ))}
              </div>
              <div className="mt-5">
                <label className={label} htmlFor="cc-name">Name</label>
                <input id="cc-name" value={f.name} maxLength={60} placeholder="Dreamwalkers" className={input}
                  onChange={(e) => set({ name: e.target.value, slug: f.slugEdited ? f.slug : slugify(e.target.value) })} />
                {f.cat ? <div className="mt-2 flex flex-wrap gap-1.5">{CATS[f.cat][2].map((n) => (
                  <button key={n} type="button" onClick={() => set({ name: n, slug: f.slugEdited ? f.slug : slugify(n) })} className="rounded-full bg-ab-surf2 px-3 py-1 text-[13px] text-ab-text2 hover:bg-ab-text/[0.1]">{n}</button>
                ))}</div> : null}
              </div>
              <div className="mt-4">
                <label className={label} htmlFor="cc-slug">Address</label>
                <div className="flex h-11 items-center rounded-xl border border-ab-line2 px-3 focus-within:border-ab-accent">
                  <span className="shrink-0 text-[14px] text-ab-muted">/communities/</span>
                  <input id="cc-slug" value={f.slug} maxLength={41} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""), slugEdited: true })}
                    className="min-w-0 flex-1 bg-transparent text-[16px] text-ab-text outline-none" aria-describedby="cc-slug-hint" />
                </div>
                <p id="cc-slug-hint" className={`mt-1.5 text-[12px] ${f.slug && !SLUG_RE.test(f.slug) ? "text-ab-danger" : "text-ab-muted"}`}>3–41 lowercase letters, numbers or dashes. It can&apos;t be changed later.</p>
              </div>
              <div className="mt-4">
                <label className={label} htmlFor="cc-desc">Describe it</label>
                <textarea dir="auto" id="cc-desc" value={f.desc} maxLength={500} rows={3} onChange={(e) => set({ desc: e.target.value })} placeholder="Who is it for and what do you share?"
                  className="w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" />
                <p className="text-right text-[12px] text-ab-muted">{f.desc.trim().length < 10 ? "At least 10 characters · " : ""}{f.desc.length}/500</p>
              </div>
              <div className="mt-2">
                <label className={label} htmlFor="cc-topic">Topic</label>
                <input id="cc-topic" value={f.topic} maxLength={40} onChange={(e) => set({ topic: e.target.value })} placeholder="Dreams" className={input} />
              </div>
            </>
          ) : null}

          {st === 2 ? (
            <>
              <h3 className="text-[26px] font-extrabold leading-8 text-ab-text">Make it look official</h3>
              <p className="mt-1 text-[14px] text-ab-muted">Pick a cover and a color. This is what people see first.</p>
              <div className="relative mt-4 overflow-hidden rounded-2xl border border-ab-line" style={prev.style}>
                {coverPreview ? <img src={coverPreview} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <CosmicArt seed={f.slug || "preview"} color={f.color} preset={f.cover} className="absolute inset-0 h-full w-full opacity-90 mix-blend-screen" />}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                <div className="relative flex items-end gap-3 p-5 pt-14">
                  {avatarPreview ? <img src={avatarPreview} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover" /> :
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-[26px] font-extrabold" style={{ background: f.color, color: "#0a0a0a" }}>{initialOf(f.name || "Y")}</span>}
                  <div className="min-w-0"><p className="truncate text-[22px] font-extrabold leading-6 text-white">{prev.name}</p><p className="line-clamp-1 text-[13px] text-white/75">{prev.desc}</p></div>
                </div>
              </div>
              <p className="mb-2 mt-5 text-[13px] font-semibold text-ab-text">Cover</p>
              <div className="grid grid-cols-3 gap-2">
                {COVER_PRESETS.map((c) => (
                  <button key={c.key} type="button" aria-pressed={!f.coverFile && f.cover === c.key} onClick={() => set({ cover: c.key, coverFile: null })}
                    style={{ background: coverBackground(c.key, f.color) }}
                    className={`h-16 rounded-xl border-2 p-1.5 text-left text-[11px] font-bold text-white ${!f.coverFile && f.cover === c.key ? "border-ab-accent" : "border-transparent"}`}>{c.label}</button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <label className={`flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-[13px] font-bold ${f.coverFile ? "border-ab-accent text-ab-ink" : "border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"}`}>
                  <ImagePlus className="h-4 w-4" />{f.coverFile ? "Cover photo selected" : "Upload a cover photo"}
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="sr-only" onChange={pickFile("coverFile")} />
                </label>
                {f.coverFile ? <button type="button" onClick={() => set({ coverFile: null })} className="flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-ab-muted hover:text-ab-danger"><Trash2 className="h-4 w-4" />Remove</button> : null}
                <label className={`flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-[13px] font-bold ${f.avatarFile ? "border-ab-accent text-ab-ink" : "border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"}`}>
                  <ImagePlus className="h-4 w-4" />{f.avatarFile ? "Picture selected" : "Community picture"}
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="sr-only" onChange={pickFile("avatarFile")} />
                </label>
              </div>
              <p className="mb-2 mt-5 text-[13px] font-semibold text-ab-text">Color</p>
              <div className="flex flex-wrap gap-2.5">
                {ACCENTS.map((c) => (
                  <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={f.color === c} onClick={() => set({ color: c })} className="h-9 w-9 rounded-full"
                    style={{ background: c, boxShadow: f.color === c ? `0 0 0 2px var(--ab-bg), 0 0 0 4px ${c}` : "none" }} />
                ))}
              </div>
            </>
          ) : null}

          {st === 3 ? (
            <>
              <h3 className="text-[26px] font-extrabold leading-8 text-ab-text">Set the culture</h3>
              <p className="mt-1 text-[14px] text-ab-muted">Clear rules and a warm welcome make people stay.</p>
              <p className="mb-2 mt-4 text-[13px] font-semibold text-ab-text">Rules</p>
              <div className="space-y-1.5">
                {RULES.map((r) => { const on = f.rules.includes(r); return (
                  <button key={r} type="button" role="checkbox" aria-checked={on} onClick={() => set({ rules: on ? f.rules.filter((x) => x !== r) : [...f.rules, r] })}
                    className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[14px] ${on ? "border-ab-accent bg-ab-accent/10 text-ab-text" : "border-ab-line text-ab-text2 hover:bg-ab-text/[0.04]"}`}>
                    <Check className={`h-4 w-4 shrink-0 ${on ? "text-ab-ink" : "text-transparent"}`} strokeWidth={2.5} />{r}
                  </button>); })}
              </div>
              <label className={`${label} mt-5`} htmlFor="cc-welcome">Welcome message</label>
              <textarea dir="auto" id="cc-welcome" value={welcome} maxLength={400} rows={3} onChange={(e) => set({ welcome: e.target.value })}
                className="w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none focus:border-ab-accent" />
              <p className="mb-2 mt-5 text-[13px] font-semibold text-ab-text">Who can join</p>
              <div role="radiogroup" aria-label="Who can join" className="grid gap-2 sm:grid-cols-3">
                {VIS.map((v) => (
                  <button key={v.key} type="button" role="radio" aria-checked={f.vis === v.key} onClick={() => set({ vis: v.key, announce: v.key === "private" ? false : f.announce })}
                    className={`rounded-xl border p-3 text-left ${f.vis === v.key ? "border-ab-accent bg-ab-accent/10" : "border-ab-line hover:bg-ab-text/[0.04]"}`}>
                    <span className="block text-[15px] font-bold text-ab-text">{v.label}</span><span className="block text-[12px] leading-4 text-ab-muted">{v.sub}</span>
                  </button>
                ))}
              </div>
              {f.vis === "private" ? <p className="mt-2 text-[12px] text-ab-muted">A private community can&apos;t be made public later: its posts are shared with members only.</p> : null}
            </>
          ) : null}

          {st === 4 ? (
            <>
              <h3 className="text-[26px] font-extrabold leading-8 text-ab-text">Ready to launch</h3>
              <p className="mt-1 text-[14px] text-ab-muted">Here is how it will look in Communities.</p>
              <div className="mt-4 overflow-hidden rounded-2xl border border-ab-line bg-ab-surf">
                <div className="relative h-24 overflow-hidden" style={prev.style}>
                  {coverPreview ? <img src={coverPreview} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <CosmicArt seed={f.slug || "preview"} color={f.color} preset={f.cover} className="absolute inset-0 h-full w-full opacity-90 mix-blend-screen" />}
                </div>
                <div className="p-4">
                  <p className="flex items-center gap-2 text-[18px] font-extrabold text-ab-text"><span className="h-2.5 w-2.5 rounded-full" style={{ background: f.color }} />{prev.name}</p>
                  <p className="mt-1 text-[14px] leading-5 text-ab-muted">{prev.desc}</p>
                  <p className="mt-2 text-[12px] text-ab-text2">1 member · {f.rules.length} {f.rules.length === 1 ? "rule" : "rules"} · {VIS.find((v) => v.key === f.vis)?.label}</p>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                <button type="button" role="switch" aria-checked={f.wpost} onClick={() => set({ wpost: !f.wpost })} className="flex w-full items-center justify-between gap-3 rounded-xl border border-ab-line px-3 py-3 text-left">
                  <span><span className="block text-[15px] font-semibold text-ab-text">Post the welcome message</span><span className="block text-[13px] text-ab-muted">Your first post in the community, pinned to the top</span></span>{toggle(f.wpost)}
                </button>
                <button type="button" role="switch" aria-checked={f.announce} onClick={() => set({ announce: !f.announce })} className="flex w-full items-center justify-between gap-3 rounded-xl border border-ab-line px-3 py-3 text-left">
                  <span><span className="block text-[15px] font-semibold text-ab-text">Announce to my followers</span><span className="block text-[13px] text-ab-muted">One public post on your profile with the invite link</span></span>{toggle(f.announce)}
                </button>
              </div>
            </>
          ) : null}

          {st === 5 && done ? (
            <>
              <div className="text-center">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><Sparkles className="h-8 w-8" strokeWidth={1.75} /></span>
                <h3 className="mt-4 text-[26px] font-extrabold leading-8 text-ab-text">{done.name} is live</h3>
                <p className="mt-1 text-[14px] text-ab-muted">Invite your first members now. Early members shape the culture.</p>
              </div>
              <div className="mt-5 rounded-xl border border-ab-line bg-ab-surf px-3 py-2.5"><p className="truncate font-mono text-[13px] text-ab-text2">{link}</p></div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button onClick={copy} className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><LinkIcon className="h-4 w-4" />Copy</button>
                <button onClick={share} className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Send className="h-4 w-4" />Send</button>
                <a href={`https://wa.me/?text=${encodeURIComponent(`Join ${done.name} on Alienbook ${link}`)}`} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-ab-line2 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><MessageSquare className="h-4 w-4" />WhatsApp</a>
              </div>
            </>
          ) : null}
          {err ? <p role="alert" className="mt-3 text-[14px] text-ab-danger">{err}</p> : null}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-ab-line px-5 py-3">
          {st > 1 && st < 5 ? <button onClick={() => { setErr(""); setF((x) => ({ ...x, step: Math.max(1, x.step - 1) })); }} className="h-11 rounded-full px-5 text-[15px] font-bold text-ab-muted hover:text-ab-text">Back</button> : null}
          <span className="flex-1" />
          {st === 5 && done ? <button onClick={() => { const s = done.slug; close(); router.push(`/communities/${s}`); }} className="h-11 rounded-full bg-ab-accent px-7 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Open my community</button> : null}
          {st < 4 ? <button onClick={next} disabled={busy || (st === 1 && !v1)} className="h-11 rounded-full bg-ab-accent px-7 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-40">Continue</button> : null}
          {st === 4 ? <button onClick={create} disabled={!v1 || busy} className="h-11 rounded-full bg-ab-accent px-7 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-40">{busy ? "Launching…" : "Launch community"}</button> : null}
        </div>
      </div>
    </div></Portal>
  );
}
