"use client";
// Astrology on Alienbook. The places of the Sun, Moon and planets are real; the meanings are a tradition, and the page
// says which is which. What is ours: your sign next to the constellation the Sun was really in, and your sign as seen from the
// other planets. The birth details stay on the device. A shared link carries signs, never a date.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ImageDown, PenLine } from "lucide-react";
import { compose } from "@/components/shell/compose-store";
import { useAuth } from "@/features/auth/AuthProvider";
import { JoinLink } from "@/features/landing/chrome";
import { ShareButton } from "@/features/share/ShareButton";
import { readArrival } from "@/features/arrival/arrival";
import { BirthForm } from "./BirthForm";
import { chinese, lifeNumber, maya } from "./calendars";
import { chart, readSky, three, worlds, type Birth, type Chart } from "./chart";
import { MatchCard } from "./MatchCard";
import { differs, skyPicture, skyShare, skyUrl } from "./pictures";
import { PLANETS, SIGNS } from "./signs";
import { SkyStage } from "./SkyStage";
import { SkyToday } from "./SkyToday";
import { display, H2, SignFigure } from "./ui";
import { Wheel } from "./Wheel";

const KEY = "ab-birth";
const homeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
const saved = (): Birth | null => { try { const b = JSON.parse(localStorage.getItem(KEY) ?? "null") as Birth | null; return b && readArrival(b.date) ? b : null; } catch { return null; } };
const names = (l: { name: string }[]) => l.map((x) => x.name).join(" or ");
const P = "mt-3 max-w-[560px] text-[17px] leading-[26px] text-ab-text2";

export function AstrologyHome({ slug }: { slug?: string }) {
  const them = useMemo(() => readSky(slug), [slug]), { user } = useAuth();
  const [c, setC] = useState<Chart | null>(null), [ready, setReady] = useState(false), [shown, setShown] = useState(false), [edit, setEdit] = useState(false), [pair, setPair] = useState<Chart | null>(null);
  const top = useRef<HTMLElement>(null), head = useRef<HTMLHeadingElement>(null), asked = useRef(false);
  const read = (b: Birth) => { try { return chart(b, homeZone()); } catch { return null; } };
  useEffect(() => { const b = saved(), k = b && read(b); if (k) { setC(k); setShown(true); } setReady(true); }, []);
  const done = (b: Birth) => {
    const k = read(b); if (!k) return;
    try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* private window: this visit only */ }
    asked.current = true; setShown(false); setEdit(false); setC(k); top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const forget = () => { try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } setC(null); setPair(null); setShown(false); setEdit(false); };
  const me = c ? three(c) : null, open = !c || edit;
  const post = () => compose.open({ text: `${skyShare(me!)}\n${skyUrl(me!)}` });
  const other = c ? { ch: chinese(c.birth.date), my: maya(c.birth.date), n: lifeNumber(c.birth.date) } : null;

  return (
    <main className="min-h-screen w-full overflow-x-clip pb-16 md:border-x md:border-ab-line">
      <header ref={top} className="relative isolate flex min-h-[600px] scroll-mt-[53px] flex-col overflow-hidden bg-[#010202] text-white md:min-h-[760px] md:scroll-mt-0">
        <SkyStage places={c && !edit ? c.places : null} real={c?.real.con ?? null} redraw={c && !edit ? JSON.stringify(c.birth) : ""} onArrive={() => { setShown(true); if (asked.current) requestAnimationFrame(() => head.current?.focus({ preventScroll: true })); }} className="absolute inset-0 -z-10 h-full w-full" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/75 via-45% to-transparent to-70%" />
        <div className={`mt-auto px-4 pb-7 sm:px-7 ${open ? "pt-[170px] sm:pt-[330px]" : "pt-[275px] sm:pt-[330px]"} ${ready ? "" : "invisible"}`}>
          {open ? (
            <div className="ab-in">
              <h1 className="text-balance text-[clamp(40px,10.5vw,62px)] leading-[.98]" style={display}>{them ? <>Sun in {them.sun.name}{them.moon ? `, Moon in ${them.moon.name}` : ""}. <span className="text-[color:#d3f82b]">And you?</span></> : <>Your sign has moved. <span className="text-[color:#d3f82b]">See your real sky.</span></>}</h1>
              <p className="mt-4 max-w-[520px] text-[18px] leading-[27px] text-white/90">{them ? "Someone shared their sky with you. Enter the day you were born to see yours, and how the two fit." : "The signs were fixed about 2,000 years ago, and the sky has shifted since. See the sign you were given, and where the Sun really was the day you were born."}</p>
              <div className="mt-6"><BirthForm key={edit ? "e" : "n"} first={edit ? c?.birth : null} onDone={done} /></div>
              <p className="mt-2 text-[14px] text-white/70">Kept on this device only. We never see it.</p>
              {edit ? <button type="button" onClick={() => setEdit(false)} className="mt-1 inline-flex min-h-11 items-center text-[15px] font-bold underline decoration-white/40 underline-offset-4">Cancel</button> : null}
            </div>
          ) : (
            <div className={`transition-[opacity,transform] duration-700 ${shown ? "opacity-100" : "translate-y-4 opacity-0"}`} inert={!shown}>
              <h1 ref={head} tabIndex={-1} className="text-balance text-[clamp(38px,9.6vw,60px)] leading-[1]" style={{ ...display, outline: "none" }}><span className="block">Your sign says <span style={{ color: c!.sun.color }}>{c!.sun.name}.</span></span> {differs(me!) ? <>The real sky says <span className="text-[color:#d3f82b]">{c!.real.name}.</span></> : <>And the real sky <span className="text-[color:#d3f82b]">agrees.</span></>}</h1>
              <p className="mt-4 max-w-[540px] text-[17px] leading-[26px] text-white/90">{differs(me!) ? `This is the sky at the time you were born. The glow is the Sun, in front of the stars of ${c!.real.name}.` : `For nine birthdays in ten, the sign and the sky don't match. Yours do: the Sun really was in front of the stars of ${c!.real.name}.`}{c!.real.key === "ophiuchus" ? " It is the thirteenth constellation on the Sun's path, the one the zodiac leaves out." : ""}</p>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <button type="button" onClick={() => void skyPicture(c!)} className="inline-flex h-12 items-center gap-2 rounded-full bg-[#d3f82b] px-6 text-[16px] font-bold text-black transition-colors hover:bg-[#c2e620]"><ImageDown className="h-5 w-5" strokeWidth={2} />Get the picture</button>
                <ShareButton direct url={skyUrl(me!)} text={skyShare(me!)} label="Send it" className="[&>button]:h-12 [&>button]:border-white/40 [&>button]:text-white" />
                {user ? <button type="button" onClick={post} className="inline-flex h-12 items-center gap-2 rounded-full border border-white/40 px-5 text-[15px] font-bold transition-colors hover:bg-white/10"><PenLine className="h-[18px] w-[18px]" strokeWidth={2} />Post it</button> : null}
              </div>
              <p className="mt-3 text-[14px] text-white/70">The link shows your signs, never your birthday.</p>
            </div>
          )}
        </div>
      </header>

      {c && me && !edit && shown ? (
        <>
          {them ? <section aria-labelledby="fit" className="px-4 pt-10"><h2 id="fit" className={`${H2} mb-4`} style={display}>How your skies fit</h2><MatchCard a={me} b={them} /></section> : null}

          <section aria-labelledby="three" className="px-4 pt-12">
            <h2 id="three" className={H2} style={display}>The three that matter most</h2>
            <ul className="mt-5 space-y-3">
              {[{ k: "Sun", what: "Who you are", s: c.suns.length > 1 ? null : c.sun, say: c.sun.sun, or: `${names(c.suns)}. The Sun changed sign that day. Add your birth time to know which side you are on.` },
                { k: "Moon", what: "How you feel", s: c.moon, say: c.moon?.moon, or: `${names(c.moons)}. The Moon changed sign that day. Add your birth time and city to settle it.` },
                { k: "Rising", what: "How people first see you", s: c.rising?.sign ?? null, say: c.rising?.sign.rising, or: "The sign that was coming up over the horizon. It changes about every two hours, so it needs your birth time and city." }].map((x) => (
                <li key={x.k} className="flex gap-4 rounded-2xl bg-[#080a14] p-5 text-white">
                  {x.s ? <SignFigure sign={x.s.key} color={x.s.color} className="mt-1 h-16 w-16 shrink-0 sm:h-24 sm:w-24" /> : <span aria-hidden className="mt-1 flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-white/35 text-[28px] text-white/70 sm:h-24 sm:w-24" style={display}>?</span>}
                  <div className="min-w-0"><p className="text-[15px] text-white/75">{x.k}: {x.what.toLowerCase()}</p>{x.s ? <p className="text-[28px] leading-8" style={{ ...display, color: x.s.color }}>{x.s.name}</p> : null}<p className="mt-1.5 text-[17px] leading-[26px] text-white/90">{x.s ? x.say : x.or}</p>{x.s ? null : <button type="button" onClick={() => { setEdit(true); top.current?.scrollIntoView({ behavior: "smooth" }); }} className="mt-2 inline-flex min-h-11 items-center text-[16px] font-bold text-[color:#d3f82b] hover:underline">Add my birth time</button>}</div>
                </li>))}
            </ul>
          </section>

          <SkyToday sign={c.sun.key} fixed title="Your day" />

          <section aria-labelledby="worlds" className="px-4 pt-12">
            <h2 id="worlds" className={H2} style={display}>Your sign on other planets</h2>
            <p className={P}>A sign is where the Sun appears from where you stand. Stand somewhere else at the same moment, and it changes.</p>
            <ul className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[{ key: "Earth", sign: c.sun, color: "#5cc8ff" }, ...worlds(c.at).map((w) => ({ ...w, color: PLANETS.find((p) => p.key === w.key)!.color }))].map((w) => (
                <li key={w.key} className="relative overflow-hidden rounded-2xl bg-[#080a14] px-4 pb-4 pt-[72px] text-white"><span aria-hidden className="absolute -right-5 -top-7 h-[92px] w-[92px] rounded-full" style={{ background: `radial-gradient(circle at 30% 70%, ${w.color}, ${w.color}55 60%, #080a14 100%)` }} /><span className="block text-[15px] text-white/75">{w.key}</span><span className="block text-[21px] font-bold leading-6" style={{ color: w.sign.color }}>{w.sign.name}</span></li>))}
            </ul>
          </section>

          <section aria-labelledby="chart" className="px-4 pt-12">
            <h2 id="chart" className={H2} style={display}>Your whole chart</h2>
            <p className={P}>Inside, the old zodiac: twelve equal signs. Outside, the real constellations in lime and grey. See how far they have slid apart.{c.rising ? " The pointer on the edge is your rising sign." : ""}</p>
            <Wheel places={c.places} rising={c.rising?.lon ?? null} year={+c.birth.date.slice(0, 4)} className="mx-auto mt-5 w-full max-w-[560px]" />
            <dl className="mt-5 grid gap-x-6 sm:grid-cols-2">{c.places.map((p) => { const o = PLANETS.find((x) => x.key === p.key)!; return <div key={p.key} className="flex items-baseline justify-between gap-3 border-b border-ab-line py-3"><dt className="text-[16px] text-ab-muted"><b className="text-ab-text">{o.name}</b>, {o.about}</dt><dd className="shrink-0 text-right text-[16px] font-bold text-ab-text">{p.key === "Moon" && !c.moon ? names(c.moons) : p.key === "Sun" && c.suns.length > 1 ? names(c.suns) : p.sign.name}{p.retro ? <span className="block text-[13px] font-medium text-ab-muted">retrograde</span> : null}</dd></div>; })}</dl>
          </section>

          <section aria-labelledby="pair" className="px-4 pt-12">
            <h2 id="pair" className={H2} style={display}>{them ? "Try someone else" : "How do you fit with someone?"}</h2>
            <p className={P}>Enter their birthday, or send them your sky and let them find out.</p>
            <div className="mt-5">{pair ? <><MatchCard a={me} b={three(pair)} /><button type="button" onClick={() => setPair(null)} className="mt-2 inline-flex min-h-11 items-center text-[16px] font-bold text-ab-ink hover:underline">Try another birthday</button></>
              : <div className="rounded-2xl bg-[#080a14] p-5 text-white"><BirthForm simple button="Compare" onDone={(b) => setPair(read(b))} /><div className="mt-4 flex flex-wrap items-center gap-3 border-t border-white/12 pt-4"><ShareButton direct url={skyUrl(me)} text={skyShare(me)} label="Send them my sky" className="[&>button]:border-white/40 [&>button]:text-white" /></div></div>}</div>
          </section>

          {other ? <section aria-labelledby="others" className="px-4 pt-12">
            <h2 id="others" className={H2} style={display}>Your day in other skies</h2>
            <dl className="mt-4">{[["In China", `${other.ch.element} ${other.ch.animal}`, `The year of the ${other.ch.animal}: ${other.ch.say}.`], ["For the Maya", `${other.my.number} ${other.my.name}`, `From their sacred count of 260 days: ${other.my.say}.`], ["In numbers", String(other.n.number), `Add up the digits of your birthday: ${other.n.say}.`]].map(([a, b, d]) => <div key={a} className="grid grid-cols-[108px_1fr] items-baseline gap-3 border-t border-ab-line py-4 sm:grid-cols-[150px_1fr]"><dt className="text-[16px] text-ab-muted">{a}</dt><dd><span className="block text-[26px] leading-7 text-ab-text" style={display}>{b}</span><span className="mt-1 block text-[16px] leading-6 text-ab-text2">{d}</span></dd></div>)}</dl>
          </section> : null}
          <div className="mt-6 flex flex-wrap gap-x-5 px-4"><button type="button" onClick={() => { setEdit(true); top.current?.scrollIntoView({ behavior: "smooth" }); }} className="min-h-11 text-[16px] font-bold text-ab-ink hover:underline">Change my details</button><button type="button" onClick={() => { forget(); top.current?.scrollIntoView({ behavior: "smooth" }); }} className="min-h-11 text-[16px] font-bold text-ab-ink hover:underline">Forget my birthday</button></div>
        </>
      ) : <SkyToday />}

      <SignGrid />
      <section aria-labelledby="how" className="px-4 pt-12">
        <h2 id="how" className={H2} style={display}>What is real, and what is tradition</h2>
        <p className={P}><b className="text-ab-text">Real:</b> where the Sun, Moon and planets were. We calculate it with standard astronomical equations, for the minute you enter.</p>
        <p className={P}><b className="text-ab-text">Tradition:</b> what it means. People have read the sky this way since Babylon. Studies have not found that it predicts anything. Enjoy it as a story, a mirror or a way to start a conversation.</p>
        <p className={P}><b className="text-ab-text">Why they differ:</b> the Earth wobbles slowly, like a spinning top, once in about 26,000 years. Western astrology counts its signs from the March equinox, so they no longer line up with the constellations they were named after.</p>
        <p className="mt-4 text-[16px] font-bold"><Link href="/star" className="text-ab-ink hover:underline">Find the star whose light is as old as you</Link></p>
      </section>
      {user ? null : <section className="mx-4 mt-12 rounded-2xl bg-[#3D1EBD] p-6 text-white sm:p-8"><h2 className="text-[32px] leading-[1.04]" style={display}>Find the people under your sky</h2><p className="mt-2 max-w-[440px] text-[17px] leading-6 text-white/90">Share your life with the universe, and meet someone you would never have met.</p><div className="mt-5"><JoinLink className="h-12 px-6 text-[16px]">Join free</JoinLink></div></section>}
    </main>
  );
}

export function SignGrid({ except, title = "The twelve signs" }: { except?: string; title?: string }) {
  return (
    <section aria-labelledby="signs" className="px-4 pt-12">
      <h2 id="signs" className={H2} style={display}>{title}</h2>
      <ul className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {SIGNS.filter((s) => s.key !== except).map((s) => <li key={s.key}><Link href={`/astrology/${s.key}`} className="group block h-full rounded-2xl bg-[#080a14] p-4 text-white transition-colors hover:bg-[#12162a] hover:text-white"><SignFigure sign={s.key} color={s.color} className="mx-auto h-[92px] w-[92px] transition-transform duration-500 group-hover:scale-110" /><span className="mt-4 block text-[20px] font-bold leading-6" style={{ color: s.color }}>{s.name}</span><span className="block text-[14px] leading-5 text-white/75">{s.dates}</span></Link></li>)}
      </ul>
    </section>
  );
}
