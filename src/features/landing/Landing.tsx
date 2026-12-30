// What someone who has never heard of Alienbook sees first, from an ad, a search or a friend's link. It shows the
// product by letting them use it: their own arrival file, the same three stories with and without our light, the Record, the
// learning sky, a sound to breathe with, a game, the karma levels and the rooms. No quizzes or forms to fill in. Always on black, whatever the app's theme. Every number is counted from real content.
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
import { SideBySide } from "./SideBySide";
import { SoundRoom } from "./SoundRoom";
import { GameRoom } from "./GameRoom";
import { GuestTop, JoinLink } from "./chrome";
import { MemberRedirect } from "./MemberRedirect";

export type LandingRoom = { slug: string; name: string; description: string | null };
export type LandingStory = { id: string; title: string };

const display = { fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" } as const;
const wrap = "mx-auto max-w-[1240px] px-5 sm:px-8";
const H = ({ children, id }: { children: ReactNode; id: string }) => <h2 id={id} className="max-w-[820px] text-balance text-[clamp(34px,5vw,62px)] leading-[1.02] text-white" style={display}>{children}</h2>;
const P = ({ children }: { children: ReactNode }) => <p className="mt-5 max-w-[600px] text-[18px] leading-7 text-white/75">{children}</p>;
const more = "mt-6 inline-flex min-h-11 items-center text-[17px] font-bold text-[#d3f82b] hover:text-[#d3f82b] hover:underline";

export function Landing({ rooms, stories }: { rooms: LandingRoom[]; stories: LandingStory[] }) {
  const shown = Object.keys(ROOM_SCENES).map((s) => rooms.find((r) => r.slug === s)).filter((r): r is LandingRoom => !!r);
  return (
    <div className="relative bg-[#010202] text-white">
      <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("alienbook-auth")&&!/code=|access_token|error/.test(location.search+location.hash))location.replace("/feed"+location.search)}catch(e){}` }} />
      <MemberRedirect />
      <main id="main">
        <section aria-labelledby="hero" className="relative flex min-h-[100svh] flex-col overflow-hidden">
          <Eclipse desktop={{ x: 0.7, y: 0.45, r: 0.25 }} mobile={{ x: 0.5, y: 0.275, r: 0.235 }} />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#010202] via-[#010202]/60 to-transparent md:h-1/3" />
          <GuestTop />
          <div className={`${wrap} relative mt-auto w-full pb-10 pt-[195px] md:my-auto md:pb-24 md:pt-0`}>
            <h1 id="hero" className="max-w-[640px] text-balance text-[clamp(44px,7vw,92px)] leading-[.96] text-white" style={display}>Look up. Something is <span className="text-[#d3f82b]">looking back.</span></h1>
            <p className="mt-5 max-w-[500px] text-[18px] leading-7 text-white/85">Alienbook is the social network for UFO disclosure, ancient records and the night sky. Post what you saw, open the files, and talk with people who ask for the evidence too.</p>
            <div className="mt-7 flex flex-wrap items-center gap-3"><JoinLink>Join free</JoinLink><Link href="/feed" className="inline-flex h-14 items-center rounded-full border border-white/40 bg-black/40 px-7 text-[17px] font-bold text-white hover:bg-white/10 hover:text-white">Look around first</Link></div>
          </div>
        </section>

        <section aria-labelledby="arrive" className={`${wrap} py-20 md:py-28`}>
          <H id="arrive">When did you arrive on Earth?</H>
          <P>Enter your birth date. You get the Moon on that day, the star whose light is as old as you are, and what was happening on the Record.</P>
          <div className="mt-8"><ArrivalForm /></div>
        </section>

        <section aria-labelledby="why" className="border-t border-white/12">
          <div className={`${wrap} grid gap-10 py-20 md:py-28 lg:grid-cols-[1fr_1.1fr] lg:gap-16`}>
            <div>
              <H id="why">On X or Instagram, a government file and a campfire story look the same.</H>
              <P>On the Alienbook Record, every entry says what it rests on, and links its source or its full article. Here are three of them, before and after.</P>
            </div>
            <SideBySide />
          </div>
        </section>

        <section aria-labelledby="record" className="border-t border-white/12 pt-20 md:pt-28">
          <div className={wrap}><H id="record">Every light here is something on the record.</H><P>{TIMELINE.length} entries, from a broadsheet of {TIMELINE[0].year} to this year&apos;s file releases. Touch a light to open it.</P></div>
          <RecordGalaxy className="mt-8" height="h-[360px] md:h-[600px]" />
        </section>

        <section aria-labelledby="learn" className="border-t border-white/12 pt-20 md:pt-28">
          <div className={wrap}><H id="learn">Finish a lesson, light a star.</H><P>Each path is a constellation. Read a short lesson to the end, earn karma, and its star stays lit for you.</P></div>
          <div className={`${wrap} mt-8`}><PathSky paths={PATHS} hrefOf={(p) => `/learn#${p.id}`} className="rounded-xl border border-white/12" /></div>
        </section>

        <section aria-labelledby="sound" className="py-20 md:py-28">
          <div className={wrap}><H id="sound">Close two eyes. Open the third.</H><P>Sound for meditation, rest and focus, made live in your browser. Every session draws its own figure. Press play.</P><div className="mt-10"><SoundRoom /></div></div>
        </section>

        <section aria-labelledby="games" className="border-t border-white/12">
          <div className={`${wrap} py-20 md:py-28`}><H id="games">Train the mind that looks up.</H><P>{GAMES.length} quick games for memory, focus and reflexes. This one is playing itself. Take over.</P><div className="mt-10"><GameRoom /></div></div>
        </section>

        <section aria-labelledby="karma" className="border-t border-white/12">
          <div className={`${wrap} grid gap-10 py-20 md:py-28 lg:grid-cols-[1fr_1.25fr] lg:items-center lg:gap-16`}>
            <div><H id="karma">Give, and your frequency rises.</H><P>Posts, replies and the reactions they get turn into karma, which takes you from Dormant to Source.</P><Link href="/karma" className={more}>How karma works</Link></div>
            <FrequencyLadder />
          </div>
        </section>

        {shown.length ? (
          <section aria-labelledby="rooms" className="border-t border-white/12 py-20 md:py-28">
            <div className={wrap}>
              <H id="rooms">Walk into a room that gets it.</H>
              <P>Each community has one subject. Bring a sighting, a file or a question.</P>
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
            </div>
          </section>
        ) : null}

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
          <Eclipse desktop={{ x: 0.5, y: 0.99, r: 0.6 }} mobile={{ x: 0.5, y: 0.99, r: 0.6 }} />
          <div className={`${wrap} relative pb-[300px] pt-24 text-center md:pb-[360px] md:pt-32`}>
            <h2 id="join" className="mx-auto max-w-[900px] text-balance text-[clamp(38px,6vw,76px)] leading-[1] text-white" style={display}>The first {FOUNDING_LIMIT.toLocaleString("en-US")} members keep their number for life.</h2>
            <div className="mt-8"><JoinLink>Take your number</JoinLink></div>
          </div>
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
