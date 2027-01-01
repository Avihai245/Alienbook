import Link from "next/link";
import type { ReactNode } from "react";
import { Eclipse } from "@/features/brand/Eclipse";

// About and editorial-standards pages: plain, specific statements of what Alienbook is and how its articles are
// made. Server components, readable without JavaScript.

function Page({ kicker, title, lead, hero, children }: { kicker: string; title: string; lead: string; hero?: ReactNode; children: ReactNode }) {
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      {hero}
      <article className="mx-auto max-w-[640px] px-5 pb-16 pt-8">
        {hero ? null : <><p className="text-[12px] font-bold uppercase tracking-[0.18em] text-ab-ink">{kicker}</p>
        <h1 className="mt-1 font-display text-[30px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">{title}</h1></>}
        <p className="mt-3 text-[17px] leading-[26px] text-ab-text2">{lead}</p>
        <div className="mt-6 space-y-7 text-[16px] leading-[26px] text-ab-text2 [&_a]:font-semibold [&_a]:text-ab-text [&_a:hover]:underline [&_h2]:mb-2 [&_h2]:text-[19px] [&_h2]:font-bold [&_h2]:text-ab-text [&_li]:ml-5 [&_li]:list-disc [&_li+li]:mt-1.5">{children}</div>
      </article>
    </main>
  );
}

function AboutHero() {
  return (
    <header className="relative overflow-hidden border-b border-ab-line bg-[#010202] text-white">
      <Eclipse desktop={{ x: 0.76, y: 0.45, r: 0.25 }} mobile={{ x: 0.8, y: 0.2, r: 0.14 }} />
      <h1 className="relative max-w-[480px] px-5 pb-10 pt-24 text-[42px] leading-[.98] sm:px-8 sm:py-16 sm:text-[50px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" }}>Share your life <span className="block" style={{ color: "#d3f82b" }}>with the universe.</span></h1>
    </header>
  );
}

export function AboutPage() {
  return (
    <Page kicker="About" title="What Alienbook is" hero={<AboutHero />} lead="Alienbook is the social network for everyone, from Earth to the farthest star. People come here to share their lives, meet others, talk about anything, build communities, play and meditate. It runs on karma: you rise by what you give. It is built on truth: our news and our Record show what they rest on.">
      <section>
        <h2>What you will find here</h2>
        <ul>
          <li><Link href="/communities">Communities</Link>, posts and encrypted direct messages: join a room, or start your own.</li>
          <li><Link href="/karma">Karma</Link>: your level rises when you share, answer and support others.</li>
          <li><Link href="/sound">Sound</Link> and <Link href="/games">Games</Link>: for meditation, rest, memory and focus.</li>
          <li><Link href="/astrology">Astrology</Link>: your birth chart with the real sky next to it, with what is measured and what is tradition kept apart.</li>
          <li><Link href="/wire">News</Link>: AI, business, blockchain, technology, space, disclosure, archaeology and everyday life, in plain words with the sources linked.</li>
          <li><Link href="/atlas/archive">The Record</Link>: the documented history and a timeline from 1947 to now, each entry with what is shown, what is claimed and what remains open.</li>
          <li><Link href="/learn">Learn</Link> and the <Link href="/channels">Academy</Link>: short courses and daily practices, with a question at the end of each lesson.</li>
        </ul>
      </section>
      <section>
        <h2>What we stand for</h2>
        <ul>
          <li><b className="text-ab-text">Evidence apart from belief.</b> Every article separates the documented record from claims and from open questions. You are free to believe what you like; we label which is which.</li>
          <li><b className="text-ab-text">Sources on the table.</b> Every article lists where it comes from, so you can check it yourself.</li>
          <li><b className="text-ab-text">No fake activity.</b> We never invent followers, views or reactions. Profiles run by the Alienbook Team carry a lime badge everywhere they appear, and are never counted as members. <Link href="/about/editorial">How we work</Link>.</li>
          <li><b className="text-ab-text">No health promises.</b> Breath and sound practices are offered for reflection and calm. They are not medical treatment.</li>
          <li><b className="text-ab-text">Your data stays yours.</b> No advertising profiles, end-to-end encrypted messages, and you can export or delete your account at any time in <Link href="/settings">Settings</Link>.</li>
        </ul>
      </section>
      <section>
        <h2>Karma and frequency</h2>
        <p>Karma counts what you contribute and learn here: posts others find useful, lessons finished, questions answered. Frequency levels are a playful way to show that progress. They say nothing about anyone’s worth as a person and have no cash value. <Link href="/karma">How karma works</Link>.</p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>Questions, corrections or press: write to us through <Link href="/support">Help &amp; support</Link>. Safety reports go through the report button on any post or profile, and appeals through <Link href="/safety">Safety</Link>.</p>
        <p className="mt-3"><Link href="/about/editorial">How we work</Link> · <Link href="/legal/terms">Terms</Link> · <Link href="/legal/privacy">Privacy</Link> · <Link href="/legal/community-guidelines">Community rules</Link></p>
      </section>
    </Page>
  );
}

export function EditorialPage() {
  return (
    <Page kicker="Editorial standards" title="How we work" lead="Every article on Alienbook (the news, the Record and written lessons) is made by the Alienbook Team: our newsroom system drafts it with AI from public sources, and it is published under the rules below. This page says it once, in full, because you deserve to know how what you read is made.">
      <section>
        <h2>How an article is made</h2>
        <ul>
          <li>A story enters from a public source: a news report, an official document, a hearing, a paper or a historical record.</li>
          <li>The newsroom reads the source and related public material, then writes the article in its own words. At most one short quotation is used, and it is marked.</li>
          <li>The original source and every other source used are listed at the end of the article, with links.</li>
          <li>Stories that turn out not to be about the subject (for example an unrelated story that only mentions a keyword) are removed automatically.</li>
        </ul>
      </section>
      <section>
        <h2>The rules every article follows</h2>
        <ul>
          <li><b className="text-ab-text">No invented facts.</b> Names, dates, numbers and quotations come from the sources. If something is not known, the article says so.</li>
          <li><b className="text-ab-text">Claims are labelled as claims.</b> “A witness said”, “the report states” and “researchers suggest” are kept apart from what is established.</li>
          <li><b className="text-ab-text">What remains open is named.</b> Record entries end with the questions the evidence does not settle.</li>
          <li><b className="text-ab-text">No medical claims.</b> Practice lessons describe what to do and what people report feeling, never cures or treatments.</li>
          <li><b className="text-ab-text">Neutral on politics.</b> We report what officials and institutions said and did, not which side to take.</li>
          <li><b className="text-ab-text">No money tips.</b> Business and blockchain stories explain what happened. They never predict prices or say what to buy or sell.</li>
        </ul>
      </section>
      <section>
        <h2>Mistakes and corrections</h2>
        <p>AI-assisted writing can be wrong. If you find an error, tell us through <Link href="/support">Help &amp; support</Link> with the article link. We check it against the sources, fix it, and rewrite the article if needed.</p>
      </section>
      <section>
        <h2>Posts by people</h2>
        <p>Posts, comments and communities are written by members and reflect their own views. They follow the <Link href="/legal/community-guidelines">Community rules</Link>. </p>
      </section>
      <section>
        <h2>The Alienbook Team&apos;s accounts</h2>
        <p>Accounts with a lime badge are ours, and none of them is a member. The official pages (Alien News, Alien Business and the others) share our stories. The <Link href="/guides">Guides</Link> are characters, not real people. These accounts post automatically, and their posts and pictures are made with AI. Ali is an AI assistant.</p>
        <p className="mt-3">Songs marked By Alienbook, the voice that reads articles aloud and the example portraits on our front page are made with AI too. News pictures are real file photos with their credit, or marked as an illustration.</p>
      </section>
    </Page>
  );
}
