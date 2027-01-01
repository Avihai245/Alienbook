// "What's happening", computed from the newsroom's own work the way a social timeline finds trends: the names that
// many stories this week are about (a place, a person, a mission, a program), not a fixed list of subjects. Stories
// about the same event are grouped, so one event is one trend. Every number is a count of real, finished stories
// (and real posts); nothing is estimated. Pure functions, shared by the right rail, Explore and the tests.
import { distinct, mixed } from "@/features/wire/sections";
import { isSoft } from "@/features/wire/soft";

export type Story = { id: string; title: string; summary: string | null; topic: string; at: string };
export type Trend = { name: string; topic: string; week: number; prev: number; posts: number; rising: boolean; href: string };

const WEEK = 7 * 86_400_000;

// Capitalised words that are not names.
const STOP = new Set(`UFO UFOs UAP UAPs US USA U.S UK EU AI TV The A An And But Or Nor So Yet New No Not None One Two Three Four Five Six Seven
Eight Nine Ten First Second Third Last Next Many Most Some Several January February March April May June July August September October
November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday Earth Sun Moon World Universe Year Day Night Today Week Scientists
Researchers Astronomers Archaeologists Experts Officials Witnesses Residents Study Studies Report Reports Paper Data Images Video Videos Photo
It Its This That These Those He She They We I You His Her Their Our Why How What When Where Who Which After Before During Over Under In On At
Of For With From By As To Into Near Ancient Archaeological Newly Recovered Rare Bright Blue Red Green Black White Unidentified Unknown Location
Source Medieval Isotope Queen Prince King Princess Pharaoh Emperor God Goddess News Flight Times Magazine Telescope Epic Space Station Air Force
Base Lab Laboratory University Institute Museum Ministry Department Office Agency Project Program Programme Mission Survey Center Centre Society
Council Committee Government President Governor Senator Rep Dr Mr Ms Mrs Professor Pacific Atlantic Ocean North South East West Northern Southern
Eastern Western Central Bronze Iron Stone Age Era Period Dynasty Empire Kingdom City Town Village Island River Mountain Valley Desert Sea Lake Bay Coast`.split(/\s+/));
const CONNECT = new Set(["of", "de", "la", "del", "da", "do", "von", "van", "al", "el", "du", "di"]);
const ROMAN = /^(I|II|III|IV|V|VI|VII|VIII|IX|X)$/;
const ALIAS: Record<string, string> = { JWST: "Webb", "James Webb": "Webb", "James Webb Space Telescope": "Webb" };
const TOKEN = /[\p{L}\p{N}][\p{L}\p{N}'’/.-]*/gu;
const SENTENCES = /[.!?:;]\s+|\s[—–-]\s|,\s/;

const clean = (t: string) => t.replace(/(’s|'s|’|')$/u, "").replace(/[.-]+$/u, "");
const isCap = (t: string) => /^\p{Lu}/u.test(t) || /^\d+\p{Lu}/u.test(t);
const named = (t: string) => t.length >= 2 && !STOP.has(t) && !/-\p{Ll}/u.test(t) && !/^\d+$/.test(t);
// "U.S." and "U.K." are written without their dots first, so they don't end a sentence.
const undot = (s: string) => s.replace(/\b(?:\p{Lu}\.){2,}/gu, (m) => m.replace(/\./g, ""));
const tokens = (s: string) => (s.match(TOKEN) ?? []).map(clean).filter(Boolean);
const acronym = (t: string) => /^\p{Lu}[\p{Lu}\p{N}/]+$/u.test(t);

/** Words written with a capital somewhere other than the start of a sentence: the corpus's names. */
function properNames(stories: Story[]): Set<string> {
  const out = new Set<string>();
  for (const s of stories) for (const text of [s.title, s.summary ?? ""]) for (const sent of undot(text).split(SENTENCES)) {
    const t = tokens(sent);
    for (let i = 1; i < t.length; i++) if (isCap(t[i])) out.add(t[i]);
  }
  return out;
}

/** The names in a piece of text: runs of capitalised words ("Minot Air Force Base", "Ramses II", "Epic of Erra"). */
export function namesIn(text: string, proper: Set<string>): string[] {
  const out: string[] = [];
  for (const sent of undot(text).split(SENTENCES)) {
    const t = tokens(sent);
    let cur: string[] = [];
    const flush = () => { while (cur.length && CONNECT.has(cur[cur.length - 1])) cur.pop(); if (cur.length) out.push(cur.join(" ")); cur = []; };
    t.forEach((w, i) => {
      // A capital at the start of a sentence proves nothing: there it counts only for a known name or an acronym.
      const ok = isCap(w) && (i > 0 || proper.has(w) || acronym(w)) && (named(w) || cur.length > 0);
      if (ok || (cur.length && (CONNECT.has(w) || ROMAN.test(w)))) cur.push(w); else flush();
    });
    flush();
  }
  return out;
}

/** Candidate names of one story: every full name, and each word of it that is a name on its own. */
function candidates(s: Story, proper: Set<string>): { all: Set<string>; title: Set<string> } {
  const all = new Set<string>(), title = new Set<string>();
  const add = (c: string, inTitle: boolean) => {
    const k = ALIAS[c] ?? c;
    if (!named(k) && !k.includes(" ")) return;
    all.add(k); if (inTitle) title.add(k);
  };
  for (const [text, inTitle] of [[s.title, true], [s.summary ?? "", false]] as const) {
    for (const n of namesIn(text, proper)) {
      add(n, inTitle);
      for (const w of n.split(" ")) if (!CONNECT.has(w) && !ROMAN.test(w)) add(w, inTitle);
    }
  }
  return { all, title };
}

/** Trends this week: names in at least `min` stories, one per event, most covered first. */
export function computeTrends(stories: Story[], now = Date.now(), opts: { min?: number; posts?: string[] } = {}): Trend[] {
  const min = opts.min ?? 2;
  const fresh = stories.filter((s) => !isSoft(s.title) && now - new Date(s.at).getTime() >= 0 && now - new Date(s.at).getTime() < 2 * WEEK);
  const proper = properNames(fresh);
  const week = new Map<string, Set<number>>(), prev = new Map<string, number>(), inTitle = new Map<string, number>(), topics = new Map<string, Map<string, number>>();
  fresh.forEach((s, i) => {
    const thisWeek = now - new Date(s.at).getTime() < WEEK;
    const { all, title } = candidates(s, proper);
    for (const c of all) {
      if (thisWeek) {
        (week.get(c) ?? week.set(c, new Set()).get(c)!).add(i);
        const tm = topics.get(c) ?? topics.set(c, new Map()).get(c)!;
        tm.set(s.topic, (tm.get(s.topic) ?? 0) + 1);
      } else prev.set(c, (prev.get(c) ?? 0) + 1);
    }
    if (thisWeek) for (const c of title) inTitle.set(c, (inTitle.get(c) ?? 0) + 1);
  });
  const score = (c: string) => week.get(c)!.size + (inTitle.get(c) ?? 0);
  const list = [...week.keys()].filter((c) => week.get(c)!.size >= min)
    .sort((a, b) => score(b) - score(a) || b.split(" ").length - a.split(" ").length || a.localeCompare(b));
  const chosen: { key: string; name: string }[] = [];
  for (const c of list) {
    const sc = week.get(c)!;
    // The same event under another name (Saqqara, Ramses II, Khaemwaset): keep the first.
    if (chosen.some((t) => overlap(sc, week.get(t.key)!) >= 0.5 * sc.size)) continue;
    // Prefer the fuller name when it covers almost as many stories ("Minot" → "Minot Air Force Base").
    const fuller = [...week.keys()].filter((d) => d !== c && ` ${d} `.includes(` ${c} `) && d.split(" ").length <= 4 && week.get(d)!.size >= 0.75 * sc.size)
      .sort((a, b) => week.get(b)!.size - week.get(a)!.size || b.length - a.length)[0];
    chosen.push({ key: c, name: fuller ?? c });
  }
  const posts = opts.posts ?? [];
  return chosen.map(({ key, name }) => {
    const n = week.get(key)!.size, p = prev.get(key) ?? 0;
    const topic = [...(topics.get(key) ?? new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "disclosure";
    return { name, topic, week: n, prev: p, posts: countPosts(posts, name), rising: n > p, href: `/explore?q=${encodeURIComponent(name)}` };
  }).sort((a, b) => b.week + b.posts - (a.week + a.posts) || Number(b.rising) - Number(a.rising));
}

function overlap(a: Set<number>, b: Set<number>) { let n = 0; for (const x of a) if (b.has(x)) n++; return n; }

function countPosts(posts: string[], name: string) {
  const re = new RegExp(`(^|[^\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}])`, "iu");
  return posts.filter((p) => re.test(p)).length;
}

/** The newest stories that are news (not entertainment or listings), from as many sections as there are. */
export function topStories(stories: Story[], n = 3): Story[] {
  return mixed(distinct(stories.filter((s) => !isSoft(s.title))), n);
}

/** "11 stories this week · 3 posts". */
export function trendCount(t: Pick<Trend, "week" | "posts">): string {
  const s = `${t.week.toLocaleString("en-US")} ${t.week === 1 ? "story" : "stories"} this week`;
  return t.posts ? `${s} · ${t.posts.toLocaleString("en-US")} ${t.posts === 1 ? "post" : "posts"}` : s;
}
