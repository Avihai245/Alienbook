// What the narrator says. The page, the tests and the narrate Edge Function all build the script here, so the part being
// read can be marked on the page, and a recording is only used while it still matches the text.

/** `at` is the block on the page this part belongs to: "title", "lede", "q", or the index of a body block. */
export type Part = { at: string; kind: "title" | "h" | "p" | "q"; text: string };
export type Piece = { title: string; lede?: string | null; body: string; question?: string | null };

/** Blocks of a body: "## " lines are headings, blank lines split paragraphs. The same split the pages use. */
function split(body: string): { h: boolean; text: string }[] {
  const out: { h: boolean; text: string }[] = [];
  for (const chunk of body.replace(/\r/g, "").split(/\n\s*\n/)) {
    let buf: string[] = [];
    const flush = () => { if (buf.length) out.push({ h: false, text: buf.join(" ") }); buf = []; };
    for (const line of chunk.split("\n")) {
      const t = line.trim();
      if (!t) continue;
      if (t.startsWith("## ")) { flush(); out.push({ h: true, text: t.slice(3).trim() }); } else buf.push(t);
    }
    flush();
  }
  return out;
}

/** Written text made fit for the ear: no marks, links or symbols that a voice would spell out or trip over. */
export function forEar(s: string): string {
  return s
    .replace(/\[([^\]]+)\]\(https?:[^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1").replace(/[`#✦]/g, "")
    .replace(/\[(?:…|\.\.\.)\]/g, "…").replace(/[[\]]/g, "")          // brackets are stage directions to the voice
    .replace(/(\d)\s?[–—]\s?(\d)/g, "$1 to $2").replace(/\s*—\s*/g, ", ").replace(/\s–\s/g, ", ")
    .replace(/\bc(?:a)?\.\s?(?=\d)/g, "around ").replace(/[~≈]\s?(?=\d)/g, "about ")
    .replace(/(\d)\s?km\/h\b/g, "$1 kilometres per hour").replace(/(\d)\s?km\b/g, "$1 kilometres").replace(/(\d)\s?°\s?C\b/g, "$1 degrees Celsius").replace(/(\d)\s?°(?!\w)/g, "$1 degrees")
    .replace(/\be\.g\.,?/g, "for example,").replace(/\bi\.e\.,?/g, "that is,").replace(/\s&\s/g, " and ")
    .replace(/,\s*([,.;:!?])/g, "$1").replace(/\s+([,.;:!?])/g, "$1").replace(/\s+/g, " ").trim();
}
/** A line that ends without a stop runs into the next one when spoken. */
const stop = (s: string) => (/[.!?…]["”’)]*$/.test(s) ? s : `${s.replace(/[,;:]$/, "")}.`);
/** Record keeping at the top of some write-ups ("Ledger: documented Era: modern"), shown on the page as a badge. */
const isLabel = (t: string) => /^(?:\*\*)?(?:Ledger|Era)\s*:/.test(t) && t.length < 60;

export function parts(p: Piece): Part[] {
  const out: Part[] = [{ at: "title", kind: "title", text: stop(forEar(p.title)) }];
  if (p.lede) out.push({ at: "lede", kind: "p", text: stop(forEar(p.lede)) });
  split(p.body).forEach((b, i) => {
    const text = forEar(b.text);
    if (text && !isLabel(b.text)) out.push({ at: String(i), kind: b.h ? "h" : "p", text: stop(text) });
  });
  if (p.question) out.push({ at: "q", kind: "q", text: stop(forEar(p.question)) });
  return out;
}

/** The plain words, used to tell whether a recording still matches its page. */
export const words = (ps: Part[]) => ps.map((x) => x.text).join("\n");
export async function fingerprint(ps: Part[]): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(words(ps)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The performance: a host who greets, breathes before a new section and leans in on the question. `tagged` models act
 *  on [directions]; older ones would read them out, so they get silence marks instead. */
export function perform(ps: Part[], tagged: boolean): { text: string; offsets: number[] } {
  let text = "";
  const offsets: number[] = [];
  const beat = tagged ? "[pause] " : '<break time="0.8s" /> ', lean = tagged ? "[pause] [curious] " : beat;
  ps.forEach((p, i) => {
    if (i) text += "\n\n";
    offsets.push(text.length);
    const prev = ps[i - 1]?.kind;
    if (p.kind === "title") text += tagged ? "[warmly] " : "";
    else if (p.kind === "h") text += beat;
    else if (p.kind === "q") text += lean;
    else if (prev === "title") text += beat;
    text += p.text;
  });
  return { text, offsets };
}

/** Second at which each part starts. Without character times from the voice service, by share of the text. */
export function startTimes(offsets: number[], length: number, starts: number[] | undefined, duration: number): number[] {
  const exact = !!starts && Math.abs(starts.length - length) <= 2;
  return offsets.map((o) => +(exact ? starts![Math.min(o, starts!.length - 1)] ?? 0 : (o / Math.max(1, length)) * duration).toFixed(2));
}
