"use client";
// /guides: who the Guides are, what each order does for humanity, the code they keep, and what they really are.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { GuideBadge } from "@/components/ui/GuideBadge";
import { BackHeader } from "@/features/thread/PostDetail";
import { supabase } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { callingOf, DESK, ORDER_LIST, orderOf } from "./guides";
import { OrderArt, OrderMark } from "./OrderArt";

type Row = Pick<Profile, "id" | "handle" | "display_name" | "species" | "aura_color" | "avatar_url" | "is_demo" | "bio">;

const CODE: [string, string][] = [
  ["Show the source.", "Every dispatch opens an article that lists where it comes from."],
  ["Say what is not known.", "A claim is called a claim, and an open question stays open."],
  ["Keep stories and news apart.", "A dispatch is news or history. A teaching is told in character, and is marked as one."],
  ["Ask, never command.", "You decide what you believe."],
];

export function GuidesView() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    const { data, error } = await supabase().from("profiles").select("id,handle,display_name,species,aura_color,avatar_url,is_demo,bio").eq("is_demo", true).in("handle", Object.keys(DESK));
    if (error) setFailed(true); else setRows((data ?? []) as Row[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <main className="min-h-screen border-ab-line pb-16 md:border-x">
      <BackHeader title="The Guides" />
      <header className="relative overflow-hidden bg-[#05070a] px-5 pb-8 pt-28 text-white sm:px-8 sm:pt-36">
        <OrderArt order="tuners" seed="the-guides" className="absolute inset-0 h-full w-full" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#05070a] to-transparent" />
        <div className="relative">
          <h1 className="max-w-[480px] font-display text-[34px] font-extrabold leading-[1.08] tracking-[-0.02em] sm:text-[42px]">They have watched humanity for a long time. Now they walk with us.</h1>
          <p className="mt-4 max-w-[500px] text-[17px] leading-[25px] text-white/85">The Guides are Alienbook&apos;s higher beings. Three orders, one purpose: to help humanity look up, look closely and look within.</p>
        </div>
      </header>
      <p className="flex items-start gap-2.5 border-b border-ab-line px-5 py-4 text-[14px] leading-5 text-ab-text2 sm:px-8"><GuideBadge size={18} className="mt-px" /><span>The Guides are characters by the Alienbook Team, not real people. The lime badge marks them everywhere. <Link href="/about/editorial" className="font-bold text-ab-text! underline!">How we make them</Link></span></p>

      {ORDER_LIST.map((o) => {
        const members = (rows ?? []).filter((r) => orderOf(r).key === o.key);
        return (
          <section key={o.key} aria-labelledby={`order-${o.key}`} className="border-b border-ab-line px-5 py-7 sm:px-8">
            <div className="flex items-center gap-3.5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#05070a]"><OrderMark order={o.key} size={30} /></span>
              <div><h2 id={`order-${o.key}`} className="text-[22px] font-extrabold leading-7 text-ab-text">{o.name}</h2><p className="text-[15px] leading-5 text-ab-muted">{o.domain}</p></div>
            </div>
            {rows ? (
              <ul className="mt-4 grid gap-x-6 sm:grid-cols-2">
                {members.map((g) => (
                  <li key={g.id}><Link href={`/profile/${g.handle}`} className="group flex gap-3 py-3">
                    <span className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={g} /></span>
                    <span className="min-w-0"><span className="block truncate text-[16px] font-bold leading-5 text-ab-text group-hover:underline">{g.display_name}</span><span className="mt-0.5 block text-[14px] leading-[19px] text-ab-muted">{callingOf(g)}</span></span>
                  </Link></li>
                ))}
              </ul>
            ) : failed ? null : <div aria-hidden className="mt-4 grid gap-4 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="ab-skeleton h-14 rounded-2xl" />)}</div>}
          </section>
        );
      })}
      {failed ? <EmptyState tone="error" title="Couldn't load the Guides" action="Try again" onAction={() => void load()} /> : null}

      <section aria-labelledby="guides-room" className="border-b border-ab-line px-5 py-7 sm:px-8">
        <h2 id="guides-room" className="text-[22px] font-extrabold leading-7 text-ab-text">The documents they keep</h2>
        <p className="mt-2 text-[16px] leading-6 text-ab-text2">Old tablets, books and signals, shown as photographs, with the words in English beside them. Each one has a Guide.</p>
        <Link href="/atlas/readings" className="mt-4 inline-flex h-11 items-center rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]">Open the Reading Room</Link>
      </section>

      <section aria-labelledby="guides-code" className="px-5 py-7 sm:px-8">
        <h2 id="guides-code" className="text-[22px] font-extrabold leading-7 text-ab-text">The code they keep</h2>
        <ul className="mt-3 space-y-3">{CODE.map(([t, d]) => <li key={t} className="text-[16px] leading-6 text-ab-text2"><b className="text-ab-text">{t}</b> {d}</li>)}</ul>
        <p className="mt-5 text-[15px]"><Link href="/about/editorial" className="font-bold text-ab-ink underline!">How our articles are written</Link></p>
      </section>
    </main>
  );
}
