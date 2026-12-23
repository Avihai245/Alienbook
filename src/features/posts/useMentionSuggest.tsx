"use client";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { search } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { GuideBadge } from "@/components/ui/GuideBadge";

// "@" + handle characters right before the caret, not glued to a word or a dot (same rule as src/lib/text.ts).
const TOKEN = /(^|[^\p{L}\p{N}\p{M}_.])@([A-Za-z0-9_]{1,30})$/u;

/**
 * @mention typeahead for a textarea (combobox pattern): ArrowUp/ArrowDown move, Enter or Tab picks,
 * Escape dismisses. Suggestions come from the bounded `search(q, 'suggest')` typeahead.
 */
export function useMentionSuggest({ taRef, text, setText, listId, excludeId }: {
  taRef: RefObject<HTMLTextAreaElement | null>; text: string; setText: (t: string) => void; listId: string; excludeId?: string | null;
}) {
  const [token, setToken] = useState<{ start: number; q: string } | null>(null);
  const [items, setItems] = useState<Profile[]>([]);
  const [active, setActive] = useState(0);
  const dismissed = useRef<string | null>(null);
  const seq = useRef(0);

  /** Re-reads the token at the caret. Call after every change, click and caret move. */
  const sync = useCallback((value?: string) => {
    const ta = taRef.current;
    if (!ta) return;
    const v = value ?? ta.value;
    const caret = ta.selectionStart ?? v.length;
    if (ta.selectionEnd !== caret) { setToken(null); return; }
    const m = TOKEN.exec(v.slice(0, caret));
    if (!m) { setToken(null); dismissed.current = null; return; }
    const start = caret - m[2].length - 1;
    if (dismissed.current === `${start}:${m[2]}`) return;
    setToken({ start, q: m[2] });
  }, [taRef]);

  useEffect(() => {
    if (!token) { setItems([]); return; }
    const mine = ++seq.current;
    const t = setTimeout(() => {
      search(token.q, "suggest", 6)
        .then((r) => { if (mine === seq.current) { setItems(r.beings.filter((b) => b.id !== excludeId).slice(0, 6)); setActive(0); } })
        .catch(() => { if (mine === seq.current) setItems([]); });
    }, 160);
    return () => clearTimeout(t);
  }, [token, excludeId]);

  const open = !!token && items.length > 0;

  const pick = useCallback((b: Profile) => {
    const ta = taRef.current;
    if (!ta || !token) return;
    const end = token.start + 1 + token.q.length;
    const insert = `@${b.handle} `;
    const next = text.slice(0, token.start) + insert + text.slice(end).replace(/^ /, "");
    setText(next);
    setToken(null); setItems([]);
    const caret = token.start + insert.length;
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(caret, caret); });
  }, [taRef, token, text, setText]);

  /** Returns true when the key was used by the suggestion list. */
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (!open) return false;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (i + 1) % items.length); return true; }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i - 1 + items.length) % items.length); return true; }
    if ((e.key === "Enter" && !e.metaKey && !e.ctrlKey) || e.key === "Tab") { e.preventDefault(); pick(items[active]); return true; }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); dismissed.current = token ? `${token.start}:${token.q}` : null; setToken(null); return true; }
    return false;
  };

  const aria = {
    // <textarea> keeps its implicit textbox role (no combobox role on multi-line fields); the list is
    // exposed through aria-controls/activedescendant and announced by the live region below.
    "aria-autocomplete": "list" as const,
    "aria-controls": open ? listId : undefined,
    "aria-activedescendant": open ? `${listId}-${active}` : undefined,
  };

  const list = open ? (
    <div className="relative">
      <span className="sr-only" role="status">{items.length === 1 ? "1 suggestion" : `${items.length} suggestions`}. Use the arrow keys and Enter to mention.</span>
      <ul id={listId} role="listbox" aria-label="Mention a being"
        className="absolute left-0 top-0 z-[65] max-h-72 w-full max-w-[340px] overflow-y-auto rounded-xl border border-ab-line bg-ab-bg py-1 shadow-[0_0_15px_rgba(255,255,255,0.2),0_0_3px_1px_rgba(255,255,255,0.15)]">
        {items.map((b, i) => (
          <li key={b.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
            onMouseDown={(e) => { e.preventDefault(); pick(b); }} onMouseEnter={() => setActive(i)}
            className={`flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 ${i === active ? "bg-ab-text/[0.08]" : ""}`}>
            <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={b} /></span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-bold leading-5 text-ab-text">{b.display_name}{b.is_demo ? <GuideBadge className="ml-1 align-[-3px]" size={14} /> : null}</span>
              <span className="block truncate text-[13px] leading-4 text-ab-muted">@{b.handle}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  ) : null;

  return { sync, onKeyDown, aria, list, open, close: () => setToken(null) };
}
