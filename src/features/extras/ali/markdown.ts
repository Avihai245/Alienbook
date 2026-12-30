// The small part of Markdown that Ali writes, as data. It is rendered as React elements (never as HTML), so nothing an
// answer contains can become markup. "[[c2]]" alone on a line is the place of a card.
export type Inline = { t: "text" | "bold" | "italic" | "code"; s: string } | { t: "link"; s: string; href: string };
export type Block =
  | { t: "p"; s: string } | { t: "h"; s: string } | { t: "list"; ordered: boolean; start: number; items: string[] }
  | { t: "code"; s: string } | { t: "quote"; s: string } | { t: "table"; head: string[]; rows: string[][] } | { t: "cards"; ids: string[] };

const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

/** While an answer is still arriving its last line may hold half a mark; that half is not shown. */
export const withoutPartialMark = (s: string) => s.replace(/\[\[?c?\d*\]?$/, "");

export function blocks(src: string): Block[] {
  const out: Block[] = [], lines = src.replace(/\r/g, "").split("\n");
  let para: string[] = [];
  const flush = () => { if (para.length) out.push({ t: "p", s: para.join("\n") }); para = []; };
  const cards = (ids: string[]) => { const last = out.at(-1); if (last?.t === "cards") last.ids.push(...ids); else out.push({ t: "cards", ids }); };
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i];
    if (/^\s*```/.test(l)) {
      flush();
      const code: string[] = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
      out.push({ t: "code", s: code.join("\n") });
      continue;
    }
    const ids = [...l.matchAll(/\[\[(c\d+)\]\]/g)].map((m) => m[1]);
    l = l.replace(/\s*\[\[c\d+\]\]/g, "");
    const rest = l.replace(/^\s*([-*•]|\d+[.)])\s*$/, "").trim();
    if (ids.length && !rest) { flush(); cards(ids); continue; }
    if (!l.trim()) { flush(); continue; }
    const li = l.match(/^\s*([-*•]|\d+[.)])\s+(.*)$/), h = l.match(/^\s*#{1,6}\s+(.*)$/), q = l.match(/^\s*>\s?(.*)$/);
    if (h) { flush(); out.push({ t: "h", s: h[1].replace(/\*\*/g, "") }); }
    else if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) flush();
    else if (li) {
      flush();
      const ordered = /\d/.test(li[1]), last = out.at(-1);
      if (last?.t === "list" && last.ordered === ordered) last.items.push(li[2]);
      else out.push({ t: "list", ordered, start: ordered ? parseInt(li[1], 10) : 1, items: [li[2]] });
    } else if (q) { flush(); const last = out.at(-1); if (last?.t === "quote") last.s += "\n" + q[1]; else out.push({ t: "quote", s: q[1] }); }
    else if (l.includes("|") && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? "")) {
      flush();
      const rows: string[][] = [];
      let j = i + 2;
      for (; j < lines.length && lines[j].includes("|"); j++) rows.push(cells(lines[j]));
      out.push({ t: "table", head: cells(l), rows });
      i = j - 1;
    } else para.push(l);
    if (ids.length) { flush(); cards(ids); }
  }
  flush();
  return out;
}

/** Only web addresses and paths of this site become links. */
export function safeHref(u: string): string | null {
  if (/^\/(?![/\\])/.test(u)) return u;
  try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : null; } catch { return null; }
}

const INLINE = /\*\*(.+?)\*\*|`([^`\n]+)`|\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>)\]]+[^\s<>)\].,;:!?"'])|(?<![\p{L}\p{N}*])\*(?!\s)([^*\n]+?)\*(?![\p{L}\p{N}*])/gu;
export function inline(s: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const m of s.matchAll(INLINE)) {
    if (m.index > at) out.push({ t: "text", s: s.slice(at, m.index) });
    at = m.index + m[0].length;
    if (m[1] !== undefined) out.push({ t: "bold", s: m[1] });
    else if (m[2] !== undefined) out.push({ t: "code", s: m[2] });
    else if (m[3] !== undefined) { const href = safeHref(m[4]); out.push(href ? { t: "link", s: m[3], href } : { t: "text", s: m[3] }); }
    else if (m[5] !== undefined) { const href = safeHref(m[5]); out.push(href ? { t: "link", s: new URL(m[5]).hostname.replace(/^www\./, ""), href } : { t: "text", s: m[5] }); }
    else out.push({ t: "italic", s: m[6] });
  }
  if (at < s.length) out.push({ t: "text", s: s.slice(at) });
  return out;
}
