// What Ali can look up and offer. Every read runs with the member's own token (or anonymously for public replies), so row
// security decides what Ali sees: never more than the member. Nothing here writes to the member's account.
import { briefHref, searchIndex, words, type Action, type Cards, type IndexItem } from "./lib.ts";

export type Ctx = {
  cards: Cards; actions: Action[]; images: { url: string; alt: string }[];
  /** PostgREST calls as the member (or anon). */
  rpc: <T>(fn: string, args: Record<string, unknown>) => Promise<T | null>;
  rows: <T>(path: string) => Promise<T[]>;
  index: () => Promise<IndexItem[]>;
  picture: ((prompt: string, shape: string, edit: boolean) => Promise<{ url: string } | { error: string }>) | null;
  uid: string | null;
};

const str = (description: string, extra: Record<string, unknown> = {}) => ({ type: "string", description, ...extra });
const opt = (description: string, extra: Record<string, unknown> = {}) => ({ type: ["string", "null"], description, ...extra });
const fn = (name: string, description: string, properties: Record<string, unknown>) =>
  ({ type: "function", name, description, strict: true, parameters: { type: "object", properties, required: Object.keys(properties), additionalProperties: false } });

const LIB_KINDS = ["news", "case", "history", "lesson", "lineage", "topic", "tracker", "game", "sound", "page"];
const SEARCH_LIBRARY = fn("search_library", "Search everything Alienbook publishes: news articles, UFO cases and files, historical events, lessons, lineages, topics, government programs, games, sound sessions, and the pages and settings of the site (for how-to questions).", {
  query: str("A few English key words"),
  kind: { type: ["string", "null"], enum: [...LIB_KINDS, null], description: "Limit to one kind, or null for all" },
  newest: { type: "boolean", description: "true to get the newest instead of the best matches" },
});
const READ_ARTICLE = fn("read_article", "Read the full text of an Alienbook article, case, event or lesson found with search_library.", { ref: str("The ref from the search result") });
const SEARCH_POSTS = fn("search_posts", "Search members' posts.", {
  query: opt("Key words or a #hashtag; null when only filtering"), from: opt("Only posts by this @handle"),
  days: { type: ["integer", "null"], description: "Only the last N days" }, sort: str("top or new", { enum: ["top", "new"] }),
});
export const PUBLIC_TOOLS = [SEARCH_LIBRARY, READ_ARTICLE, SEARCH_POSTS];
export const CHAT_TOOLS = [
  SEARCH_LIBRARY, READ_ARTICLE, SEARCH_POSTS,
  fn("search_people", "Find members and communities by name or subject. For members of a lineage give the lineage.", { query: str("Name, @handle or subject"), lineage: opt("A lineage key such as pleiadian, sirian, arcturian, grey, reptilian, nordic, starseed") }),
  fn("trending", "Hashtags people use most right now.", {}),
  fn("gatherings", "Events on Alienbook.", { scope: str("upcoming, or mine for the member's own", { enum: ["upcoming", "mine"] }) }),
  fn("my_account", "Read the member's own account: profile and numbers, notifications, their saved articles and posts, or their own recent posts.", { what: str("What to read", { enum: ["profile", "notifications", "saved", "my_posts"] }) }),
  fn("make_picture", "Make a picture from a description, or change the last picture in this chat (the member's photo or one you made).", {
    prompt: str("A detailed description in English: subject, setting, light, style"), shape: str("square, tall or wide", { enum: ["square", "tall", "wide"] }),
    change_last: { type: "boolean", description: "true to edit the last picture instead of making a new one" }, alt: str("One sentence describing the picture, in the member's language"),
  }),
  fn("offer_action", "Prepare an action in the member's account. It appears as a button; nothing happens until they press it.", {
    kind: str("post: open the composer with a draft. follow, unfollow, message: target is a @handle. join, leave: target is a community slug. save_article: target is an article ref. save_post: target is a post id. rsvp: target is a gathering id. mute_word: target is the word. theme: target is dark or light.",
      { enum: ["post", "follow", "unfollow", "message", "join", "leave", "save_article", "save_post", "rsvp", "mute_word", "theme"] }),
    target: opt("See kind; null for post"), text: opt("For post: the full draft, up to 2000 characters. Otherwise null"),
    with_picture: { type: "boolean", description: "For post: attach the last picture you made" },
  }),
];

const STEP: Record<string, string> = {
  search_library: "Searching Alienbook", read_article: "Reading the article", search_posts: "Looking through posts", search_people: "Finding people and communities",
  trending: "Checking what's trending", gatherings: "Checking gatherings", my_account: "Looking at your account", make_picture: "Making your picture", offer_action: "Preparing an action",
};
export const stepLabel = (name: string) => STEP[name] ?? "Working";

type Brief = { ref: string; kind: string; title: string; summary: string | null; updated_at: string };
type PostRow = { id: string; content: string; created_at: string; media_urls?: string[]; author: { handle: string; display_name: string } | null; counts?: { resonate: number; replies: number } };
type Person = { id: string; handle: string; display_name: string; species: string | null; bio: string | null; avatar_url: string | null; followers_count: number };
type Community = { id: string; slug: string; name: string; description: string | null; member_count: number; avatar_url: string | null };
type Gathering = { id: string; title: string; description: string | null; starts_at: string; mode: string; place: string | null; going: number; my_status: string | null };
const BRIEF_KIND: Record<string, [kind: string, sub: string]> = { wire: ["news", "The Wire"], archive: ["case", "The Record · Case"], timeline: ["history", "The Record · Timeline"], lesson: ["lesson", "Learn · Lesson"] };
const DB_KIND: Record<string, string> = { news: "wire", case: "archive", history: "timeline", lesson: "lesson" };
const enc = encodeURIComponent;
const short = (s: string | null | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const REF = /^(wire|archive|timeline|lesson):[A-Za-z0-9_.:-]{1,120}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function briefs(c: Ctx, query: string, kind: string | null, newest: boolean, limit: number): Promise<Brief[]> {
  const base = `briefs?status=eq.done&select=ref,kind,title,summary,updated_at${kind ? `&kind=eq.${kind}` : ""}`;
  const terms = words(query).slice(0, 8);
  if (!terms.length) return c.rows<Brief>(`${base}&order=created_at.desc&limit=${limit}`);
  const find = (q: string) => c.rows<Brief>(`${base}&search=wfts(english).${enc(q)}${newest ? "&order=created_at.desc" : ""}&limit=${newest ? limit : 40}`);
  let found = await find(terms.join(" "));                         // every word
  if (found.length < 3 && terms.length > 1) {
    const more = await find(terms.join(" or "));                   // then any word
    found = [...found, ...more.filter((m) => !found.some((f) => f.ref === m.ref))];
  }
  if (newest) return found.slice(0, limit);
  const score = (b: Brief) => { const t = b.title.toLowerCase(), s = (b.summary ?? "").toLowerCase(); return terms.reduce((n, w) => n + (t.includes(w) ? 3 : 0) + (s.includes(w) ? 1 : 0), 0); };
  return found.map((b, i) => ({ b, s: score(b) - i / 100 })).sort((x, y) => y.s - x.s).slice(0, limit).map((x) => x.b);
}

const postOut = (c: Ctx, p: PostRow) => ({
  card: c.cards.add({ kind: "post", title: short(p.content, 180) || "A picture post", sub: `@${p.author?.handle ?? "deleted"}`, href: `/post/${p.id}`, image: p.media_urls?.find((u) => !/\.(mp4|webm|mov)/i.test(u)) ?? null }).id,
  post_id: p.id, by: p.author?.handle, text: short(p.content, 500), at: p.created_at.slice(0, 16), likes: p.counts?.resonate, replies: p.counts?.replies,
});

/** Runs one tool. The answer goes to the model as JSON; problems are answers too, so the model can say what happened. */
export async function run(name: string, a: Record<string, unknown>, c: Ctx): Promise<unknown> {
  const s = (k: string) => (typeof a[k] === "string" ? (a[k] as string).trim() : "");
  switch (name) {
    case "search_library": {
      const kind = LIB_KINDS.includes(s("kind")) ? s("kind") : null, q = s("query").slice(0, 200);
      const [db, stat] = await Promise.all([
        !kind || DB_KIND[kind] ? briefs(c, q, kind ? DB_KIND[kind] : null, a.newest === true, kind ? 10 : 7) : [],
        !kind || !DB_KIND[kind] ? c.index().then((i) => searchIndex(i, q, kind ? [kind] : null, kind ? 10 : 6)) : [],
      ]);
      return { results: [
        ...db.map((b) => ({ card: c.cards.add({ kind: BRIEF_KIND[b.kind]?.[0] ?? "news", title: b.title, sub: BRIEF_KIND[b.kind]?.[1] ?? "Alienbook", href: briefHref(b.ref) }).id, ref: b.ref, title: b.title, summary: short(b.summary, 320), date: b.updated_at.slice(0, 10) })),
        ...stat.map((i) => ({ card: c.cards.add({ kind: i.kind, title: i.title, sub: i.sub, href: i.href }).id, kind: i.kind, title: i.title, about: short(i.text, 420) })),
      ] };
    }
    case "read_article": {
      if (!REF.test(s("ref"))) return { error: "not an article ref" };
      const [b] = await c.rows<Brief & { body: string; sources: { title: string; url: string }[] | null }>(`briefs?ref=eq.${enc(s("ref"))}&status=eq.done&select=ref,kind,title,summary,updated_at,body,sources`);
      if (!b) return { error: "not found" };
      const card = c.cards.add({ kind: BRIEF_KIND[b.kind]?.[0] ?? "news", title: b.title, sub: BRIEF_KIND[b.kind]?.[1] ?? "Alienbook", href: briefHref(b.ref) }).id;
      return { card, title: b.title, date: b.updated_at.slice(0, 10), text: (b.body ?? b.summary ?? "").slice(0, 9000), sources: (b.sources ?? []).slice(0, 6).map((x) => x.title) };
    }
    case "search_posts": {
      const days = Number(a.days) > 0 ? Math.min(Number(a.days), 3650) : null;
      const r = await c.rpc<{ items: PostRow[] }>("search_posts", { _q: s("query") || null, _from: s("from") || null, _since: days ? new Date(Date.now() - days * 864e5).toISOString().slice(0, 10) : null, _sort: s("sort") === "new" ? "new" : "top", _limit: 10 });
      return { posts: (r?.items ?? []).map((p) => postOut(c, p)) };
    }
    case "search_people": {
      const line = s("lineage").toLowerCase();
      const [r, tribe] = await Promise.all([
        s("query") ? c.rpc<{ beings: Person[]; communities: Community[] }>("search", { _q: s("query").slice(0, 80), _kind: "suggest", _limit: 8 }) : null,
        /^[a-z_]{3,20}$/.test(line) ? c.rpc<Person[]>("discover_beings", { _species: line, _limit: 8, _offset: 0 }) : null,
      ]);
      const people = [...new Map([...(tribe ?? []), ...(r?.beings ?? [])].map((p) => [p.id, p])).values()].slice(0, 10);
      return {
        people: people.map((p) => ({ card: c.cards.add({ kind: "person", title: p.display_name, sub: `@${p.handle}`, href: `/profile/${p.handle}`, image: p.avatar_url }).id, handle: p.handle, name: p.display_name, lineage: p.species, bio: short(p.bio, 160), followers: p.followers_count })),
        communities: (r?.communities ?? []).map((m) => ({ card: c.cards.add({ kind: "community", title: m.name, sub: `Community · ${m.member_count} ${m.member_count === 1 ? "member" : "members"}`, href: `/communities/${m.slug}`, image: m.avatar_url }).id, slug: m.slug, name: m.name, about: short(m.description, 200) })),
      };
    }
    case "trending": {
      const t = await c.rpc<{ hashtags: { tag: string; count: number }[] }>("get_trending", { _hours: 168 });
      return { hashtags: (t?.hashtags ?? []).slice(0, 12).map((h) => ({ card: c.cards.add({ kind: "topic", title: `#${h.tag}`, sub: `${h.count} ${h.count === 1 ? "post" : "posts"} this week`, href: `/explore?q=${enc("#" + h.tag)}` }).id, tag: h.tag, posts: h.count })) };
    }
    case "gatherings": {
      const g = await c.rpc<Gathering[]>("get_gatherings", { _scope: s("scope") === "mine" ? "mine" : "upcoming", _limit: 10 });
      return { gatherings: (g ?? []).map((x) => ({ card: c.cards.add({ kind: "gathering", title: x.title, sub: `Gathering · ${x.starts_at.slice(0, 10)} · ${x.mode === "online" ? "Online" : x.place ?? "In person"}`, href: `/gatherings/${x.id}` }).id, id: x.id, title: x.title, about: short(x.description, 240), starts_at: x.starts_at, where: x.mode === "online" ? "online" : x.place, going: x.going, my_status: x.my_status })) };
    }
    case "my_account": {
      if (!c.uid) return { error: "not signed in" };
      if (s("what") === "notifications") {
        const n = await c.rpc<{ items: { type: string; read: boolean; created_at: string; actor: { handle: string } | null; payload: Record<string, unknown> }[] }>("get_notifications", { _filter: "all", _limit: 20 });
        c.cards.add({ kind: "page", title: "Notifications", sub: "Your account", href: "/notifications" });
        return { notifications: (n?.items ?? []).filter((x) => !x.type.startsWith("message")).map((x) => ({ type: x.type, from: x.actor?.handle ?? null, at: x.created_at.slice(0, 16), new: !x.read, excerpt: short(String(x.payload?.excerpt ?? x.payload?.text ?? ""), 160) })) };
      }
      if (s("what") === "saved") {
        const [items, posts] = await Promise.all([
          c.rows<{ briefs: Brief | null }>(`saved_items?user_id=eq.${c.uid}&select=briefs(ref,kind,title,summary,updated_at)&order=created_at.desc&limit=30`),
          c.rpc<{ items: PostRow[] }>("get_feed", { _kind: "bookmarks", _limit: 20 }),
        ]);
        return { articles: items.flatMap((x) => (x.briefs ? [{ card: c.cards.add({ kind: BRIEF_KIND[x.briefs.kind]?.[0] ?? "news", title: x.briefs.title, sub: BRIEF_KIND[x.briefs.kind]?.[1] ?? "Alienbook", href: briefHref(x.briefs.ref) }).id, ref: x.briefs.ref, title: x.briefs.title, summary: short(x.briefs.summary, 200) }] : [])), posts: (posts?.items ?? []).map((p) => postOut(c, p)) };
      }
      const me = await c.rpc<{ handle: string; display_name: string; bio: string | null; species: string | null; followers_count: number; following_count: number; posts_count: number; created_at: string }>("get_my_profile", {});
      if (!me) return { error: "profile not available" };
      if (s("what") === "my_posts") return { posts: ((await c.rpc<{ items: PostRow[] }>("get_feed", { _kind: "profile_posts", _target: me.handle, _limit: 15 }))?.items ?? []).map((p) => postOut(c, p)) };
      return { handle: me.handle, name: me.display_name, bio: me.bio, lineage: me.species, followers: me.followers_count, following: me.following_count, posts: me.posts_count, joined: me.created_at.slice(0, 10) };
    }
    case "make_picture": {
      if (!c.picture) return { error: "pictures are not available here" };
      if (c.images.length) return { error: "one picture per message" };
      const r = await c.picture(s("prompt").slice(0, 3000), s("shape"), a.change_last === true);
      if ("error" in r) return { error: r.error === "limit" ? "the member has used all of today's pictures; membership gives more" : r.error === "refused" ? "the picture service refused this description" : "the picture could not be made, nothing was charged" };
      c.images.push({ url: r.url, alt: short(s("alt"), 200) });
      return { done: true, note: "The picture is shown under your reply." };
    }
    case "offer_action": return offer(a, c);
  }
  return { error: "unknown tool" };
}

/** Checks that what the button will do is real, with the member's own rights, before it is offered. */
async function offer(a: Record<string, unknown>, c: Ctx): Promise<unknown> {
  const kind = String(a.kind) as Action["kind"], target = typeof a.target === "string" ? a.target.trim() : "";
  if (!c.uid) return { error: "not signed in" };
  if (c.actions.length >= 4) return { error: "four actions at most" };
  const push = (x: Omit<Action, "id" | "kind">) => { c.actions.push({ id: `a${c.actions.length + 1}`, kind, ...x }); return { offered: x.label, note: "Waiting for the member to press the button." }; };
  if (kind === "post") {
    const text = typeof a.text === "string" ? a.text.trim().slice(0, 2000) : "";
    if (!text) return { error: "the draft is empty" };
    return push({ label: "Review and post", text, ...(a.with_picture === true && c.images[0] ? { image: c.images[0].url } : {}) });
  }
  if (kind === "theme") return target === "dark" || target === "light" ? push({ label: target === "dark" ? "Switch to dark" : "Switch to light", target }) : { error: "dark or light" };
  if (kind === "mute_word") return target.length > 1 && target.length <= 60 ? push({ label: `Mute “${target}”`, target }) : { error: "give one word" };
  if (kind === "follow" || kind === "unfollow" || kind === "message") {
    const p = await c.rpc<Person & { viewer?: { is_me: boolean; following: boolean; can_message?: boolean; can_follow?: boolean } }>("get_profile", { _handle: target.replace(/^@/, "") });
    if (!p || p.viewer?.is_me) return { error: "no such member" };
    if (kind === "follow" && p.viewer?.following) return { error: "already following" };
    if (kind === "unfollow" && !p.viewer?.following) return { error: "not following them" };
    if ((kind === "message" && p.viewer?.can_message === false) || (kind === "follow" && p.viewer?.can_follow === false)) return { error: "this member does not allow it" };
    return push({ label: `${{ follow: "Follow", unfollow: "Unfollow", message: "Message" }[kind]} @${p.handle}`, target: p.id, name: p.handle });
  }
  if (kind === "join" || kind === "leave") {
    const m = await c.rpc<Community & { viewer: { role: string | null; banned: boolean } }>("get_community", { _slug: target });
    if (!m || m.viewer.banned) return { error: "no such community" };
    if (kind === "join" && m.viewer.role) return { error: "already a member" };
    if (kind === "leave" && (!m.viewer.role || m.viewer.role === "owner")) return { error: m.viewer.role ? "an owner cannot leave" : "not a member" };
    return push({ label: `${kind === "join" ? "Join" : "Leave"} ${m.name}`, target: m.id, name: m.slug });
  }
  if (kind === "save_article") {
    if (!REF.test(target)) return { error: "not an article ref" };
    const [b] = await c.rows<Brief>(`briefs?ref=eq.${enc(target)}&status=eq.done&select=ref,title`);
    return b ? push({ label: `Save “${short(b.title, 50)}${b.title.length > 50 ? "…" : ""}”`, target: b.ref }) : { error: "not found" };
  }
  if (!UUID.test(target)) return { error: "needs an id from a search result" };
  if (kind === "save_post") { const t = await c.rpc<{ post: PostRow | null }>("get_thread", { _id: target }); return t?.post ? push({ label: `Save the post by @${t.post.author?.handle ?? "deleted"}`, target }) : { error: "not found" }; }
  if (kind === "rsvp") { const g = await c.rpc<Gathering>("get_gathering", { _id: target }); return g ? push({ label: `I'm going: ${short(g.title, 50)}`, target }) : { error: "not found" }; }
  return { error: "unknown action" };
}
