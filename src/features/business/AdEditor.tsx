"use client";
import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { uploadMedia } from "@/lib/api";
import { CTA_LABELS, type AdDraft, type FeedAd } from "./api";
import { SponsoredCard } from "./SponsoredCard";
import { btnGhost, errText, Field, inputCls, selectCls } from "./ui";

export const EMPTY_AD: AdDraft = { headline: "", body: "", url: "", cta_label: "Learn more", media_url: null };
export function adProblem(d: AdDraft): string | null {
  if (!d.headline.trim()) return "Add a headline.";
  if (d.headline.trim().length > 60) return "Headlines are up to 60 characters.";
  if (d.body.length > 240) return "Ad text is up to 240 characters.";
  const u = d.url.trim();
  if (!u) return "Add the link people open.";
  if (!(u.startsWith("/") && !u.startsWith("//")) && !/^https:\/\/\S{3,}$/.test(u)) return "The link must start with https:// (or / for a page on Alienbook).";
  return null;
}
export function toPreview(d: AdDraft, advertiser: string): FeedAd {
  const u = d.url.trim(); const inApp = u.startsWith("/");
  return { ad_id: "preview", campaign_id: "preview", advertiser, headline: d.headline.trim(), body: d.body.trim() || null, media_url: d.media_url, cta_label: d.cta_label,
    destination_url: inApp ? null : u || null, in_app_target: inApp ? u : null };
}

/** Creative form with a live preview rendered by the same component the feed uses. */
export function AdEditor({ value, onChange, advertiser }: { value: AdDraft; onChange: (d: AdDraft) => void; advertiser: string }) {
  const { user } = useAuth();
  const file = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof AdDraft>(k: K, v: AdDraft[K]) => onChange({ ...value, [k]: v });
  const pick = async (f: File | undefined) => {
    if (!f || !user) return;
    if (!f.type.startsWith("image/")) { setErr("Ads use images (JPG, PNG, WebP, GIF)."); return; }
    setUploading(true); setErr(null);
    try { set("media_url", await uploadMedia(user.id, f)); } catch (e) { setErr(errText(e)); } finally { setUploading(false); if (file.current) file.current.value = ""; }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <Field label="Headline" hint={`${value.headline.length}/60`}><input value={value.headline} maxLength={60} onChange={(e) => set("headline", e.target.value)} className={inputCls} placeholder="What should people remember?" /></Field>
        <Field label="Text (optional)" hint={`${value.body.length}/240`}><textarea value={value.body} maxLength={240} rows={3} onChange={(e) => set("body", e.target.value)} className={`${inputCls} h-auto py-2`} /></Field>
        <Field label="Link" hint="https:// address, or a page on Alienbook such as /profile/yourhandle."><input value={value.url} maxLength={2000} onChange={(e) => set("url", e.target.value)} className={inputCls} placeholder="https://" inputMode="url" /></Field>
        <Field label="Button"><select value={value.cta_label} onChange={(e) => set("cta_label", e.target.value)} className={`${selectCls} w-full`}>{CTA_LABELS.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <div>
          <span className="mb-1 block text-[13px] font-semibold text-ab-muted">Image (optional)</span>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" aria-label="Ad image" onChange={(e) => void pick(e.target.files?.[0])} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnGhost} disabled={uploading} onClick={() => file.current?.click()}><ImagePlus className="h-4 w-4" />{uploading ? "Uploading…" : value.media_url ? "Replace image" : "Upload image"}</button>
            {value.media_url ? <button type="button" className={btnGhost} onClick={() => set("media_url", null)}><Trash2 className="h-4 w-4" />Remove</button> : null}
          </div>
          <p className="mt-1 text-[12px] leading-4 text-ab-muted">Wide images work best (1.91:1). Images are hosted by Alienbook; external image addresses are not accepted.</p>
          {err ? <p role="alert" className="mt-1 text-[12px] text-ab-danger">{err}</p> : null}
        </div>
      </div>
      <div>
        <p className="mb-1 text-[13px] font-semibold text-ab-muted">Preview — exactly how it appears in the feed</p>
        <div className="overflow-hidden rounded-2xl border border-ab-line bg-ab-bg" data-testid="ad-preview"><SponsoredCard ad={toPreview(value, advertiser)} preview /></div>
      </div>
    </div>
  );
}
