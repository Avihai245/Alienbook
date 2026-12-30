// Pure helpers for the ali function (no Deno APIs, so tests/unit/ali.test.ts can run them in Node).

export type Card = { id: string; kind: string; title: string; sub?: string; href: string; image?: string | null };
export type Action = {
  id: string; kind: "post" | "follow" | "unfollow" | "join" | "leave" | "save_article" | "save_post" | "rsvp" | "mute_word" | "message" | "theme";
  label: string; target?: string; text?: string; image?: string; name?: string;
};
export type Extras = { cards?: Card[]; actions?: Action[]; images?: { url: string; alt: string }[]; sources?: { url: string; title: string }[]; photo?: boolean; post?: string };
export type IndexItem = { kind: string; title: string; sub: string; text: string; href: string };

/** Cards by id. The same page is one card, however many searches find it. */
export class Cards {
  private byHref = new Map<string, Card>();
  add(c: Omit<Card, "id">): Card {
    const old = this.byHref.get(c.href);
    if (old) return old;
    const card = { ...c, title: c.title.slice(0, 200), sub: c.sub?.slice(0, 160), id: `c${this.byHref.size + 1}` };
    this.byHref.set(c.href, card);
    return card;
  }
  /** Only what the answer shows, in its order, eight at most. */
  used(text: string): Card[] {
    const all = new Map([...this.byHref.values()].map((c) => [c.id, c]));
    const ids = [...new Set([...text.matchAll(/\[\[(c\d+)\]\]/g)].map((m) => m[1]))];
    return ids.flatMap((id) => { const c = all.get(id); return c ? [c] : []; }).slice(0, 8);
  }
}

export const stripMarkers = (s: string) => s.replace(/[ \t]*\[\[c\d+\]\]/g, "").replace(/\n{3,}/g, "\n\n").trim();

/** The page a brief lives on (same rule as src/features/topics/href.ts). */
export function briefHref(ref: string): string {
  const [kind, a, b] = ref.split(":");
  if (kind === "wire") return `/wire/${a}`;
  if (kind === "archive") return `/atlas/archive/${a}`;
  if (kind === "timeline") return `/atlas/timeline/${ref.slice("timeline:".length)}`;
  if (kind === "lesson") return `/channels/${a}/db-${b}`;
  return "/wire";
}

const STOP = new Set("a an and are about can do for from how i in is it me my of on or show some something the to what where which who with".split(" "));
export const words = (q: string) => [...new Set(q.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((w) => w.length > 1 && !STOP.has(w)))];

/** A small ranked search over the static site index: words in the title count most, the beginning of a word is enough. */
export function searchIndex(items: IndexItem[], query: string, kinds: string[] | null, limit: number): IndexItem[] {
  const qs = words(query).map((w) => (w.length > 4 ? w.replace(/(ing|es|s)$/, "") : w));
  if (!qs.length) return kinds ? items.filter((i) => kinds.includes(i.kind)).slice(0, limit) : [];
  return items.filter((i) => !kinds || kinds.includes(i.kind)).map((i) => {
    const title = words(i.title), text = words(`${i.sub} ${i.text}`);
    let score = 0, hit = 0;
    for (const q of qs) {
      const t = title.some((w) => w.startsWith(q)) ? 5 : 0, b = text.some((w) => w.startsWith(q)) ? 1 : 0;
      score += t + b; if (t || b) hit++;
    }
    return { i, score: hit ? score * (hit / qs.length) : 0 };
  }).filter((x) => x.score >= 1).sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.i);
}

/** Past turns as the model reads them: cards become plain links, and what was offered is written out. */
export function historyText(content: string, extras: Extras | null): string {
  const cards = new Map((extras?.cards ?? []).map((c) => [c.id, c]));
  let t = content.replace(/\[\[(c\d+)\]\]/g, (_, id) => { const c = cards.get(id); return c ? `(${c.title}: ${c.href})` : ""; }).slice(0, 2400);
  if (extras?.photo) t += "\n[They attached a photo.]";
  if (extras?.post) t += `\n[About the post ${extras.post}]`;
  for (const i of extras?.images ?? []) t += `\n[You made a picture: ${i.alt}]`;
  for (const a of extras?.actions ?? []) t += `\n[You offered a button: ${a.label}]`;
  return t;
}

/** Web pages the answer cites, once each, without tracking parameters. */
export function sourcesOf(output: { type: string; content?: { type: string; annotations?: { type: string; url?: string; title?: string }[] }[] }[]): { url: string; title: string }[] {
  const seen = new Map<string, { url: string; title: string }>();
  for (const o of output) for (const c of o.content ?? []) for (const a of c.annotations ?? []) {
    if (a.type !== "url_citation" || !a.url) continue;
    const url = cleanUrl(a.url);
    if (url && !seen.has(url)) seen.set(url, { url, title: (a.title || new URL(url).hostname).slice(0, 160) });
  }
  return [...seen.values()].slice(0, 6);
}
export function cleanUrl(u: string): string | null {
  try { const x = new URL(u); if (x.protocol !== "https:" && x.protocol !== "http:") return null; for (const k of [...x.searchParams.keys()]) if (k.startsWith("utm_")) x.searchParams.delete(k); return x.toString(); } catch { return null; }
}

/** A public reply is a plain post: no markdown, no card marks, and short enough to read in a thread. */
export function plainReply(s: string, max = 900): string {
  const t = stripMarkers(s)
    .replace(/\(?\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)\)?/g, (_, label, url) => (/^https?:|\w\.\w/.test(label) ? cleanUrl(url) ?? "" : `${label} ${cleanUrl(url) ?? ""}`))
    .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/^#{1,4}\s+/gm, "").replace(/^\s*[-*]\s+/gm, "• ").replace(/`([^`]+)`/g, "$1").replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1$2")
    .replace(/(^|\s)@ali\b/gi, "$1Ali").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(". ") + 1, cut.lastIndexOf("\n"), Math.floor(max * 0.6))).trim() + "…";
}

/** What a voice reads: no marks, no links. */
export const spoken = (s: string, max = 1200) => stripMarkers(s).replace(/\(?\[([^\]]+)\]\([^)]+\)\)?/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/[*_#`]/g, "").replace(/\n{2,}/g, "\n").trim().slice(0, max);

/** Splits a server-sent event stream into its JSON events. */
export async function* sseEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<Record<string, unknown>> {
  const dec = new TextDecoder(), reader = body.getReader();
  let buf = "";
  while (true) {
    const { value, done } = await reader.read();
    buf += (done ? dec.decode() : dec.decode(value, { stream: true })).replace(/\r\n/g, "\n");
    if (done && buf) buf += "\n\n";
    let at;
    while ((at = buf.indexOf("\n\n")) >= 0) {
      const data = buf.slice(0, at).split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
      buf = buf.slice(at + 2);
      if (!data || data === "[DONE]") continue;
      try { yield JSON.parse(data); } catch { /* a partial or foreign line */ }
    }
    if (done) return;
  }
}
