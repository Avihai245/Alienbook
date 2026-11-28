// Splits plain user text into segments for safe rendering (React escapes every segment).
// User content is never rendered as HTML.
export type Segment =
  | { kind: "text"; text: string }
  | { kind: "hashtag"; text: string; tag: string }
  | { kind: "mention"; text: string; handle: string }
  | { kind: "url"; text: string; href: string };

const TOKEN = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])|(#[A-Za-z0-9_]{1,50})|(@[A-Za-z0-9_]{2,30})/g;

export function segments(input: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of input.matchAll(TOKEN)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ kind: "text", text: input.slice(last, i) });
    const [tok] = m;
    if (m[1]) {
      let href = tok;
      try { const u = new URL(tok); if (u.protocol !== "http:" && u.protocol !== "https:") href = ""; else href = u.toString(); } catch { href = ""; }
      out.push(href ? { kind: "url", text: tok.length > 48 ? tok.slice(0, 45) + "…" : tok, href } : { kind: "text", text: tok });
    } else if (m[2]) out.push({ kind: "hashtag", text: tok, tag: tok.slice(1).toLowerCase() });
    else if (m[3]) {
      // An @ preceded by a word character is an email address, not a mention.
      const prev = i > 0 ? input[i - 1] : " ";
      if (/[A-Za-z0-9_.]/.test(prev)) out.push({ kind: "text", text: tok });
      else out.push({ kind: "mention", text: tok, handle: tok.slice(1).toLowerCase() });
    }
    last = i + tok.length;
  }
  if (last < input.length) out.push({ kind: "text", text: input.slice(last) });
  return out;
}

export function firstUrl(input: string): string | null {
  for (const s of segments(input)) if (s.kind === "url") return s.href;
  return null;
}

export function hashtags(input: string): string[] {
  return segments(input).filter((s): s is Extract<Segment, { kind: "hashtag" }> => s.kind === "hashtag").map((s) => s.tag);
}
