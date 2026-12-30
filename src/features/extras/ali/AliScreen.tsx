"use client";
// Ali — Alienbook's AI agent. Requests go to the `ali` Edge Function (keys and quotas are held there); the conversation is
// saved to the member's own history (oracle_messages, owner-only). Actions run only when the member presses them.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, AudioLines, Globe, ImagePlus, Lightbulb, Loader2, Mic, Newspaper, Palette, PenLine, Search, ShieldQuestion, Square, SquarePen, Users, X, type LucideIcon } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { QuotedPost } from "@/features/posts/QuotedPost";
import { useAuth } from "@/features/auth/AuthProvider";
import { getThread } from "@/lib/api";
import type { Post } from "@/lib/types";
import { errMessage, useAsync, useFeatureFlag } from "@/features/extras/shared/api";
import { Skeleton } from "@/features/extras/shared/ui";
import { AliLimit } from "./AliLimit";
import { AliMessage } from "./AliMessage";
import { AliText } from "./AliText";
import { VoiceMode } from "./VoiceMode";
import { AliError, askAli, clearHistory, getQuota, myHistory, shrinkPhoto, transcribe, type Answer, type Message, type Quota } from "./api";
import { withoutPartialMark } from "./markdown";
import { canListen, hush, record, say, unlockSpeaker, type Recording } from "./voice";

// A tap puts the words in the box and never sends them: requests are counted, so each one is the member's choice.
const STARTERS: { icon: LucideIcon; label: string; prompt: string }[] = [
  { icon: Newspaper, label: "What's new today", prompt: "What are the most important new stories on Alienbook today? Show me the best three." },
  { icon: Search, label: "Find an article", prompt: "Find me the best articles about " },
  { icon: Palette, label: "Make a picture", prompt: "Make a picture of a silent triangular craft above a desert at night, realistic, wide." },
  { icon: Globe, label: "Search the web", prompt: "Search the web: what is the latest official news about UAP?" },
  { icon: Users, label: "Find my people", prompt: "Which communities and members should I follow? Look at my profile first." },
  { icon: PenLine, label: "Write a post", prompt: "Write a post for me about " },
];
const ABOUT_POST: { icon: LucideIcon; label: string; prompt: string }[] = [
  { icon: Lightbulb, label: "Explain this", prompt: "Explain this post simply, with the background I need." },
  { icon: ShieldQuestion, label: "Check the claims", prompt: "Check the claims in this post. What is documented, what is only claimed, and what is wrong?" },
  { icon: Search, label: "Find related", prompt: "Find articles and posts on Alienbook related to this post." },
];
const PHOTO_TURNS = 3;    // follow-up questions that still see the photo

export function AliScreen() {
  const { user } = useAuth();
  const flag = useFeatureFlag("features.ali", false);
  const hist = useAsync(() => (user ? myHistory() : Promise.resolve([])), [user?.id]);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [post, setPost] = useState<Post | null>(null);
  const [live, setLive] = useState<{ step: string | null; text: string } | null>(null);
  const [voice, setVoice] = useState(false);
  const [mic, setMic] = useState<"off" | "on" | "busy">("off");
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [hasMic, setHasMic] = useState(false);
  const [here, setHere] = useState("/ali");
  const list = useRef<HTMLDivElement>(null), stick = useRef(true), talking = useRef(false), box = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null);
  const seen = useRef<{ photo: string; turns: number } | null>(null), rec = useRef<Recording | null>(null), stop = useRef<AbortController | null>(null), reading = useRef<string | null>(null);
  const on = flag === true && !!user, busy = live !== null, out = !!quota && quota.left < 1;

  useEffect(() => { setHasMic(canListen()); setHere(`/ali${window.location.search}`); return () => { hush(); rec.current?.cancel(); }; }, []);
  useEffect(() => { if (hist.data) setMsgs(hist.data); }, [hist.data]);
  useEffect(() => { if (user) getQuota().then((q) => setQuota((now) => now ?? q)).catch(() => {}); else setQuota(null); }, [user]);
  // "Ask Ali" on a brief arrives as ?ask=…, on a post as ?post=…. Both wait in the box, nothing is sent unasked.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search), ask = p.get("ask"), about = p.get("post");
    // Text from a private chat waits in this tab only, never in the address.
    let chat: string | null = null;
    try { chat = sessionStorage.getItem("ab_ask_ali"); sessionStorage.removeItem("ab_ask_ali"); } catch { /* nothing waiting */ }
    if (chat) setText(chat.slice(0, 1600));
    else if (ask) setText(ask.slice(0, 600));
    if (about && user) getThread(about).then((t) => { if (t.post && !t.post.deleted) setPost(t.post); else toast.error("This post is unavailable"); }).catch((e) => toast.error("Couldn't open the post", errMessage(e)));
  }, [user]);
  // A new turn scrolls to the end, and the view stays there while words, pictures and cards arrive, unless the member scrolls up.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    let last = window.scrollY;
    const near = () => {
      const y = window.scrollY;
      if (y < last - 2) stick.current = false;                     // only scrolling up lets go
      if (window.innerHeight + y > document.documentElement.scrollHeight - 80) stick.current = true;
      last = y;
    };
    const ro = new ResizeObserver(() => { if (stick.current && talking.current) window.scrollTo({ top: document.documentElement.scrollHeight }); });
    ro.observe(el);
    window.addEventListener("scroll", near, { passive: true });
    return () => { ro.disconnect(); window.removeEventListener("scroll", near); };
  }, []);
  talking.current = msgs.length > 0 || busy;
  useEffect(() => { if (msgs.length) { stick.current = true; window.scrollTo({ top: document.documentElement.scrollHeight }); } }, [msgs.length]);
  useEffect(() => { const el = box.current; if (el) { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 160)}px`; } }, [text]);

  const ask = useCallback(async (message: string, spoken = false): Promise<Answer> => {
    const now = new Date().toISOString(), id = `u-${now}`, sent = photo, about = post;
    const again = !sent && seen.current && seen.current.turns > 0 ? seen.current.photo : null;
    setMsgs((x) => [...x, { id, role: "user", content: message, created_at: now, photo: sent ?? undefined, extras: about ? { post: about.id } : null }]);
    setLive({ step: null, text: "" }); setPhoto(null); setPost(null);
    const ctl = (stop.current = new AbortController());
    try {
      const a = await askAli({ message, photo: sent ?? again, photo_again: !!again, post_id: about?.id ?? null, voice: spoken }, {
        step: (label) => setLive((l) => (l ? { ...l, step: label } : l)), text: (all) => setLive((l) => (l ? { ...l, text: all } : l)),
      }, ctl.signal);
      if (sent) seen.current = { photo: sent, turns: PHOTO_TURNS }; else if (seen.current) seen.current.turns--;
      if (a.extras.images?.length) seen.current = null;           // "change it" now means the new picture
      if (a.quota) setQuota(a.quota);
      setMsgs((x) => [...x, { id: a.id ?? `a-${Date.now()}`, role: "oracle", content: a.reply, created_at: new Date().toISOString(), extras: a.extras, saved: !!a.id }]);
      return a;
    } catch (e) {
      if (e instanceof AliError && e.quota) setQuota(e.quota);
      setMsgs((x) => x.filter((y) => y.id !== id)); setPhoto(sent); setPost(about);
      throw e;
    } finally { setLive(null); stop.current = null; }
  }, [photo, post]);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const m = text.trim() || (photo ? "What is in this photo?" : "");
    if (!m || busy || !on || out) return;
    setText("");
    try { await ask(m); }
    catch (err) {
      setText(m);
      if ((err as Error).name === "AbortError") { getQuota().then(setQuota).catch(() => {}); hist.reload(); setText(""); return; }
      if ((err as AliError).code !== "daily_limit") toast.error("Ali", (err as Error).message);
    }
  };
  const pick = (s: { prompt: string }) => { setText(s.prompt); requestAnimationFrame(() => { const el = box.current; el?.focus(); el?.setSelectionRange(s.prompt.length, s.prompt.length); }); };
  const addPhoto = async (f: File | undefined) => {
    if (!f) return;
    try { setPhoto(await shrinkPhoto(f)); box.current?.focus(); } catch { toast.error("This photo can't be opened", "Try a JPG, PNG or WebP picture."); }
  };
  const dictate = async () => {
    if (mic === "on") { rec.current?.stop(); return; }
    try { rec.current = await record({ autoStop: true }); } catch { toast.error("Microphone unavailable", "Allow microphone access for Alienbook in your browser."); return; }
    setMic("on");
    const sound = await rec.current.result;
    rec.current = null;
    if (!sound) { setMic("off"); return; }
    setMic("busy");
    try { const t = await transcribe(sound); setText((x) => (x ? `${x.trimEnd()} ${t}` : t)); box.current?.focus(); }
    catch (e) { toast.error("Couldn't hear that", (e as Error).message); }
    finally { setMic("off"); }
  };
  const listen = useCallback((m: Message) => {
    const again = reading.current === m.id;
    hush();
    reading.current = again ? null : m.id; setSpeaking(reading.current);
    if (again) return;
    unlockSpeaker();
    void say(m.saved ? m.id : null, m.content).finally(() => { if (reading.current === m.id) { reading.current = null; setSpeaking(null); } });
  }, []);
  const closeVoice = useCallback(() => setVoice(false), []);   // an answer on its way still lands in the chat
  const icon = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ab-ink transition-colors hover:bg-ab-accent/10 disabled:opacity-40";

  return (
    <main className="flex min-h-screen flex-col border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 flex min-h-[53px] items-center justify-between gap-2 border-b border-ab-line bg-ab-bg/80 px-4 py-2 backdrop-blur-xl md:top-0">
        <div className="flex min-w-0 items-center gap-2.5"><AliGlyph size={38} /><div className="min-w-0"><h1 className="text-[18px] font-bold leading-5 text-ab-text">Ali</h1><p className="truncate text-[12px] text-ab-muted">AI agent · can be wrong</p></div></div>
        <div className="flex items-center gap-1">
          {on && quota ? <span className="rounded-full border border-ab-line px-2.5 py-1 text-[12px] font-semibold tabular-nums text-ab-text2">{quota.left} of {quota.limit} left today</span> : null}
          {msgs.length ? <button onClick={() => setConfirm(true)} aria-label="New chat" className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><SquarePen className="h-4 w-4" strokeWidth={2} /><span className="hidden sm:inline">New chat</span></button> : null}
        </div>
      </div>

      <div ref={list} className="mx-auto w-full max-w-[720px] flex-1 px-4 py-5">
        {!msgs.length && !busy && !(hist.loading && user) && !hist.error ? (
          <div className="flex flex-col items-center pt-6 text-center">
            <AliGlyph size={104} />
            <h2 className="mt-4 text-[30px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">What can I do for you?</h2>
            <p className="mt-1.5 max-w-[460px] text-[15px] leading-6 text-ab-text2">Ask anything, in any language. I search Alienbook and the web, look at photos, make pictures, write, and get things ready in your account. I ask before I do anything.</p>
            {flag === false ? <p role="status" className="mt-5 rounded-2xl border border-ab-line bg-ab-surf px-4 py-3 text-[14px] text-ab-muted">Ali is switched off right now. Nothing you type is sent.</p> : null}
            {!user ? <Link href={`/auth?next=${encodeURIComponent(here)}`} className="mt-5 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent">Sign in to talk with Ali</Link> : null}
            {!post ? (
              <div className="mt-6 grid w-full grid-cols-2 gap-2 sm:grid-cols-3">
                {STARTERS.map((s) => (
                  <button key={s.label} type="button" disabled={!on || out} onClick={() => pick(s)} className="flex items-center gap-2.5 rounded-2xl border border-ab-line bg-ab-surf p-3.5 text-left transition-colors hover:border-ab-accent disabled:opacity-50">
                    <s.icon className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={1.9} /><span className="text-[14px] font-semibold leading-[18px] text-ab-text">{s.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
            {on && hasMic && !out ? <button type="button" onClick={() => { unlockSpeaker(); setVoice(true); }} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-ab-line bg-ab-surf text-[15px] font-bold text-ab-text transition-colors hover:border-ab-accent"><AudioLines className="h-5 w-5 text-ab-ink" />Talk with Ali</button> : null}
          </div>
        ) : hist.error && !msgs.length ? <EmptyState tone="error" title="History didn't load" body={hist.error} action="Try again" onAction={hist.reload} /> : (
          <ol className="space-y-6">
            {msgs.map((m) => <AliMessage key={m.id} m={m} speaking={speaking === m.id} onSpeak={listen} />)}
            {live ? (
              <li className="flex gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center"><AliGlyph size={30} /></span>
                <div className="min-w-0 flex-1 pt-1.5">
                  {live.text ? <AliText text={withoutPartialMark(live.text)} /> : <p role="status" className="flex items-center gap-2 text-[15px] leading-5 text-ab-muted"><Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />{live.step ?? "Thinking"}</p>}
                </div>
              </li>
            ) : null}
          </ol>
        )}
        {hist.loading && !hist.data && user ? <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-16" /></div> : null}
        {on && out && user && !busy ? <div className="mt-6"><AliLimit quota={quota!} userId={user.id} /></div> : null}
      </div>

      <form onSubmit={send} className="sticky bottom-[calc(58px+env(safe-area-inset-bottom))] z-10 border-t border-ab-line bg-ab-bg/90 px-3 py-3 backdrop-blur-xl md:bottom-0 md:px-4">
        <div className="mx-auto max-w-[720px]">
          {post ? (
            <div className="mb-2">
              <div className="relative max-h-44 overflow-hidden rounded-2xl"><QuotedPost post={post} />
                <button type="button" onClick={() => setPost(null)} aria-label="Remove the post" className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-ab-surf2 text-ab-text"><X className="h-4 w-4" /></button></div>
              <div className="ab-noscroll mt-2 flex gap-2 overflow-x-auto">{ABOUT_POST.map((s) => <button key={s.label} type="button" onClick={() => pick(s)} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-ab-line2 px-3 text-[14px] font-semibold text-ab-text hover:border-ab-accent"><s.icon className="h-4 w-4 text-ab-ink" />{s.label}</button>)}</div>
            </div>
          ) : null}
          <div className="rounded-[26px] border border-ab-line2 bg-ab-surf2 p-1.5 focus-within:border-ab-accent">
            {photo ? <div className="relative mb-1 ml-1.5 mt-1.5 inline-block"><img src={photo} alt="Your photo, ready to send" className="h-20 w-20 rounded-xl object-cover" /><button type="button" onClick={() => setPhoto(null)} aria-label="Remove the photo" className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border border-ab-line2 bg-ab-bg text-ab-text"><X className="h-3.5 w-3.5" /></button></div> : null}
            <div className="flex items-end gap-0.5">
              <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ""; }} />
              <button type="button" disabled={!on || out} onClick={() => file.current?.click()} aria-label="Add a photo" title="Add a photo" className={icon}><ImagePlus className="h-5 w-5" strokeWidth={1.9} /></button>
              <label htmlFor="ali-input" className="sr-only">Message Ali</label>
              <textarea id="ali-input" ref={box} dir="auto" rows={1} value={text} disabled={!on || out} maxLength={4000} onChange={(e) => setText(e.target.value)}
                onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); void addPhoto(f); } }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
                placeholder={!user ? "Sign in to talk with Ali" : flag === false ? "Ali is switched off" : out ? "No requests left today" : mic === "on" ? "Listening…" : "Ask anything"}
                className="max-h-40 min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2 text-[16px] leading-6 text-ab-text placeholder:text-ab-muted outline-none! disabled:cursor-not-allowed" />
              {hasMic ? <button type="button" disabled={!on || out || busy || mic === "busy"} onClick={dictate} aria-pressed={mic === "on"} aria-label={mic === "on" ? "Stop and write it" : "Dictate"} title="Dictate" className={`${icon} ${mic === "on" ? "bg-ab-danger text-white hover:bg-ab-danger" : ""}`}>{mic === "busy" ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" /> : mic === "on" ? <Square className="h-4 w-4" fill="currentColor" /> : <Mic className="h-5 w-5" strokeWidth={1.9} />}</button> : null}
              {busy ? <button type="button" onClick={() => stop.current?.abort()} aria-label="Stop waiting" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-text text-ab-bg"><Square className="h-4 w-4" fill="currentColor" /></button>
                : !text.trim() && !photo && hasMic ? <button type="button" disabled={!on || out || mic !== "off"} onClick={() => { unlockSpeaker(); setVoice(true); }} aria-label="Talk with Ali" title="Talk with Ali" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent disabled:opacity-40"><AudioLines className="h-5 w-5" strokeWidth={2.25} /></button>
                : <button type="submit" disabled={!on || out || (!text.trim() && !photo)} aria-label="Send" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent disabled:opacity-40"><ArrowUp className="h-5 w-5" strokeWidth={2.25} /></button>}
            </div>
          </div>
        </div>
      </form>

      {voice ? <VoiceMode ask={(m) => ask(m, true)} step={live?.step ?? null} left={quota?.left ?? null} onClose={closeVoice} /> : null}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Start a new chat?" body="Your saved conversation with Ali is deleted for good. Pictures you already posted stay." confirmLabel="Clear and start over" danger
        onConfirm={async () => { if (!user) return; try { await clearHistory(user.id); setMsgs([]); seen.current = null; toast("New chat started"); } catch (e) { toast.error("Couldn't clear history", errMessage(e)); } }} />
    </main>
  );
}
