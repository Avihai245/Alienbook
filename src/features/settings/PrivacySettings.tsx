"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { X, ChevronRight, Ban } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import { listMySafety, savePrivacy, setMute } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import type { PrivacySettings as PS } from "@/lib/types";
import { Help, RadioRows, SectionTitle, SettingsPage, ToggleRow, input, primaryBtn } from "./ui";

const DEFAULTS: PS = {
  protected_account: false, who_can_reply: "everyone", who_can_mention: "everyone", who_can_tag: "everyone", who_can_dm: "everyone",
  find_by_email: true, find_by_handle: true, show_in_search: true, show_in_suggestions: true, hide_sensitive: true, muted_words: [],
  personalized_ads: true, activity_tracking: true, default_post_audience: "everyone",
};
type Who = "everyone" | "following" | "nobody";
const who = (noun: string, nobody: string): { value: Who; label: string; sub?: string }[] => [
  { value: "everyone", label: "Everyone" },
  { value: "following", label: "Only beings you follow", sub: `Anyone you don't follow can't ${noun}.` },
  { value: "nobody", label: nobody },
];

/** /settings/privacy — every privacy_settings field plus muted words (set_mute keyword). */
export function PrivacySettings() {
  const { user, profile, refreshProfile } = useAuth();
  const [s, setS] = useState<PS>(DEFAULTS);
  const [saving, setSaving] = useState<string | null>(null);
  const [confirmUnprotect, setConfirmUnprotect] = useState(false);
  const [words, setWords] = useState<string[] | null>(null);
  const [word, setWord] = useState("");

  useEffect(() => { if (profile) setS({ ...DEFAULTS, ...(profile.privacy ?? {}) }); }, [profile]);
  useEffect(() => { if (user) listMySafety().then((r) => setWords(r.muted_keywords)).catch(() => setWords([])); }, [user]);

  const save = async <K extends keyof PS>(key: K, value: PS[K], okMsg?: string) => {
    if (!user) return;
    const prev = s[key];
    setS((x) => ({ ...x, [key]: value }));
    setSaving(key as string);
    try {
      await savePrivacy(user.id, { [key]: value });
      void refreshProfile();
      toast(okMsg ?? "Saved");
    } catch (e) {
      setS((x) => ({ ...x, [key]: prev }));
      toast.error("Couldn't save", (e as AppError).message);
    } finally { setSaving(null); }
  };

  const addWord = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = word.trim().toLowerCase();
    if (!w) return;
    if (w.length > 100) { toast.error("Keep muted words under 100 characters"); return; }
    if (words?.includes(w)) { toast("Already muted"); setWord(""); return; }
    try { await setMute("keyword", w, true); setWords((x) => [...(x ?? []), w]); setWord(""); toast(`Muted “${w}”`, "Transmissions containing it are hidden from your feeds and search."); }
    catch (err) { toast.error("Couldn't mute word", (err as AppError).message); }
  };
  const removeWord = async (w: string) => {
    try { await setMute("keyword", w, false); setWords((x) => x?.filter((y) => y !== w) ?? null); toast(`Unmuted “${w}”`); }
    catch (err) { toast.error("Couldn't unmute", (err as AppError).message); }
  };

  const busy = (k: string) => saving === k;
  return (
    <SettingsPage title="Privacy and safety" sub="Settings">
      <SectionTitle first>Audience</SectionTitle>
      <ToggleRow label="Protect your account" checked={s.protected_account} disabled={busy("protected_account")}
        sub="Only approved followers see your transmissions and follow lists. New followers must send a request, which you approve in Notifications. Your profile (name, bio, picture) stays visible."
        onChange={(v) => (v ? save("protected_account", true, "Your account is protected") : setConfirmUnprotect(true))} />
      <RadioRows label="Default audience for new transmissions" value={(s.default_post_audience === "followers" ? "followers" : "everyone") as "everyone" | "followers"} disabled={busy("default_post_audience")}
        onChange={(v) => save("default_post_audience", v)}
        options={[{ value: "everyone", label: "Everyone", sub: "Anyone on or off Alienbook (protected accounts: approved followers)" }, { value: "followers", label: "Followers only" }]} />
      <Help>You can change the audience on each transmission in the composer. Photos and videos are served from links that anyone holding the link can open.</Help>

      <SectionTitle>Interactions</SectionTitle>
      <RadioRows label="Who can reply to your transmissions" value={s.who_can_reply as Who} disabled={busy("who_can_reply")} onChange={(v) => save("who_can_reply", v)} options={who("reply", "Only you")} />
      <RadioRows label="Who can mention you" value={s.who_can_mention as Who} disabled={busy("who_can_mention")} onChange={(v) => save("who_can_mention", v)} options={who("notify you with a mention", "No one")} />
      <RadioRows label="Who can message you" value={s.who_can_dm as Who} disabled={busy("who_can_dm")} onChange={(v) => save("who_can_dm", v)} options={who("start a conversation with you", "No one")} />
      <Help>Messages from beings outside this setting are refused. Messages from beings you don&apos;t follow arrive as requests you can accept or decline.</Help>

      <SectionTitle>Discoverability</SectionTitle>
      <ToggleRow label="Show me in search results" checked={s.show_in_search} disabled={busy("show_in_search")} onChange={(v) => save("show_in_search", v)}
        sub="When off, your profile doesn't appear when others search names, @handles or browse tribes. People with a direct link can still open your profile." />
      <ToggleRow label="Suggest my account to others" checked={s.show_in_suggestions} disabled={busy("show_in_suggestions")} onChange={(v) => save("show_in_suggestions", v)}
        sub="Include you in “Who to follow” and “Beings to follow”." />

      <SectionTitle>Content you see</SectionTitle>
      <ToggleRow label="Hide sensitive media" checked={s.hide_sensitive} disabled={busy("hide_sensitive")} onChange={(v) => save("hide_sensitive", v)}
        sub="Saved to your account. Alienbook doesn't label sensitive media yet; when labels arrive, media marked sensitive will be blurred for you while this is on." />

      <SectionTitle id="ads">Ads</SectionTitle>
      <ToggleRow label="Personalized ads" checked={s.personalized_ads} disabled={busy("personalized_ads")}
        onChange={(v) => save("personalized_ads", v, v ? "Personalized ads are on" : "Personalized ads are off")}
        sub="Lets advertisers reach you by your lineage, your communities, hashtags in your public transmissions and the location on your profile. When off, you can still see Sponsored cards, but only ones shown to everyone on Alienbook." />

      <SectionTitle id="muted-words">Muted words</SectionTitle>
      <Help>Transmissions containing a muted word or phrase are hidden from your feeds, search and Explore. Matching ignores upper and lower case.</Help>
      <form onSubmit={addWord} className="flex flex-col gap-2 px-4 pb-2 sm:flex-row">
        <label className="sr-only" htmlFor="mute-word">Word or phrase to mute</label>
        <input id="mute-word" value={word} onChange={(e) => setWord(e.target.value.slice(0, 100))} placeholder="Word, phrase or #hashtag" className={input} />
        <button disabled={!word.trim()} className={`${primaryBtn} shrink-0`}>Mute</button>
      </form>
      {words === null ? null : words.length === 0 ? <Help>You haven&apos;t muted any words.</Help> : (
        <ul className="flex flex-wrap gap-2 px-4 pb-2" aria-label="Muted words">
          {words.map((w) => (
            <li key={w} className="inline-flex h-9 items-center gap-1 rounded-full border border-ab-line2 pl-3.5 pr-1 text-[14px] font-semibold text-ab-text">
              {w}<button onClick={() => removeWord(w)} aria-label={`Unmute ${w}`} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-ab-text/[0.08]"><X className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}

      <SectionTitle>Blocked and muted beings</SectionTitle>
      <Link href="/settings/blocked" className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
        <Ban className="h-5 w-5 text-ab-muted" strokeWidth={1.75} /><span className="flex-1 text-[15px] text-ab-text">Manage blocked and muted accounts</span><ChevronRight className="h-5 w-5 text-ab-muted" />
      </Link>

      <ConfirmDialog open={confirmUnprotect} onClose={() => setConfirmUnprotect(false)} title="Make your account public?" confirmLabel="Make public"
        body="Anyone will be able to see your transmissions and follow you without approval. Pending follow requests will be approved automatically."
        onConfirm={() => save("protected_account", false, "Your account is public")} />
    </SettingsPage>
  );
}
