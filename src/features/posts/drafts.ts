"use client";
// Composer drafts: plain text only, kept in this browser per signed-in being and per context
// (new post, reply to X, quote of X, community Y). Attachments are not stored.
const PREFIX = "ab_draft:";
const MAX_AGE = 30 * 86400_000;

export function draftKey(userId: string, ctx: { replyTo?: string | null; quote?: string | null; communityId?: string | null }) {
  const scope = ctx.replyTo ? `reply:${ctx.replyTo}` : ctx.quote ? `quote:${ctx.quote}` : ctx.communityId ? `community:${ctx.communityId}` : "new";
  return `${PREFIX}${userId}:${scope}`;
}

export function loadDraft(key: string): string {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return "";
    const d = JSON.parse(raw) as { t?: string; at?: number };
    if (typeof d.t !== "string" || Date.now() - (d.at ?? 0) > MAX_AGE) { localStorage.removeItem(key); return ""; }
    return d.t;
  } catch { return ""; }
}

export function saveDraft(key: string, text: string) {
  try {
    if (text.trim()) localStorage.setItem(key, JSON.stringify({ t: text.slice(0, 2400), at: Date.now() }));
    else localStorage.removeItem(key);
  } catch { /* storage full or disabled: drafts are best-effort */ }
}

export function clearDraft(key: string) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent("ab:draft-cleared", { detail: key }));
}

export function onDraftCleared(fn: (key: string) => void) {
  const h = (e: Event) => fn((e as CustomEvent<string>).detail);
  window.addEventListener("ab:draft-cleared", h);
  return () => window.removeEventListener("ab:draft-cleared", h);
}

/** Removes every draft of other beings from this browser (called when a being signs in on a shared device). */
export function pruneForeignDrafts(userId: string) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX) && !k.startsWith(`${PREFIX}${userId}:`)) localStorage.removeItem(k);
    }
  } catch { /* ignore */ }
}
