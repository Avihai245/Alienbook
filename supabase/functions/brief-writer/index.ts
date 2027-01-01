// brief-writer — writes Alienbook's own briefs so every story, record and lesson can be read inside Alienbook.
// Claims a few 'pending' rows from public.briefs, researches each with web search, and stores an original
// write-up (summary, body, key points, a discussion question, citations). Never copies the source's text.
// Called by pg_cron every 2 minutes while anything is pending; refuses everyone else (fromScheduler).
// Everything reads as Alienbook's own: our headline, our words, the newsroom as the byline. Sources are credited
// only in the list at the end. When the queue is empty it gives older Wire briefs our own headline.
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") ?? Deno.env.get("OPEN AI") ?? Deno.env.get("OPEN_AI") ?? Deno.env.get("OPENAI_KEY") ?? "";
const MODEL = Deno.env.get("OPENAI_TEXT_MODEL") ?? "gpt-6-luna";
const MODELS = [...new Set([MODEL, "gpt-6-luna", "gpt-5.6-luna", "gpt-5-mini", "gpt-4o-mini"])];
let goodModel = "";

const sb = (path: string, init: RequestInit = {}) =>
  fetch(`${SB_URL}${path}`, { ...init, headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });

type Brief = { ref: string; kind: "wire" | "archive" | "timeline" | "lesson"; title: string; context: string | null; source_name: string | null; source_url: string | null };

const QUIZ = `Quiz: exactly 3 multiple-choice questions that test understanding of what you wrote (not trivia from elsewhere), each with exactly 4 short options, the index (0-3) of the one correct option, and a one-sentence "why" explaining the answer. Make wrong options plausible. Vary the position of the correct answer.`;

const TOPIC = `on_topic: true only if the piece is really about space, astronomy, UFOs/UAP, disclosure, ancient history or archaeology, myth and religion, consciousness, frontier science, or a real advance in technology (robotics, energy, computing, propulsion, brain interfaces); artificial intelligence (research, products people use, safety, rules); business and the economy (companies, work, trade, small business); blockchain and digital money (technology, rules, security, real use); or everyday life (health, food, nature, travel, education, communities, good news). false if it only shares a word with those topics (for example a trade union or company named UFO), and false for entertainment and soft items: films, TV, streaming, celebrities, opinion essays and columns, book or product promotions, horoscopes, gadget reviews, share or coin price moves and forecasts, sponsored posts and company promotion, buying guides, crime and accidents with no wider meaning, party politics, and event or ticket listings. Also false when there is no story to tell: you could not find the report itself, the only thing you could write is that nothing can be verified, or the news is that nothing new happened. When false, still fill the other fields briefly.`;

const RULES = `Rules you never break:
- Write everything in your own words. Never copy a sentence from any source. At most one short quote (under 12 words), in quotation marks, credited.
- Do not invent facts, numbers, names, dates or quotes. If something cannot be verified, say so plainly ("reports say", "it is claimed", "this has not been confirmed").
- Keep claims and evidence apart. Mark tradition, testimony and speculation as such.
- Money: never predict a price, never say or hint what to buy, sell or hold, and never repeat a company's or a coin's promotion as fact. Health: report what a study found, its size and its limits, and never give medical advice.
- Neutral, clear, curious tone. Short paragraphs. No hype, no clickbait, no emojis.
- Do not put links or citations inside the body text; list them only in sources.
- English, whatever the language of the original report.
- Never lead with the name of an outlet or agency. Say what happened, not who published it.`;

function prompt(b: Brief) {
  if (b.kind === "wire") {
    return {
      instructions: `You are the newsroom of Alienbook, a social network for everyone. Its news covers AI, technology, business, blockchain, space, UFO disclosure, archaeology and everyday life. You write short original briefs about news stories so readers can understand a story fully without leaving Alienbook. Research the story with web search first, worldwide: find the original report, at least two other independent reports (from different countries or languages where they exist), and any primary document (official release, filing, paper, transcript). Build the brief from all of them, not from one outlet.\nHeadline: write Alienbook's own headline, under 90 characters, plain and factual, sentence case, lead with the finding or the event, not the institution; name an agency (NASA, ESA, the Pentagon) only when its own decision is the story, and never start with it; no outlet names, no question marks, no clickbait.\n${RULES}\nBody: 220 to 380 words, with these section headings each on its own line starting with "## ": "What happened", "Background", "What we know and don't", "Why it matters". Summary: one or two sentences, under 260 characters. Key points: exactly 3, each under 120 characters. Question: one open question to start a respectful discussion. Sources: 2 to 5 items with title and https url: the original report first, then the independent reports and primary documents you used.\n${QUIZ}\n${TOPIC}`,
      input: `Headline: ${b.title}\nReported by: ${b.source_name ?? "unknown"}\nLink: ${b.source_url ?? "none"}\n${b.context ?? ""}`,
    };
  }
  if (b.kind === "lesson") {
    return {
      instructions: `You write lessons for the Alienbook Academy. Each lesson keeps tradition and evidence side by side: what ancient texts, cultures or teachers say, and what history, archaeology or science can show. Research with web search to get facts, dates and names right.\n${RULES}\nBody: 480 to 680 words. Open with a vivid, factual first paragraph (no heading). Then 3 or 4 sections, each heading on its own line starting with "## ". End with a section whose heading starts "## Practice:" giving one simple thing to do, and a final line starting "*Question to carry:*". Summary: one sentence under 200 characters. Key points: exactly 3. Question: one discussion question. Sources: 2 to 5 reputable references (museums, universities, encyclopaedias, primary texts) with https urls.\n${QUIZ}`,
      input: `Course and lesson:\n${b.context ?? ""}\nLesson title: ${b.title}`,
    };
  }
  return {
    instructions: `You write the Alienbook Atlas, an honest record of UFO/UAP disclosure history and the people, files and events in it. Every entry carries a ledger label: documented (official records), testimony (sworn or first-hand accounts), tradition, channelled, or hypothesis. Research the entry with web search, using official and reputable sources.\n${RULES}\nBody: 380 to 560 words, with headings each on its own line starting with "## ": "What it is", "What happened", "What the record shows", "What remains open", "Why it matters". Summary: one or two sentences under 260 characters. Key points: exactly 3. Question: one discussion question. Sources: 2 to 5 items with title and https url, official sources first.\n${QUIZ}`,
    input: `Entry: ${b.title}\n${b.context ?? ""}\nOfficial source: ${b.source_name ?? ""} ${b.source_url ?? ""}`,
  };
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["on_topic", "headline", "summary", "body", "key_points", "question", "sources", "quiz"],
  properties: {
    on_topic: { type: "boolean" },
    headline: { type: "string" },
    summary: { type: "string" },
    body: { type: "string" },
    key_points: { type: "array", items: { type: "string" } },
    question: { type: "string" },
    sources: { type: "array", items: { type: "object", additionalProperties: false, required: ["title", "url"], properties: { title: { type: "string" }, url: { type: "string" } } } },
    quiz: { type: "array", items: { type: "object", additionalProperties: false, required: ["q", "options", "answer", "why"], properties: {
      q: { type: "string" }, options: { type: "array", items: { type: "string" } }, answer: { type: "integer" }, why: { type: "string" } } } },
  },
};

async function respond(body: Record<string, unknown>): Promise<Response> {
  let last: Response | null = null;
  for (const m of goodModel ? [goodModel] : MODELS) {
    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST", headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(110_000),
      body: JSON.stringify({ ...body, model: m }),
    });
    if (r.ok) { goodModel = m; return r; }
    last = r;
    const t = await r.clone().text().catch(() => "");
    if (!(r.status === 404 || (r.status === 400 && /model/i.test(t)))) return r;
  }
  return last!;
}

function outputText(j: any): string {
  if (typeof j.output_text === "string") return j.output_text;
  for (const o of j.output ?? []) for (const c of o.content ?? []) if (c.type === "output_text" && c.text) return c.text;
  return "";
}

const clip = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

async function write(b: Brief) {
  const p = prompt(b);
  const r = await respond({
    instructions: p.instructions, input: p.input, tools: [{ type: "web_search" }], max_output_tokens: 4000,
    text: { format: { type: "json_schema", name: "brief", strict: true, schema: SCHEMA } },
  });
  if (!r.ok) throw new Error(`openai ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  const d = JSON.parse(outputText(j));
  if (b.kind === "wire" && d.on_topic === false) {
    // Off-topic headline (shares a word only): remove it from the Wire; its brief goes with it.
    await sb(`/rest/v1/wire_items?id=eq.${encodeURIComponent(b.ref.slice(5))}`, { method: "DELETE" });
    return;
  }
  d.body = String(d.body ?? "").replace(/\s*\(\[[^\]]*\]\([^)]*\)\)/g, "").replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1");
  const words = String(d.body ?? "").split(/\s+/).filter(Boolean).length;
  if (words < (b.kind === "wire" ? 140 : 250)) throw new Error(`too short (${words} words)`);
  const sources = (Array.isArray(d.sources) ? d.sources : []).filter((s: any) => /^https:\/\//.test(String(s?.url ?? ""))).slice(0, 5)
    .map((s: any) => ({ title: clip(s.title, 200), url: clip(s.url, 1000) }));
  if (b.source_url && !sources.some((s: any) => s.url === b.source_url)) sources.unshift({ title: b.source_name ?? "Original report", url: b.source_url });
  const patch = {
    status: "done", summary: clip(d.summary, 600), body: clip(d.body, 12000),
    key_points: (Array.isArray(d.key_points) ? d.key_points : []).slice(0, 4).map((k: unknown) => clip(k, 200)),
    question: clip(d.question, 300), sources: sources.slice(0, 5), model: goodModel || MODEL, updated_at: new Date().toISOString(),
    quiz: (Array.isArray(d.quiz) ? d.quiz : []).filter((x: any) => Array.isArray(x?.options) && x.options.length === 4 && Number.isInteger(x.answer) && x.answer >= 0 && x.answer < 4).slice(0, 3)
      .map((x: any) => ({ q: clip(x.q, 240), options: x.options.map((o: unknown) => clip(o, 140)), answer: x.answer, why: clip(x.why, 300) })),
  };
  const headline = b.kind === "wire" ? cleanHeadline(d.headline) : "";
  const u = await sb(`/rest/v1/briefs?ref=eq.${encodeURIComponent(b.ref)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(headline ? { ...patch, title: headline, headline_ours: true } : patch) });
  if (!u.ok) throw new Error(`save ${u.status}: ${await u.text()}`);
  if (headline) await retitleWire(b.ref, headline);
}

const cleanHeadline = (h: unknown) => clip(String(h ?? "").replace(/^["'“]+|["'”]+$/g, "").replace(/\s+/g, " "), 120);
const retitleWire = (ref: string, title: string) =>
  sb(`/rest/v1/wire_items?id=eq.${encodeURIComponent(ref.slice(5))}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ title }) });

// Older Wire briefs were titled with the source's own headline. Give them ours, a few at a time, without web search.
async function retitleOld(n: number) {
  const rows = await sb(`/rest/v1/briefs?kind=eq.wire&status=eq.done&headline_ours=eq.false&select=ref,title,summary&limit=${n}`).then((r) => r.json()).catch(() => []);
  if (!Array.isArray(rows) || !rows.length) return 0;
  let done = 0;
  await Promise.all(rows.map(async (b: { ref: string; title: string; summary: string | null }) => {
    const r = await respond({
      instructions: "You write headlines for Alienbook's newsroom. Given a story's original headline and our summary, write Alienbook's own headline: under 90 characters, plain and factual, sentence case, English, lead with the finding or the event, not the institution; name an agency (NASA, ESA, the Pentagon) only when its own decision is the story, and never start with it; no outlet names, no question marks, no clickbait. Reply with the headline only.",
      input: `Original headline: ${b.title}\nOur summary: ${b.summary ?? ""}`, max_output_tokens: 400,
    });
    if (!r.ok) return;
    const h = cleanHeadline(outputText(await r.json()));
    if (h.length < 12) return;
    await sb(`/rest/v1/briefs?ref=eq.${encodeURIComponent(b.ref)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ title: h, headline_ours: true }) });
    await retitleWire(b.ref, h);
    done++;
  }));
  return done;
}

// Only the scheduler may run this: pg_cron sends a secret from Vault (private.cron_headers), checked in the database.
async function fromScheduler(req: Request): Promise<boolean> {
  const secret = req.headers.get("x-cron-secret") ?? "";
  if (!secret || secret.length > 200) return false;
  const r = await sb("/rest/v1/rpc/check_cron_secret", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ _secret: secret }) }).catch(() => null);
  return !!r?.ok && (await r.json().catch(() => false)) === true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  if (!(await fromScheduler(req))) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { "Content-Type": "application/json" } });
  if (!OPENAI_KEY) return new Response(JSON.stringify({ error: "no key" }), { status: 500 });
  const claimed = await sb("/rest/v1/rpc/claim_briefs", { method: "POST", body: JSON.stringify({ _n: 6 }) }).then((r) => r.json()).catch(() => []);
  const rows: Brief[] = Array.isArray(claimed) ? claimed : [];
  if (!rows.length) {
    const retitled = await retitleOld(12);
    return new Response(JSON.stringify({ claimed: 0, retitled }), { headers: { "Content-Type": "application/json" } });
  }
  const results = await Promise.allSettled(rows.map((b) => write(b)));
  const failed: string[] = [];
  await Promise.all(results.map(async (res, i) => {
    if (res.status === "rejected") {
      failed.push(`${rows[i].ref}: ${String(res.reason).slice(0, 160)}`);
      await sb(`/rest/v1/briefs?ref=eq.${encodeURIComponent(rows[i].ref)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "pending", updated_at: new Date().toISOString() }) });
    }
  }));
  return new Response(JSON.stringify({ claimed: rows.length, done: rows.length - failed.length, failed }), { headers: { "Content-Type": "application/json" } });
});
