"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, EyeOff, Flag, Info, MoreHorizontal } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/toast";
import { hideAd, recordClick, recordImpression, reportAd, whyAd, type FeedAd } from "./api";
import { btnGhost, btnPrimary, errText, inputCls } from "./ui";

const REASONS: { key: string; label: string }[] = [
  { key: "misleading", label: "Misleading or false" }, { key: "scam", label: "Scam or fraud" }, { key: "offensive", label: "Offensive" },
  { key: "adult", label: "Adult content" }, { key: "other", label: "Something else" },
];

function hostOf(url: string | null) { try { return url ? new URL(url).host.replace(/^www\./, "") : null; } catch { return null; } }

/**
 * A sponsored card. The same component renders the live feed card and the advertiser's preview
 * (`preview`: no tracking, no menu actions, links disabled), so what is reviewed is what is shown.
 * Impression: at least half of the card visible for one second, once per mount; the database decides
 * whether it counts. Viewer identity comes from the session, never from the client.
 */
export function SponsoredCard({ ad, preview = false, onHidden }: { ad: FeedAd; preview?: boolean; onHidden?: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState(false);
  const [why, setWhy] = useState<{ advertiser: string; reasons: string[] } | null>(null);
  const [report, setReport] = useState(false);
  const [reason, setReason] = useState("misleading");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (preview || !ref.current || typeof IntersectionObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null; let sent = false;
    const io = new IntersectionObserver(([e]) => {
      if (sent) return;
      if (e.isIntersecting && e.intersectionRatio >= 0.5) {
        timer ??= setTimeout(() => { sent = true; io.disconnect(); void recordImpression(ad.ad_id).catch(() => undefined); }, 1000);
      } else if (timer) { clearTimeout(timer); timer = null; }
    }, { threshold: [0, 0.5, 1] });
    io.observe(ref.current);
    return () => { io.disconnect(); if (timer) clearTimeout(timer); };
  }, [ad.ad_id, preview]);

  if (gone) return <div className="border-b border-ab-line px-4 py-3 text-[14px] text-ab-muted" role="status">Ad hidden. You won&apos;t see this campaign again.</div>;

  const host = hostOf(ad.destination_url);
  const href = ad.in_app_target ?? ad.destination_url ?? "#";
  const external = !ad.in_app_target;
  const onClick = (e: React.MouseEvent) => {
    if (preview) { e.preventDefault(); return; }
    void recordClick(ad.ad_id).catch(() => undefined);
  };
  const linkProps = external
    ? { href, target: "_blank", rel: "noopener noreferrer nofollow sponsored" as const, onClick }
    : { href, onClick };
  const initial = (ad.advertiser.trim()[0] ?? "A").toUpperCase();
  const hide = async () => {
    setMenu(false);
    try { await hideAd(ad.ad_id); setGone(true); onHidden?.(); } catch (e) { toast("Couldn't hide this ad", errText(e), "error"); }
  };
  const openWhy = async () => {
    setMenu(false);
    try { setWhy(await whyAd(ad.ad_id)); } catch (e) { toast("Couldn't load this", errText(e), "error"); }
  };
  const sendReport = async () => {
    setBusy(true);
    try { await reportAd(ad.ad_id, reason, details.trim() || null); setReport(false); setGone(true); onHidden?.(); toast("Thanks — our team will review this ad"); }
    catch (e) { toast("Couldn't send the report", errText(e), "error"); }
    finally { setBusy(false); }
  };
  const A = external ? "a" : Link;

  return (
    <article ref={ref} data-sponsored aria-label={`Sponsored by ${ad.advertiser}`} className="relative border-b border-ab-line px-4 py-3">
      <div className="flex gap-3">
        <div aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-ab-surf2 text-[17px] font-extrabold text-ab-text">{initial}</div>
        <div className="min-w-0 max-w-[720px] flex-1">
          <header className="flex items-start gap-2">
            <div className="min-w-0 flex-1 text-[15px] leading-5">
              <p className="truncate font-bold text-ab-text">{ad.advertiser}</p>
              <p className="flex items-center gap-1 text-[13px] font-semibold leading-4 text-ab-muted"><span className="rounded bg-ab-text/[0.08] px-1.5 py-px text-ab-text">Sponsored</span></p>
            </div>
            {!preview ? (
              <div className="relative -mt-1">
                <button aria-label="Ad options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}
                  className="flex h-[34px] w-[34px] items-center justify-center rounded-full text-ab-muted transition-colors hover:bg-ab-text/[0.08] hover:text-ab-text">
                  <MoreHorizontal className="h-[18px] w-[18px]" />
                </button>
                {menu ? (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
                    <div role="menu" className="absolute right-0 top-9 z-50 w-[260px] overflow-hidden rounded-xl border border-ab-line bg-ab-bg py-1 shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]">
                      <button role="menuitem" onClick={openWhy} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]"><Info className="h-[18px] w-[18px]" strokeWidth={1.75} />Why am I seeing this?</button>
                      <button role="menuitem" onClick={hide} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]"><EyeOff className="h-[18px] w-[18px]" strokeWidth={1.75} />Hide ad</button>
                      <button role="menuitem" onClick={() => { setMenu(false); setReport(true); }} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] font-bold text-ab-danger hover:bg-ab-text/[0.04]"><Flag className="h-[18px] w-[18px]" strokeWidth={1.75} />Report ad</button>
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
          </header>
          {ad.body ? <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-5 text-ab-text">{ad.body}</p> : null}
          <A {...linkProps} aria-label={`${ad.headline} — ${ad.cta_label ?? "Learn more"}`}
            className="mt-2.5 block overflow-hidden rounded-2xl border border-ab-line transition-colors hover:bg-ab-text/[0.03]">
            {ad.media_url ? <img src={ad.media_url} alt="" loading="lazy" className="aspect-[1.91/1] w-full bg-ab-surf2 object-cover" /> : null}
            <span className="flex items-center gap-3 px-3.5 py-3">
              <span className="min-w-0 flex-1">
                {host ? <span className="block truncate text-[13px] leading-4 text-ab-muted">{host}</span> : null}
                <span className="block break-words text-[15px] font-bold leading-5 text-ab-text">{ad.headline || "Your headline"}</span>
              </span>
              <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-ab-text px-4 text-[14px] font-bold text-ab-bg">
                {ad.cta_label ?? "Learn more"}{external ? <ExternalLink className="h-3.5 w-3.5" aria-hidden /> : null}
              </span>
            </span>
          </A>
        </div>
      </div>

      <Modal open={!!why} onClose={() => setWhy(null)} title="Why you're seeing this ad" width={480}>
        {why ? (
          <div className="px-4 pb-6">
            <p className="text-[15px] leading-5 text-ab-text"><span className="font-bold">{why.advertiser}</span> paid to show this to beings like you:</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-5 text-ab-text">{why.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            <p className="mt-4 text-[13px] leading-[18px] text-ab-muted">Sponsored cards are placed between transmissions and never change the order of your feed. Advertisers see totals only — never who saw or clicked an ad.</p>
          </div>
        ) : null}
      </Modal>
      <Modal open={report} onClose={() => setReport(false)} title="Report this ad" width={480}
        footer={<div className="flex justify-end gap-2"><button className={btnGhost} onClick={() => setReport(false)}>Cancel</button><button className={btnPrimary} disabled={busy} onClick={sendReport}>Send report</button></div>}>
        <div className="space-y-3 px-4 pb-4">
          <fieldset>
            <legend className="mb-1 text-[13px] font-semibold text-ab-muted">What&apos;s wrong with it?</legend>
            {REASONS.map((r) => (
              <label key={r.key} className="flex min-h-[40px] cursor-pointer items-center gap-3 text-[15px] text-ab-text">
                <input type="radio" name="ad-report-reason" checked={reason === r.key} onChange={() => setReason(r.key)} className="h-4 w-4 accent-[var(--ab-accent)]" />{r.label}
              </label>
            ))}
          </fieldset>
          <label className="block"><span className="mb-1 block text-[13px] font-semibold text-ab-muted">Details (optional)</span>
            <textarea value={details} onChange={(e) => setDetails(e.target.value.slice(0, 500))} rows={3} className={`${inputCls} h-auto py-2`} /></label>
        </div>
      </Modal>
    </article>
  );
}
