// Splits plain user text into segments for safe rendering (React escapes every segment).
// User content is never rendered as HTML.
export type Segment =
  | { kind: "text"; text: string }
  | { kind: "hashtag"; text: string; tag: string }
  | { kind: "mention"; text: string; handle: string }
  | { kind: "url"; text: string; href: string };

// Letters, digits and combining marks of every script (Hebrew, Arabic, Cyrillic, Devanagari, CJK …), plus _.
const WORD = "\\p{L}\\p{N}\\p{M}_";
// Handles are ASCII (^[a-z0-9_]{3,20}$, same as the database mention trigger), so mentions are too.
const TOKEN = new RegExp(`(https?:\\/\\/[^\\s<>"']+)|(#[${WORD}]{1,50})|(@[A-Za-z0-9_]{2,30})`, "gu");
// A # or @ glued to the end of a word is not a tag or mention ("foo#bar", "bob@example.com").
// Checked on the preceding character instead of a lookbehind so older Safari can parse the module.
// "&#" (entity-like) and "/#" (URL fragment) are not tags either, matching the database trigger
// (private.transmissions_after_insert in 000820: [[:alnum:]_] plus combining-mark ranges, not after a word, & or /).
const TAG_GLUE = new RegExp(`[${WORD}&/]`, "u");
const MENTION_GLUE = new RegExp(`[${WORD}.]`, "u");
// Sentence punctuation that usually follows a link rather than belonging to it.
const TRAILING = /[.,;:!?…。、，！？»”’*]/u;
const CLOSERS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

/** The character (code point) right before index i, or "" at the start. */
function charBefore(s: string, i: number): string {
  if (i <= 0) return "";
  const lo = s.charCodeAt(i - 1);
  if (lo >= 0xdc00 && lo <= 0xdfff && i >= 2) {
    const hi = s.charCodeAt(i - 2);
    if (hi >= 0xd800 && hi <= 0xdbff) return s.slice(i - 2, i);
  }
  return s[i - 1];
}

const count = (s: string, ch: string) => s.split(ch).length - 1;

/**
 * Drops trailing punctuation from a raw link match: "https://x.com/a." → "https://x.com/a".
 * A closing bracket stays when it balances an opening one inside the link (Wikipedia's "Mercury_(planet)"),
 * and goes when it closes text around the link ("(see https://x.com/a)").
 */
export function trimUrl(raw: string): string {
  let end = raw.length;
  while (end > 0) {
    const ch = raw[end - 1];
    if (TRAILING.test(ch)) { end--; continue; }
    const open = CLOSERS[ch];
    if (open) {
      const body = raw.slice(0, end);
      if (count(body, open) < count(body, ch)) { end--; continue; }
    }
    break;
  }
  return raw.slice(0, end);
}

export function segments(input: string): Segment[] {
  const out: Segment[] = [];
  const text = (t: string) => {
    if (!t) return;
    const prev = out[out.length - 1];
    if (prev?.kind === "text") prev.text += t; else out.push({ kind: "text", text: t });
  };
  let last = 0;
  for (const m of input.matchAll(TOKEN)) {
    const i = m.index ?? 0;
    text(input.slice(last, i));
    let tok = m[0];
    if (m[1]) {
      tok = trimUrl(tok);
      let href = "";
      try { const u = new URL(tok); if (u.protocol === "http:" || u.protocol === "https:") href = u.toString(); } catch { href = ""; }
      if (href && /^https?:\/\/[^/?#]/.test(tok)) out.push({ kind: "url", text: tok.length > 48 ? tok.slice(0, 45) + "…" : tok, href });
      else text(tok);
    } else if (m[2]) {
      if (TAG_GLUE.test(charBefore(input, i))) text(tok);
      else out.push({ kind: "hashtag", text: tok, tag: tok.slice(1).toLowerCase() });
    } else if (m[3]) {
      // An @ preceded by a word character (or a dot) is part of an email address, not a mention.
      if (MENTION_GLUE.test(charBefore(input, i))) text(tok);
      else out.push({ kind: "mention", text: tok, handle: tok.slice(1).toLowerCase() });
    }
    last = i + tok.length;
  }
  text(input.slice(last));
  return out;
}

export function firstUrl(input: string): string | null {
  for (const s of segments(input)) if (s.kind === "url") return s.href;
  return null;
}

/** "#Tag" → "tag" when the whole query is one hashtag (search box, /explore?q=%23tag), else null. */
const WHOLE_TAG = new RegExp(`^#([${WORD}]{1,50})$`, "u");
export function hashtagOf(query: string): string | null {
  const m = WHOLE_TAG.exec(query.trim());
  return m ? m[1].toLowerCase() : null;
}

export function hashtags(input: string): string[] {
  return segments(input).filter((s): s is Extract<Segment, { kind: "hashtag" }> => s.kind === "hashtag").map((s) => s.tag);
}
