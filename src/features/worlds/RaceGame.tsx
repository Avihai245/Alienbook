"use client";
// The race games: the open world's cities and skies, with only the race. Street Race on the road, Star Race in the air.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Gamepad2, Trophy } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";
import { Spinner } from "@/components/ui/Spinner";
import { gameLeaderboard, submitGameScore, type Leaderboard } from "@/features/extras/games/api";
import { bornAs, type Save } from "./data";
import { RacePick } from "./RacePick";
import { readDare, type Dare } from "./looks";
import { COLORS, clock, racePoints, trackOf, type Ride } from "./tracks";
import { Stage, guessTier, loadSave, store, type Tier } from "./WorldsGame";

const GAMES = {
  car: { key: "street_race", path: "/street-race", name: "Street Race", img: "/games/street-race.webp", line: "Six cars, real streets. The Las Vegas Strip at night, Manhattan in the rain, the hills of San Francisco and the Golden Gate.", other: ["/star-race", "Star Race", "/games/star-race.webp", "The same cities, from the air"], keys: [["W A S D", "Drive"], ["Shift", "Boost"], ["Space", "Drift, and fill the boost"], ["R", "Radio"], ["Esc", "Pause"]] },
  ship: { key: "star_race", path: "/star-race", name: "Star Race", img: "/games/star-race.webp", line: "Six ships through the rings. Between the towers of Manhattan, over the lights of Las Vegas, under the Golden Gate and across Mars.", other: ["/street-race", "Street Race", "/games/street-race.webp", "The same cities, on the road"], keys: [["W", "Fly"], ["A D", "Turn"], ["Mouse", "Aim"], ["Shift", "Boost"], ["Space C", "Rise, sink"], ["Esc", "Pause"]] },
} as const;

export function RaceGame({ kind }: { kind: "car" | "ship" }) {
  const G = GAMES[kind], { user, profile } = useAuth(), [kept, setSave] = useState<Save | null>(null), [run, setRun] = useState<{ id: number; tier: Tier; ride: Ride } | null>(null), [board, setBoard] = useState<Leaderboard | null | "none">(null), last = useRef<Partial<Ride>>({}), [dare, setDare] = useState<Dare | null>(null), save = kept && bornAs(kept, profile?.species);
  useEffect(() => { const d = readDare(new URLSearchParams(location.search).get("beat")); if (d && trackOf(d.key)!.kind === kind) { setDare(d); last.current = { key: d.key }; } setSave(loadSave()); }, [kind]);
  useEffect(() => { if (run) return; let on = true; gameLeaderboard(G.key, 5).then((b) => { if (on) setBoard(b.entries.length ? b : "none"); }).catch(() => { if (on) setBoard("none"); }); return () => { on = false; }; }, [run, G.key]);
  useEffect(() => { const back = () => { setRun(null); setTimeout(() => setSave(loadSave()), 0); }; window.addEventListener("popstate", back); return () => window.removeEventListener("popstate", back); }, []);
  const leave = useCallback(() => history.back(), []), saved = useCallback((s: Save) => store(s), []);
  const go = (ride: Ride) => { last.current = ride; history.pushState(null, "", location.href); setRun({ id: Date.now(), tier: guessTier(), ride }); };
  if (run && save) return <Stage key={run.id} being={save.being} save={save} tier={run.tier} signedIn={!!user} race={run.ride} dare={dare} onSaved={saved} onLeave={leave} onRaced={(r) => { const t = trackOf(r.key); if (t && user) submitGameScore(G.key, racePoints(t, r.time, r.place)).catch(() => {}); }} onTier={(t) => { setSave(loadSave()); setRun({ ...run, id: run.id + 1, tier: t }); }} />;
  const [to, name, img, line] = G.other;
  return (
    <main className="relative min-h-dvh overflow-x-hidden bg-[#05050b] text-white">
      <img src={G.img} alt="" className="absolute inset-x-0 top-0 h-[70dvh] min-h-[430px] w-full object-cover" fetchPriority="high" />
      <div aria-hidden className="absolute inset-x-0 top-0 h-[70dvh] min-h-[430px] bg-gradient-to-b from-[#05050b]/60 via-[#05050b]/20 to-[#05050b]" />
      <div className="relative mx-auto flex min-h-dvh max-w-[1180px] flex-col px-4 pb-12 sm:px-8">
        <nav aria-label="Alienbook" className="flex h-16 items-center justify-between gap-3"><Link href="/feed" className="flex h-11 items-center gap-2 rounded-full bg-black/55 pl-2.5 pr-4 text-[17px] font-extrabold tracking-[-0.02em] backdrop-blur hover:bg-black/80"><ArrowLeft aria-hidden className="h-5 w-5" /><AlienbookLogo size={26} />Alienbook</Link><div className="flex gap-2"><Link href="/games" className="flex h-11 items-center gap-2 rounded-full bg-black/55 px-4 text-[15px] font-bold backdrop-blur hover:bg-black/80"><Gamepad2 aria-hidden className="h-5 w-5 max-[430px]:hidden" />Games</Link>{user ? null : <Link href={`/auth?next=${G.path}`} className="flex h-11 items-center whitespace-nowrap rounded-full bg-black/55 px-4 text-[15px] font-bold backdrop-blur hover:bg-black/80">Sign in</Link>}</div></nav>
        <header className="mt-[22dvh] [text-shadow:0_2px_24px_rgba(0,0,0,.65)]"><h1 className="text-[clamp(54px,11vw,116px)] font-extrabold leading-[0.9] tracking-[-0.05em]">{G.name}</h1><p className="mt-4 max-w-[52ch] text-[19px] font-semibold leading-7 sm:text-[22px] sm:leading-8">{G.line}</p></header>
        {dare ? <div className="mt-8 flex w-fit max-w-full flex-wrap items-center gap-x-5 gap-y-3 rounded-3xl bg-[#d3f82b] py-4 pl-6 pr-4 text-[#0b0e0a]"><p><b className="block text-[22px] font-extrabold leading-7">You are dared to beat {clock(dare.time)}</b><span className="text-[16px] font-semibold">{trackOf(dare.key)!.name}</span></p><button disabled={!save} onClick={() => go({ look: "one", color: COLORS[4], ...last.current, key: dare.key })} className="h-14 rounded-full bg-[#0b0e0a] px-7 text-[19px] font-extrabold text-white transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0b0e0a]/50">Take the dare</button></div> : null}
        <section aria-labelledby="pick" className="mt-9"><h2 id="pick" className="mb-4 text-[24px] font-extrabold tracking-[-0.02em]">Pick a track</h2>{save ? <RacePick kinds={[kind]} races={save.races} first={last.current} go="Race" onGo={go} /> : <Spinner label="Loading" />}</section>
        <div className="mt-12 grid gap-8 border-t border-white/15 pt-8 md:grid-cols-[1.3fr_1fr]">
          <section aria-labelledby="keys"><h2 id="keys" className="flex items-center gap-2 text-[20px] font-extrabold"><Gamepad2 aria-hidden className="h-5 w-5 text-[#d3f82b]" />How to play</h2><dl className="mt-3 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">{G.keys.map(([k, t]) => <div key={k} className="flex items-center gap-3"><dt className="flex shrink-0 gap-1">{k.split(" ").map((x) => <kbd key={x} className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-white/15 px-2 font-sans text-[13px] font-bold">{x}</kbd>)}</dt><dd className="text-[15px] text-white/85">{t}</dd></div>)}</dl><p className="mt-3 max-w-[60ch] text-[15px] leading-6 text-white/75">{kind === "car" ? "Drifting and driving close behind somebody fill the boost. Red arrows on the road mean brake." : "Every ring and every ship you fly close behind fill the boost. A ring you miss costs two seconds."} On a phone, the left thumb {kind === "car" ? "drives" : "flies"} and the buttons do the rest.</p></section>
          <section aria-labelledby="top"><h2 id="top" className="flex items-center gap-2 text-[20px] font-extrabold"><Trophy aria-hidden className="h-5 w-5 text-[#d3f82b]" />Best races</h2>{board === null ? <Spinner label="Loading the leaderboard" /> : board === "none" ? <p className="mt-3 text-[16px] leading-6 text-white/75">Nobody is on the board yet. {user ? "Finish a race to be first." : "Sign in and finish a race to be first."}</p> : <ol className="mt-3 divide-y divide-white/12">{board.entries.map((e) => <li key={e.being.id} className="flex items-center gap-3 py-2.5 text-[16px]"><span className="w-5 font-bold tabular-nums text-white/60">{e.rank}</span><Link href={`/profile/${e.being.handle}`} className="min-w-0 flex-1 truncate font-bold hover:underline">{e.being.display_name}</Link><span className="font-bold tabular-nums">{e.score.toLocaleString("en-US")}</span></li>)}</ol>}</section>
        </div>
        <ul className="mt-12 grid gap-3 border-t border-white/15 pt-8 sm:grid-cols-2">{[[to, name, img, line], ["/every-world", "Every World", "/games/every-world.webp", "The whole open world, with no finish line"]].map(([h, n, i, l]) => <li key={h}><Link href={h} className="group relative flex h-[190px] flex-col justify-end overflow-hidden rounded-2xl p-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70"><img src={i} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /><span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" /><b className="relative text-[22px] font-extrabold">{n}</b><span className="relative text-[15px] text-white/90">{l}</span></Link></li>)}</ul>
      </div>
    </main>
  );
}
