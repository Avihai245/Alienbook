"use client";
import { authHref } from "@/features/auth/links";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { compose } from "@/components/shell/compose-store";
import { useAuth } from "@/features/auth/AuthProvider";

const KEYS: [string, string][] = [
  ["J / K", "Next / previous post"], ["Enter", "Open the post"], ["L", "Like"], ["R", "Reply"], ["T", "Repost"], ["B", "Save"],
  ["N", "New post"], ["/", "Search"], ["G then H", "Home"], ["G then E", "Explore"], ["G then N", "Notifications"], ["G then M", "Messages"], ["G then P", "Your profile"], ["?", "This list"],
];
const OFF = "ab_shortcuts_off";
// The card's own buttons do the work, so a shortcut behaves exactly like a click.
const BUTTON: Record<string, string> = { l: 'button[aria-label^="Like"],button[aria-label^="Reacted"]', r: 'button[aria-label^="Reply,"]', t: 'button[aria-label^="Repost,"]', b: 'button[aria-label$="Bookmarks"]' };

/** Keyboard shortcuts as on X. They never fire while typing, with a modifier key, or while a dialog or menu is open. */
export function Shortcuts() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [help, setHelp] = useState(false);
  const [off, setOff] = useState(false);
  const go = useRef(0);
  useEffect(() => { try { setOff(localStorage.getItem(OFF) === "1"); } catch { /* storage disabled */ } }, []);
  useEffect(() => {
    const cards = () => [...document.querySelectorAll<HTMLElement>("#main article[aria-label^='Post by']")];
    const current = () => (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("#main article[aria-label^='Post by']") ?? null;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const el = e.target as HTMLElement;
      if (el.closest?.("input,textarea,select,[contenteditable=true],[role=menu],[role=listbox]") || document.querySelector("[aria-modal=true],[role=menu]")) return;
      if (e.key === "?") { e.preventDefault(); setHelp(true); return; }
      if (off) return;
      const k = e.key.toLowerCase();
      if (Date.now() - go.current < 1000) {
        go.current = 0;
        const to = ({ h: "/feed", e: "/explore", n: "/notifications", m: "/messages", p: profile ? `/profile/${profile.handle}` : "/profile" } as Record<string, string>)[k];
        if (to) { e.preventDefault(); router.push(to); return; }
      }
      if (k === "g") { go.current = Date.now(); return; }
      if (k === "/") { e.preventDefault(); const box = document.querySelector<HTMLInputElement>('input[aria-label="Search Alienbook"]'); if (box?.getClientRects().length) box.focus(); else router.push("/explore"); return; }
      if (k === "n") { e.preventDefault(); if (user) compose.open(); else router.push(authHref()); return; }
      if (k === "j" || k === "k") {
        const all = cards(); if (!all.length) return;
        e.preventDefault();
        const cur = current();
        // No post selected yet: start from the first one on screen.
        const from = cur ? all.indexOf(cur) + (k === "j" ? 1 : -1) : Math.max(0, all.findIndex((a) => a.getBoundingClientRect().bottom > 120));
        const next = all[Math.min(all.length - 1, Math.max(0, from))];
        next.tabIndex = -1; next.style.scrollMarginTop = "120px"; next.focus({ preventScroll: true });
        next.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        return;
      }
      const card = current(); if (!card) return;
      if (e.key === "Enter" && el === card) { const a = card.querySelector<HTMLAnchorElement>('a[href^="/post/"]'); if (a) { e.preventDefault(); a.click(); } return; }
      const btn = BUTTON[k] ? card.querySelector<HTMLButtonElement>(BUTTON[k]) : null;
      if (btn) { e.preventDefault(); btn.click(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, user, profile, off]);
  const toggle = (on: boolean) => { setOff(!on); try { if (on) localStorage.removeItem(OFF); else localStorage.setItem(OFF, "1"); } catch { /* storage disabled */ } };
  return (
    <Modal open={help} onClose={() => setHelp(false)} title="Keyboard shortcuts" width={440}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 px-4 pb-4 text-[15px]">
        {KEYS.map(([k, v]) => <div key={k} className="contents"><dt><kbd className="rounded border border-ab-line2 px-1.5 py-0.5 font-mono text-[13px] text-ab-text">{k}</kbd></dt><dd className="text-ab-text">{v}</dd></div>)}
      </dl>
      <label className="flex min-h-11 items-center gap-3 border-t border-ab-line px-4 py-3 text-[15px] text-ab-text"><input type="checkbox" checked={!off} onChange={(e) => toggle(e.target.checked)} className="h-5 w-5 accent-[var(--ab-accent)]" />Use single-key shortcuts</label>
    </Modal>
  );
}
