// What someone who has never heard of Alienbook sees first, from an ad, a search or a friend's link. It shows the
// product by letting them use it. First a social network for everyone (a flight through the eye into ordinary life, the feed, the
// species, the world, communities), then its engine, karma, and its ground, truth (sources, our history, the Record), then sound, games and the rest. No quizzes or forms to fill in. Always on black, whatever the app's theme. Every number is counted from real content.
import Link from "next/link";
import type { ReactNode } from "react";
import { Eclipse } from "@/features/brand/Eclipse";
import { ArrivalForm } from "@/features/arrival/ArrivalForm";
import { RecordGalaxy } from "@/features/atlas/RecordGalaxy";
import { TIMELINE } from "@/features/atlas/timeline";
import { PathSky } from "@/features/learn/PathSky";
import { PATHS } from "@/features/learn/paths";
import { RoomScene, ROOM_SCENES } from "@/features/communities/RoomScene";
import { FOUNDING_LIMIT } from "@/features/profiles/founding";
import { FrequencyLadder } from "@/features/karma/FrequencyLadder";
import { GAMES } from "@/features/extras/games/catalog";
import { AllHere } from "./AllHere";
import { Gathering } from "./Gathering";
import { Voyage } from "./Voyage";
import { World } from "./World";
import { LifeFeed } from "./LifeFeed";
import { Species } from "./Species";
import { History } from "./History";
import { SideBySide } from "./SideBySide";
import { SoundRoom } from "./SoundRoom";
import { GameRoom } from "./GameRoom";
import { GuestTop, JoinLink } from "./chrome";
import { MemberRedirect } from "./MemberRedirect";

export type LandingRoom = { slug: string; name: string; description: string | null };
export type LandingStory = { id: string; title: string };

const display = { fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" } as const;
const wrap = "mx-auto max-w-[1240px] px-5 sm:px-8";
const H = ({ children, id }: { children: ReactNode; id: string }) => <h2 id={id} className="ab-rise max-w-[820px] text-balance text-[clamp(34px,5vw,62px)] leading-[1.02] text-white" style={display}>{children}</h2>;
const P = ({ children }: { children: ReactNode }) => <p className="ab-rise mt-5 max-w-[600px] text-[18px] leading-7 text-white/75">{children}</p>;
const more = "mt-6 inline-flex min-h-11 items-center text-[17px] font-bold text-[#d3f82b] hover:text-[#d3f82b] hover:underline";

export function Landing({ rooms, stories }: { rooms: LandingRoom[]; stories: LandingStory[] }) {
  const shown = Object.keys(ROOM_SCENES).map((s) => rooms.find((r) => r.slug === s)).filter((r): r is LandingRoom => !!r);
  return (
    <div className="relative bg-[#010202] text-white">
      <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("alienbook-auth")&&!/code=|access_token|error/.test(location.search+location.hash))location.replace("/feed"+location.search)}catch(e){}` }} />
      <MemberRedirect />
      <main id="main">
        <Voyage>
          <GuestTop />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[41%] flex max-md:[@media(max-height:740px)]:hidden [mask-image:linear-gradient(#000_78%,transparent)] md:-bottom-[1vw] md:top-auto [&_.ab-you]:hidden">
            <Gathering you={false} className="h-[26vw] md:!w-1/2 md:h-[13vw]" /><Gathering you={false} className="hidden !w-1/2 -scale-x-100 md:block md:h-[13vw]" />
          </div>
          <div className={`${wrap} relative mt-auto w-full pb-7 md:my-auto md:pb-24`}>
            <h1 className="max-w-[640px] text-[clamp(40px,5.35vw,76px)] leading-[.97] text-white" style={display}>The social network for every species. <span className="block text-[#d3f82b]">Humans too.</span></h1>
            <p className="mt-4 max-w-[480px] text-[18px] leading-[26px] text-white/90 md:mt-5 md:text-[20px] md:leading-[29px]">Share your life, find your people, talk about anything. Powered by karma. Built on truth.</p>
            <div className="mt-6 flex flex-wrap items-center gap-3"><JoinLink className="h-[52px] px-7 text-[17px] md:h-14 md:px-8">Join free</JoinLink><Link href="/feed" className="inline-flex h-[52px] items-center rounded-full border border-white/40 bg-black/40 px-6 text-[17px] font-bold text-white hover:bg-white/10 hover:text-white md:h-14">Look around first</Link></div>
          </div>
        </Voyage>

        <section aria-labelledby="life" className="overflow-hidden">
          <div className={`${wrap} grid items-center gap-12 py-20 md:py-28 lg:grid-cols-[1fr_1.05fr] lg:gap-16`}>
            <div><H id="life">Your whole life belongs here.</H><P>Your dinner, your dog, your new job, the dream you had last night. Share photos, videos, stories and polls. Follow friends, start a group, send a private message.</P><P>UFO files are here as well. They are one subject out of many.</P><div className="mt-8"><JoinLink>Share your first post</JoinLink></div></div>
            <LifeFeed />
          </div>
        </section>

        <section aria-labelledby="species" className="overflow-hidden border-t border-white/12 py-20 md:py-28">
          <div className={wrap}><H id="species">One network. Every species.</H><P>When you join, you choose what you are. Greys, Pleiadians, Reptilians, and of course humans. Everyone gets the same welcome.</P></div>
          <div className="mt-10"><Species /></div>
        </section>

        <section aria-labelledby="world" className="relative overflow-hidden border-t border-white/12 pt-20 md:pt-28">
          <div className={`${wrap} text-center`}>
            <h2 id="world" className="ab-rise mx-auto max-w-[1100px] text-balance text-[clamp(42px,7vw,88px)] leading-[.98] text-white" style={display}>Eight billion humans.<br />And everyone else.</h2>
            <p className="ab-rise mx-auto mt-5 max-w-[620px] text-[18px] leading-7 text-white/85 md:text-[20px] md:leading-[30px]">Wherever you live, whatever you believe and whatever you are, say hello.</p>
          </div>
          <World className="mt-4 h-[420px] md:mt-8 md:h-[640px]" />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-40 bg-gradient-to-t from-[#010202] to-transparent md:block" />
        </section>

        {shown.length ? (
          <section aria-labelledby="rooms" className="border-t border-white/12 py-20 md:py-28">
            <div className={wrap}>
              <H id="rooms">Find your people, or bring them together.</H>
              <P>A community can be about anything: your street, your band, your stars. Join one, or start yours.</P>
              <ul className="mt-9 grid gap-4 md:grid-cols-6">
                {shown.map((r, i) => (
                  <li key={r.slug} className={i < 2 ? "md:col-span-3" : "md:col-span-2"}>
                    <Link href={`/communities/${r.slug}`} className="group relative block h-[250px] overflow-hidden rounded-xl border border-white/15 text-white hover:border-[#d3f82b] hover:text-white md:h-[300px]">
                      <RoomScene slug={r.slug} className="absolute inset-x-0 top-0 h-[72%] w-full transition-transform duration-700 group-hover:scale-105" />
                      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black from-25% via-black/50 via-45% to-transparent to-70%" />
                      <span className="absolute inset-x-0 bottom-0 block p-5"><span className="block text-[23px] font-bold leading-7">{r.name}</span>{r.description ? <span className="mt-1 line-clamp-2 block text-[15px] leading-[21px] text-white/80">{r.description}</span> : null}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href="/communities" className={more}>All communities</Link>
            </div>
          </section>
        ) : null}

        <section aria-labelledby="karma" className="border-t border-white/12">
          <div className={`${wrap} grid gap-10 py-20 md:py-28 lg:grid-cols-[1fr_1.25fr] lg:items-center lg:gap-16`}>
            <div><H id="karma">Karma is the engine.</H><P>You earn it when you share, answer and support others. The more you give, the further your posts travel, through seven levels, from Dormant to Source.</P>
              <dl className="mt-7 max-w-[420px] text-[18px] leading-7">{[["Write a post", "+4"], ["Reply to someone", "+2"], ["Support someone's post", "+1"]].map(([k, v]) => <div key={k} className="flex items-baseline justify-between border-t border-white/15 py-3"><dt className="text-white/85">{k}</dt><dd className="font-bold tabular-nums text-[#d3f82b]">{v}</dd></div>)}</dl>
              <Link href="/karma" className={more}>How karma works</Link></div>
            <FrequencyLadder />
          </div>
        </section>

        <section aria-labelledby="truth" className="overflow-hidden border-t border-white/12 pt-20 md:pt-28">
          <div className={`${wrap} grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16`}>
            <div>
              <H id="truth">Truth is the ground.</H>
              <P>On other networks, an official file and a campfire story look the same. On our Record, every entry says what it rests on: a document, a witness, or a story handed down. Our news names its sources.</P>
              <P>So you can talk about anything, and still know what is known.</P>
            </div>
            <SideBySide />
          </div>
          <h3 className={`${wrap} ab-rise mt-20 text-balance text-[clamp(28px,3.6vw,44px)] leading-[1.06] text-white md:mt-28`} style={display}>And we have been asking for a very long time.</h3>
          <div className="mt-8"><History /></div>
          <div className={`${wrap} mt-16 md:mt-24`}><h3 id="record" className="ab-rise text-balance text-[clamp(28px,3.6vw,44px)] leading-[1.06] text-white" style={display}>Every light here is something on the record.</h3><P>{TIMELINE.length} entries, from a broadsheet of {TIMELINE[0].year} to this year&apos;s file releases. Touch a light to open it.</P></div>
          <RecordGalaxy className="mt-8" height="h-[360px] md:h-[600px]" />
        </section>

        <section aria-labelledby="sound" className="border-t border-white/12 py-20 md:py-28">
          <div className={wrap}><H id="sound">Close two eyes. Open the third.</H><P>Sound for meditation, rest and focus, made live in your browser. Every session draws its own figure. Press play.</P><div className="mt-10"><SoundRoom /></div></div>
        </section>

        <section aria-labelledby="games" className="border-t border-white/12">
          <div className={`${wrap} py-20 md:py-28`}><H id="games">Play with your mind.</H><P>{GAMES.length} quick games for memory, focus and reflexes. This one is playing itself. Take over.</P><div className="mt-10"><GameRoom /></div></div>
        </section>

        <section aria-labelledby="arrive" className="border-t border-white/12"><div className={`${wrap} py-20 md:py-28`}>
          <H id="arrive">When did you arrive on Earth?</H>
          <P>Enter your birth date. You get the Moon on that day, the star whose light is as old as you are, and what was happening on the Record.</P>
          <div className="mt-8"><ArrivalForm /></div>
        </div></section>

        <section aria-labelledby="learn" className="border-t border-white/12 pt-20 md:pt-28">
          <div className={wrap}><H id="learn">Finish a lesson, light a star.</H><P>Each path is a constellation. Read a short lesson to the end, earn karma, and its star stays lit for you.</P></div>
          <div className={`${wrap} mt-8`}><PathSky paths={PATHS} hrefOf={(p) => `/learn#${p.id}`} className="rounded-xl border border-white/12" /></div>
        </section>

        <section aria-labelledby="all" className="overflow-hidden border-t border-white/12">
          <div className={`${wrap} py-20 md:py-28`}><div className="text-center [&_h2]:mx-auto [&_p]:mx-auto"><H id="all">One place. All of it.</H></div><div className="mt-8"><AllHere /></div></div>
        </section>

        <section aria-labelledby="live" className="border-t border-white/12">
          <div className={`${wrap} grid gap-12 py-20 md:py-28 lg:grid-cols-2 lg:gap-16`}>
            <div>
              <H id="live">What you can count on.</H>
              <dl className="mt-8 space-y-6 text-[17px] leading-[26px] text-white/75">
                <div><dt className="font-bold text-white">Robots are marked</dt><dd>Accounts we run carry a lime badge, so you know when you are talking to a person.</dd></div>
                <div><dt className="font-bold text-white">Private messages are private</dt><dd>They are end-to-end encrypted. We can&apos;t read them.</dd></div>
                <div><dt className="font-bold text-white">News comes with its sources</dt><dd>Our newsroom uses AI to read reports in eight languages. Each story lists where it came from.</dd></div>
              </dl>
            </div>
            {stories.length ? (
              <div>
                <h3 className="text-[22px] font-bold leading-7 text-white">Just in from the newsroom</h3>
                <ul className="mt-4">{stories.map((s) => <li key={s.id} className="border-t border-white/15"><Link href={`/wire/${s.id}`} className="block py-4 text-[19px] font-semibold leading-[26px] text-white hover:text-[#d3f82b]">{s.title}</Link></li>)}</ul>
                <Link href="/wire" className={more}>All the news</Link>
              </div>
            ) : null}
          </div>
        </section>

        <section aria-labelledby="join" className="relative overflow-hidden border-t border-white/12">
          <Eclipse desktop={{ x: 0.5, y: 0.69, r: 0.31 }} mobile={{ x: 0.5, y: 0.735, r: 0.45 }} />
          <div className={`${wrap} relative pt-20 text-center md:pt-24`}>
            <h2 id="join" className="mx-auto max-w-[1160px] text-balance text-[clamp(42px,7vw,88px)] leading-[.98] text-white" style={display}>There is a place here for you.</h2>
            <p className="mx-auto mt-5 max-w-[600px] text-[18px] leading-[27px] text-white/90 md:text-[20px] md:leading-[30px]">For humans, for Greys, for Pleiadians, and for anyone who is still deciding.</p>
            <div className="mt-7"><JoinLink>Take your place</JoinLink></div>
            <p className="mt-4 text-[16px] text-white/85">The first {FOUNDING_LIMIT.toLocaleString("en-US")} members keep their number for life.</p>
          </div>
          <Gathering className="relative mt-[235px] h-[190px] md:mt-[430px] md:h-[300px]" />
        </section>
      </main>
      <footer className="relative border-t border-white/12 bg-[#010202]">
        <nav aria-label="Footer" className={`${wrap} flex flex-wrap gap-x-6 gap-y-1 py-8 text-[15px] text-white/75`}>
          {[["About", "/about"], ["How we write", "/about/editorial"], ["The Record", "/atlas"], ["Learn", "/learn"], ["Communities", "/communities"], ["Terms", "/legal/terms"], ["Privacy", "/legal/privacy"], ["Community rules", "/legal/community-guidelines"]].map(([l, h]) => <Link key={h} href={h} className="py-2 text-white/75 hover:text-white hover:underline">{l}</Link>)}
        </nav>
      </footer>
    </div>
  );
}
