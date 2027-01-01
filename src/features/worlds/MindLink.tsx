"use client";
// The mind link: jobs, ships, upgrades and your home, over the paused game.
import { useState } from "react";
import { Gem, Shirt, BriefcaseBusiness, Car, Check, Coins, Flag, House, Map as MapIcon, Users, Rocket, ScanEye, Sparkles } from "lucide-react";
import type { Save, WorldKey } from "./data";
import { WORLDS } from "./data";
import { HOMES, PERKS, SHIPS, karmaName, karmaOk, priceFor, rent, streakPay } from "./economy";
import { ROOMS, ROOM_RENT } from "./estate";
import { LiveList, TodayList } from "./Today";
import { Garage, Hangar } from "./Garage";
import { CityMap } from "./CityMap";
import { CollectTab } from "./Collect";
import { DUTIES, RANKS } from "./federation";
import { EvidenceList } from "./Evidence";
import { RacePick } from "./RacePick";
import { HomesList } from "./HomesPanel";
import { PeopleList } from "./People";
import { Turf } from "./Turf";
import type { Owned } from "./online";
import type { Ride } from "./tracks";
import type { Game } from "./engine/game";

type Tab = "collect" | "people" | "evidence" | "races" | "map" | "jobs" | "cars" | "ships" | "upgrades" | "home";
const TABS: [Tab, string, typeof Rocket][] = [["collect", "Collection", Gem], ["map", "Map", MapIcon], ["jobs", "Jobs", BriefcaseBusiness], ["people", "People", Users], ["home", "Homes", House], ["evidence", "Evidence", ScanEye], ["races", "Races", Flag], ["cars", "Cars", Car], ["ships", "Ships", Rocket], ["upgrades", "Upgrades", Sparkles]];
const n = (v: number) => v.toLocaleString("en-US");
const lime = "bg-[#d3f82b] text-[#0b0e0a]", soft = "bg-white/12 text-white hover:bg-white/20", pill = "flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-5 text-[15px] font-extrabold transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70 disabled:opacity-45";
const need = (k?: number) => (k === undefined ? null : k > 0 ? `Needs ${k} karma or more` : `Needs ${k} karma or less`);
const Bar = ({ label, v }: { label: string; v: number }) => <span className="flex items-center gap-2 text-[13px] font-bold text-white/75"><span className="w-[52px]">{label}</span><span aria-hidden className="h-1.5 flex-1 rounded-full bg-white/15"><span className="block h-full rounded-full bg-white" style={{ width: `${Math.min(100, v * 100)}%` }} /></span></span>;

/** Work for the Galactic Federation, in space. */
function Duties({ game, s, run }: { game: Game; s: Save; run: (f: () => string | null, close?: boolean) => void }) {
  const next = RANKS[game.rank + 1], e = game.errand; return <>
    <p className="mb-4 max-w-[62ch] text-[16px] leading-6 text-white/85">{s.pass ? <><b className="text-white">{RANKS[game.rank].name} of the Galactic Federation.</b> {next ? `${next.at - s.duty} more ${next.at - s.duty === 1 ? "job" : "jobs"} out here and you are a ${next.name}.` : RANKS[game.rank].line}</> : "The Galactic Federation has work out here. Get your tag at the gate of Earth first."}</p>
    {e ? <div className="mb-4 flex items-center gap-4 rounded-2xl bg-[#d3f82b] p-4 text-[#0b0e0a]"><p className="min-w-0 flex-1"><b className="block text-[18px]">{e.duty.name}</b><span className="text-[15px] font-semibold">You are on this job now.</span></p><button onClick={() => run(() => { game.dropDuty(); return null; })} className={`${pill} bg-black/15`}>Drop it</button></div> : null}
    <ul className="divide-y divide-white/12">{DUTIES.map((d) => <li key={d.kind} className="flex items-center gap-4 py-4 first:pt-0"><div className="min-w-0 flex-1"><p className="text-[18px] font-extrabold">{d.name}</p><p className="mt-0.5 text-[15px] leading-[21px] text-white/80">{d.line}</p><p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] font-bold text-white/75"><span className="flex items-center gap-1 text-[16px] font-extrabold text-white"><Coins aria-hidden className="h-4 w-4 text-[#d3f82b]" />{n(d.pay)}</span>{d.within ? <span>{d.within} seconds</span> : null}<span className="text-[#d3f82b]">+{d.karma} karma</span></p></div><button onClick={() => run(() => game.startDuty(d.kind), true)} className={`${pill} ${s.pass ? lime : soft}`}>Take it</button></li>)}</ul></>;
}

export function MindLink({ game, onClose, onRace, signedIn, onOwned, onShop, first = "collect" }: { /** Opens the shop, when it is open. */ onShop?: () => void; signedIn: boolean; onOwned: (l: Owned[]) => void; game: Game; onClose: () => void; onRace: (r: Ride) => string | null; first?: Tab }) {
  const [tab, setTab] = useState<Tab>(first), [why, setWhy] = useState<string | null>(null), [, again] = useState(0);
  const s: Save = game.save, world = game.world as WorldKey | null, home = world ? s.homes[world] : undefined, k = s.karma;
  const run = (f: () => string | null, close = false) => { const e = f(); setWhy(e); again((x) => x + 1); if (!e && close) onClose(); };
  const travel = (w: WorldKey) => { const e = game.canTravel(); setWhy(e); if (!e) { onClose(); game.travel(w); } return e; };
  const price = (v: number, ok = true) => <span className={`flex items-center gap-1 text-[16px] font-extrabold tabular-nums ${ok && s.credits >= v ? "text-white" : "text-white/55"}`}><Coins aria-hidden className="h-4 w-4 text-[#d3f82b]" />{n(v)}</span>;
  return (
    <div className="flex max-h-[min(720px,calc(100dvh-32px))] w-full max-w-[860px] flex-col overflow-hidden rounded-3xl bg-[#101018] ring-1 ring-white/15">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-3 px-5 pt-5 sm:px-7 sm:pt-6">
        <p className="flex items-center gap-2 text-[28px] font-extrabold tabular-nums tracking-[-0.02em]"><Coins aria-hidden className="h-6 w-6 text-[#d3f82b]" />{n(s.credits)}<span className="sr-only"> credits</span></p>
        <div className="order-last flex basis-full flex-col gap-1 sm:order-none sm:basis-auto sm:flex-1"><p className="text-[14px] font-bold">{karmaName(k)}<span className="ml-2 text-white/65">karma {k}</span></p>
          <span aria-hidden className="relative block h-2 max-w-[280px] rounded-full bg-gradient-to-r from-[#ff4a5a] via-white/25 to-[#d3f82b]"><span className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_3px_#101018]" style={{ left: `${(k + 100) / 2}%` }} /></span></div>
        <div className="flex gap-2">{onShop ? <button onClick={onShop} className={`${pill} ${lime}`}><Shirt aria-hidden className="h-4 w-4" />Shop</button> : null}<button autoFocus onClick={onClose} className={`${pill} ${soft}`}>Back to the game</button></div>
      </header>
      <div role="tablist" aria-label="Mind link" className="mt-4 flex shrink-0 gap-1 overflow-x-auto px-3 sm:px-5">{TABS.map(([t, label, Icon]) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setWhy(null); }} className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-t-2xl px-3 text-[15px] font-extrabold sm:text-[16px] ${tab === t ? "bg-[#1b1b26] text-[#d3f82b]" : "text-white/75 hover:text-white"}`}><Icon aria-hidden className="hidden h-[18px] w-[18px] sm:block" />{label}</button>)}</div>
      <div key={tab} role="tabpanel" className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#1b1b26] px-5 py-5 sm:px-7" style={{ touchAction: "pan-y" }}>
        {why ? <p role="alert" className="mb-4 rounded-xl bg-[#ff4a5a]/20 px-4 py-3 text-[15px] font-bold">{why}</p> : null}
        {tab === "collect" ? <CollectTab game={game} run={run} onTab={(t) => { setTab(t); setWhy(null); }} onClose={onClose} /> : null}
        {tab === "map" ? <CityMap game={game} onClose={onClose} onGo={travel} /> : null}
        {tab === "evidence" ? <EvidenceList game={game} onClose={onClose} onGo={travel} /> : null}
        {tab === "races" ? <><p className="mb-4 max-w-[62ch] text-[16px] leading-6 text-white/85">Six on the grid. The winner takes 1,500 credits, and everybody who finishes is paid.</p><RacePick kinds={["car", "ship"]} races={s.races} go="Race" onGo={(r) => setWhy(onRace(r))} /></> : null}
        {tab === "jobs" ? <>
          <div className="mb-7 grid gap-x-8 gap-y-6 border-b border-white/12 pb-5 md:grid-cols-2"><section><h3 className="text-[20px] font-extrabold">Today</h3><TodayList today={game.today()} /></section><section><h3 className="mb-2.5 text-[20px] font-extrabold">Every hour, over every city</h3><LiveList done={s.live} go={() => run(() => game.join(), true)} /></section></div>
          <h3 className="mb-1.5 text-[20px] font-extrabold">Jobs</h3>
          {game.job ? <div className="mb-4 flex items-center gap-4 rounded-2xl bg-[#d3f82b] p-4 text-[#0b0e0a]"><p className="min-w-0 flex-1"><b className="block text-[18px]">{game.job.j.name}</b><span className="text-[15px] font-semibold">You are on this job now.</span></p><button onClick={() => run(() => { game.dropJob(); return null; })} className={`${pill} bg-black/15`}>Drop it</button></div> : null}
          {world ? null : <Duties game={game} s={s} run={run} />}
          {!world ? null : s.streak > 0 ? <p className="mb-4 text-[16px] font-bold text-[#d3f82b]">{s.streak} {s.streak === 1 ? "job" : "jobs"} in a row. The next one pays {Math.round((streakPay(s.streak) - 1) * 100)}% more.</p> : <p className="mb-4 text-[16px] leading-6 text-white/85">Every job you finish in a row pays 10% more, up to double.</p>}
          {game.offers.length && world ? <ul className="divide-y divide-white/12">{game.offers.map((j, i) => <li key={j.name} className="flex items-center gap-4 py-4 first:pt-0"><div className="min-w-0 flex-1"><p className="text-[18px] font-extrabold">{j.name}</p><p className="mt-0.5 text-[15px] leading-[21px] text-white/80">{j.line}</p><p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] font-bold text-white/75">{price(j.pay)}{j.within ? <span>{j.within} seconds</span> : null}{j.karma ? <span className={j.karma > 0 ? "text-[#d3f82b]" : "text-[#ff8a94]"}>{j.karma > 0 ? "+" : ""}{j.karma} karma</span> : null}</p></div><button onClick={() => run(() => game.startJob(i), true)} className={`${pill} ${lime}`}>Take it</button></li>)}</ul> : null}
        </> : null}
        {tab === "cars" ? <Garage game={game} run={run} /> : null}
        {tab === "ships" ? <><Hangar game={game} run={run} /><h3 className="mb-3 text-[20px] font-extrabold">Ships for sale</h3><ul className="grid gap-3 sm:grid-cols-2">{SHIPS.filter((x) => !game.owns(x.key)).map((x) => { const own = game.owns(x.key), now = game.flying === x.key, ok = !x.rank && karmaOk(x.karma, k), cost = priceFor(x.price, k); return <li key={x.key} className={`flex flex-col overflow-hidden rounded-2xl bg-black/35 ${now ? "ring-2 ring-[#d3f82b]" : ""}`}><img src={`/games/worlds/ships/${x.key}.webp`} alt="" loading="lazy" width={640} height={360} className={`aspect-video w-full object-cover ${own || ok ? "" : "opacity-45"}`} /><div className="flex flex-1 flex-col gap-1.5 p-4"><p className="text-[19px] font-extrabold leading-6">{x.name}</p><p className="min-h-[42px] text-[15px] leading-[21px] text-white/80">{x.line}</p><Bar label="Speed" v={Math.min(1, x.speed / 1.95)} /><Bar label="Turning" v={x.turn / 2} /><Bar label="Armour" v={x.hull / 3} /><div className="mt-2 flex items-center justify-between gap-3">{own ? <span className="flex items-center gap-1.5 text-[15px] font-bold text-[#d3f82b]"><Check aria-hidden className="h-4 w-4" />Yours</span> : ok ? price(cost) : <span className="text-[14px] font-bold text-white/65">{x.rank ? `For a ${RANKS[x.rank].name}` : need(x.karma)}</span>}<button disabled={now && own} onClick={() => run(() => (own ? game.useShip(x.key) : game.buyShip(x.key)))} className={`${pill} ${own ? soft : ok && s.credits >= cost ? lime : soft}`}>{now && own ? "Flying it" : own ? "Fly it" : x.rank ? "How" : "Buy"}</button></div></div></li>; })}</ul></> : null}
        {tab === "upgrades" ? <ul className="divide-y divide-white/12">{PERKS.map((x) => { const own = s.perks.includes(x.key), ok = karmaOk(x.karma, k), cost = priceFor(x.price, k); return <li key={x.key} className="flex items-center gap-4 py-4 first:pt-0"><div className="min-w-0 flex-1"><p className="text-[18px] font-extrabold">{x.name}</p><p className="mt-0.5 text-[15px] leading-[21px] text-white/80">{x.line}</p>{own ? null : <p className="mt-1.5 text-[14px] font-bold text-white/65">{ok ? price(cost) : need(x.karma)}</p>}</div>{own ? <span className="flex items-center gap-1.5 text-[15px] font-bold text-[#d3f82b]"><Check aria-hidden className="h-4 w-4" />Yours</span> : <button onClick={() => run(() => game.buyPerk(x.key))} className={`${pill} ${ok && s.credits >= cost ? lime : soft}`}>Buy</button>}</li>; })}</ul> : null}
        {tab === "people" ? <Turf game={game} signedIn={signedIn} onClose={onClose} /> : null}{tab === "people" ? <PeopleList game={game} signedIn={signedIn} onClose={onClose} /> : null}
        {tab === "home" ? <>
          <HomesList game={game} signedIn={signedIn} onOwned={onOwned} onClose={onClose} />
          <h3 className="mt-8 text-[19px] font-extrabold">Or build your own</h3>
          <h3 className="text-[20px] font-extrabold">Your house in Las Vegas</h3><p className="mt-0.5 max-w-[60ch] text-[16px] leading-6 text-white/85">It is yours from the first day, and nobody follows you in. Every room you add saves up {ROOM_RENT} credits for each minute you play.</p>
          <ol className="mb-7 mt-3 divide-y divide-white/12">{ROOMS.map((h) => { const have = s.rooms.includes(h.key), cost = priceFor(h.price, k); return <li key={h.key} className="flex items-center gap-4 py-4"><div className="min-w-0 flex-1"><p className="text-[18px] font-extrabold">{h.name}</p><p className="mt-0.5 text-[15px] leading-[21px] text-white/80">{h.line}</p>{have ? null : <p className="mt-1.5">{price(cost)}</p>}</div>{have ? <span className="flex items-center gap-1.5 text-[15px] font-bold text-[#d3f82b]"><Check aria-hidden className="h-4 w-4" />Built</span> : <button onClick={() => run(() => game.addRoom(h.key))} className={`${pill} ${s.credits >= cost ? lime : soft}`}>Build</button>}</li>; })}</ol>
          <h3 className="text-[20px] font-extrabold">Homes on other worlds</h3>
          <p className="max-w-[56ch] text-[16px] leading-6 text-white/85">{world === "earth" && !home ? "Fly to another world and build one there." : world ? home ? `You have a home on ${WORLDS[world].name}. It saves up credits while you play. Go there to collect them.` : `You have no home on ${WORLDS[world].name} yet. Stand on open ground and build one in front of you.` : "Land on a world to build a home there."} You can have one on every world.</p>
          {s.safe > 0 ? <p className="mt-2 text-[16px] font-bold text-[#d3f82b]">{n(s.safe)} credits are waiting at home.</p> : null}
          {world === "earth" && !home ? null : <ol className="mt-4 divide-y divide-white/12">{HOMES.map((h, i) => { const have = (home?.level ?? 0) > i, next = (home?.level ?? 0) === i, cost = priceFor(h.price, k); return <li key={h.name} className={`flex items-center gap-4 py-4 ${have || next ? "" : "opacity-55"}`}><div className="min-w-0 flex-1"><p className="text-[18px] font-extrabold">{h.name}</p><p className="mt-0.5 text-[15px] leading-[21px] text-white/80">{h.line}</p><p className="mt-1.5 flex gap-4 text-[14px] font-bold text-white/75">{have ? null : price(cost)}<span>{rent(i + 1)} credits a minute</span></p></div>{have ? <span className="flex items-center gap-1.5 text-[15px] font-bold text-[#d3f82b]"><Check aria-hidden className="h-4 w-4" />Built</span> : next && world ? <button onClick={() => run(() => game.growHome(), true)} className={`${pill} ${s.credits >= cost ? lime : soft}`}>Build</button> : null}</li>; })}</ol>}
        </> : null}
      </div>
    </div>
  );
}
