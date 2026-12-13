// Pure text helpers for briefs (safe on the server and in tests).
/** Blocks of a brief body: "## " lines are headings, blank lines split paragraphs. */
export function blocks(body: string): { kind: "h" | "p"; text: string }[] {
  const out: { kind: "h" | "p"; text: string }[] = [];
  for (const chunk of body.replace(/\r/g, "").split(/\n\s*\n/)) {
    let buf: string[] = [];
    const flush = () => { if (buf.length) out.push({ kind: "p", text: buf.join(" ") }); buf = []; };
    for (const line of chunk.split("\n")) {
      const t = line.trim();
      if (!t) continue;
      if (t.startsWith("## ")) { flush(); out.push({ kind: "h", text: t.slice(3).trim() }); } else buf.push(t);
    }
    flush();
  }
  return out;
}

export const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
