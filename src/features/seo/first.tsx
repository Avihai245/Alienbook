import "server-only";
// What a visitor sees before the live screen has loaded, and what a search engine reads: the same words and links the
// screen itself shows, rendered on the server. Without it these pages reached search engines empty.
import Link from "next/link";
import { anonServerClient } from "@/lib/supabase/server";
import { publicCommunity, excerpt } from "@/lib/seo";
import { GAMES } from "@/features/extras/games/catalog";
import { cleanText, paragraphs } from "@/features/academy/content";
import type { Post } from "@/lib/types";
import { serverCourses, serverLesson } from "./lessons";

const h1 = "text-[30px] font-extrabold leading-[36px] tracking-[-0.025em] text-ab-text";
const row = "block border-b border-ab-line px-5 py-4 transition-colors hover:bg-ab-text/[0.03]";
const name = "block text-[17px] font-bold leading-[22px] text-ab-text", say = "mt-1 line-clamp-2 block text-[15px] leading-5 text-ab-muted";

export async function LessonFirst({ course, lesson }: { course: string; lesson: string }) {
  const l = await serverLesson(course, lesson);
  if (!l) return null;
  return (
    <article className="mx-auto max-w-[620px] px-6 pb-16 pt-8">
      <p className="text-[14px] text-ab-muted"><Link href={`/channels/${l.course.id}`} className="hover:underline">{l.course.title}</Link></p>
      <h1 className={`${h1} mt-2`}>{l.title}</h1>
      <div className="mt-6 space-y-6">{paragraphs(l.body).map((p, i) => (p.startsWith("## ") ? <h2 key={i} className="!mt-10 text-[23px] font-extrabold leading-7 text-ab-text">{cleanText(p)}</h2> : <p key={i} className="whitespace-pre-line text-[18px] leading-[30px] text-ab-text2">{cleanText(p)}</p>))}</div>
      {l.next ? <p className="mt-10"><Link href={`/channels/${l.course.id}/${l.next.id}`} className="font-bold text-ab-text hover:underline">Next lesson: {l.next.title}</Link></p> : null}
    </article>
  );
}

export async function CourseFirst({ id }: { id: string }) {
  const c = (await serverCourses()).find((x) => x.id === id);
  if (!c) return null;
  return (
    <div>
      <header className="border-b border-ab-line px-5 py-6"><h1 className={h1}>{c.title}</h1>{c.teaser ? <p className="mt-3 text-[16px] leading-6 text-ab-text2">{c.teaser}</p> : null}</header>
      <ol>{c.lessons.map((l) => <li key={l.id}><Link href={`/channels/${c.id}/${l.id}`} className={row}><span className={name}>{l.title}</span></Link></li>)}</ol>
    </div>
  );
}

export async function CourseLinks() {
  return <ul>{(await serverCourses()).map((c) => <li key={c.id}><Link href={`/channels/${c.id}`} className={row}><span className={name}>{c.title}</span>{c.teaser ? <span className={say}>{c.teaser}</span> : null}</Link></li>)}</ul>;
}

export async function CommunityFirst({ slug }: { slug: string }) {
  const c = await publicCommunity(slug);
  if (!c || c.visibility === "private" || c.status !== "active") return null;
  const sb = anonServerClient();
  // Read as a signed-out visitor, so only posts anyone may see can appear here.
  const { data } = sb ? await sb.rpc("get_feed", { _kind: "community", _limit: 12, _before: null, _before_id: null, _offset: 0, _tag: null, _target: slug }) : { data: null };
  const posts = ((data as { items?: Post[] } | null)?.items ?? []).filter((p) => !p.deleted && p.visibility === "public" && !p.author?.is_protected && p.content?.trim());
  return (
    <div>
      <header className="border-b border-ab-line px-5 py-6"><h1 className={h1}>{c.name}</h1>{c.description ? <p className="mt-3 text-[16px] leading-6 text-ab-text2">{c.description}</p> : null}</header>
      <ul>{posts.map((p) => <li key={p.id}><Link href={`/post/${p.id}`} className={row}><span className="block text-[14px] text-ab-muted">{p.author?.display_name}</span><span className="mt-1 block text-[16px] leading-6 text-ab-text">{excerpt(p.content, 400)}</span></Link></li>)}</ul>
    </div>
  );
}

export async function CommunityLinks() {
  const sb = anonServerClient();
  const { data } = sb ? await sb.from("communities").select("slug,name,description").eq("visibility", "public").eq("status", "active").order("created_at", { ascending: true }).limit(60) : { data: null };
  return <ul>{((data ?? []) as { slug: string; name: string; description: string | null }[]).map((c) => <li key={c.slug}><Link href={`/communities/${c.slug}`} className={row}><span className={name}>{c.name}</span>{c.description ? <span className={say}>{c.description}</span> : null}</Link></li>)}</ul>;
}

export function GameList() {
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <header className="border-b border-ab-line px-5 py-6"><h1 className={h1}>Games</h1><p className="mt-2 text-[16px] leading-6 text-ab-text2">{GAMES.length} quick games for your mind.</p></header>
      <ul>{GAMES.map((g) => <li key={g.key}><Link href={`/games?game=${g.key}`} className={row}><span className={name}>{g.name}</span><span className={say}>{g.desc}</span></Link></li>)}</ul>
    </main>
  );
}
