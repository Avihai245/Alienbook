"use client";
// Every World: the first screen, choosing who to be, and everything drawn over the game while it runs.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, BookOpen, Shirt, Hand, ArrowUp, ArrowDown, CornerUpLeft, CornerUpRight, Undo2, Flag, Smartphone, IdCard, Timer, Music2, Brain, BriefcaseBusiness, Camera, Car, Coins, ChevronsUp, Crosshair, DoorOpen, Gamepad2, HelpCircle, Pause, Play, Radio, RotateCw, Share2, Trophy, Volume2, VolumeX, X, Zap, LogOut, House } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { Spinner } from "@/components/ui/Spinner";
import { gameLeaderboard, submitGameScore, type Leaderboard } from "@/features/extras/games/api";
import { Chooser } from "./Chooser";
import { BEINGS, MISSIONS, WORLDS, WORLD_KEYS, bornAs, freshSave, readSave, type BeingKey, type Save, type WorldKey } from "./data";
import { karmaName } from "./economy";
import { STATIONS } from "./radio";
import { MindLink } from "./MindLink";
import { DoorPanel } from "./HomesPanel";
import { Link as Line, keepWorld, lotsOf, meet, shopNow, worldLife, worldNow } from "./link";
import { Shop, useArrival } from "./Shop";
import type { Shop as ShopData } from "./shop";
import { GESTURES, joinSaves, type Gesture, type Lot, type Owned } from "./online";
import { Reader } from "./Evidence";
import type { Exhibit } from "./evidence";
import { RaceBoost, RaceCall, RacePlace } from "./RaceHud";
import type { RaceResult } from "./engine/race";
import { TRACKS, clock, racePay, trackOf, type Ride } from "./tracks";
import { Onward } from "./Onward";
import { Check } from "./Check";
import { Phone, PostIt, type Shots } from "./Phone";
import { Film, canFilm, CLIP } from "./film";
import { LiveList, TodayList } from "./Today";
import { inWords } from "./live";
import { headlines } from "./news";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";
import type { Game, Hud, Note } from "./engine/game";
import { closeGraphics, openGraphics } from "./engine/context";
import { logClientEvent } from "@/lib/api";
import { isChunkError, reloadForNewBuild } from "@/lib/chunkReload";

const KEY = "ab_every_world", OWNER = "ab_every_world_of", GAME = "every_world";
export const loadSave = (): Save => { try { return readSave(localStorage.getItem(KEY)); } catch { return readSave(null); } };
export const store = (s: Save) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };
const LIME = "#d3f82b";
export type Tier = "high" | "low";
export const guessTier = (): Tier => (matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4 ? "low" : "high");
const btn = "flex items-center justify-center rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70";

export function WorldsGame() {
  const { user, profile, loading } = useAuth(), species = profile?.species ?? null, uid = user?.id ?? null, [owned, setOwned] = useState<Owned[]>([]), kept = useRef({ at: 0, dust: -1, credits: -1 });
  const [save, setSave] = useState<Save | null>(null), [run, setRun] = useState<{ id: number; tier: Tier; home?: boolean } | null>(null), [board, setBoard] = useState<Leaderboard | null | "none">(null);
  const [shop, setShop] = useState<ShopData | null>(null), arrived = useArrival(setShop);
  useEffect(() => { if (loading) return; let on = true; shopNow().then((d) => { if (on) setShop(d); }, () => {}); return () => { on = false; }; }, [uid, loading]);
  const sent = useRef(0), sentAt = useRef(0);
  // The game goes with your account: the one kept there and the one on this device become one. Without an account, or a connection, this device is enough.
  const known = useRef(false), started = useRef(false), [ready, setReady] = useState(false);
  useEffect(() => { setSave(loadSave()); const t = setTimeout(() => setReady(true), 3500); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (loading) return; let on = true, of: string | null = null; try { of = localStorage.getItem(OWNER); } catch { /* private mode */ }
    const own = (v: string | null) => { try { if (v) localStorage.setItem(OWNER, v); else localStorage.removeItem(OWNER); } catch { /* private mode */ } }, put = (s: Save) => { store(s); setSave(s); };
    if (!uid) { if (of) { own(null); put(freshSave()); } setReady(true); return; }
    worldLife().then((l) => { if (!on || started.current) return; put(joinSaves(loadSave(), l.save ? readSave(JSON.stringify(l.save)) : null, !of || of === uid)); own(uid); setOwned(l.homes ?? []); known.current = true; }).catch(() => {}).finally(() => { if (on) setReady(true); });
    return () => { on = false; };
  }, [uid, loading, profile?.species]);
  useEffect(() => { if (run) return; let on = true; gameLeaderboard(GAME, 5).then((b) => { if (on) setBoard(b.entries.length ? b : "none"); }).catch(() => { if (on) setBoard("none"); }); return () => { on = false; }; }, [run]);
  const me = save && bornAs(save, species), being: BeingKey = me?.being ?? "grey";
  /** The leaderboard keeps the best score. Sent at most every three minutes, and when a mission ends or you stop. */
  const saved = useCallback((s: Save, why: "auto" | "mission" | "leave") => {
    store(s); const k = kept.current; if (user && known.current && (s.dust !== k.dust || s.credits !== k.credits) && (why !== "auto" || Date.now() - k.at > 60_000)) { kept.current = { at: Date.now(), dust: s.dust, credits: s.credits }; keepWorld(s).catch(() => { kept.current.dust = -1; }); }
    if (!user || s.dust < 1 || s.dust <= sent.current || (why === "auto" && Date.now() - sentAt.current < 180_000)) return;
    const was = sent.current; sent.current = s.dust; sentAt.current = Date.now(); submitGameScore(GAME, s.dust).catch(() => { sent.current = was; });
  }, [user]);
  // Playing is a step of its own in the browser's history: Back leaves the game and lands here, not on another site.
  const begin = (home = false) => { if (!me) return; const s = { ...me, chosen: true }; store(s); setSave(s); started.current = true; history.pushState(null, "", location.href); setRun({ id: Date.now(), tier: guessTier(), home }); };
  const leave = useCallback(() => history.back(), []);
  useEffect(() => { const back = () => { started.current = false; setRun(null); setTimeout(() => setSave(loadSave()), 0); }; window.addEventListener("popstate", back); return () => window.removeEventListener("popstate", back); }, []);
  if (run && save) return <Stage key={run.id} being={being} save={save} tier={run.tier} owned={owned} onOwned={setOwned} shop={shop} onShop={setShop} home={run.home} signedIn={!!user} onSaved={saved} onLeave={leave} onTier={(t) => { setSave(loadSave()); setRun({ id: run.id + 1, tier: t }); }} />;
  const going = !!save && (save.mission > 0 || save.dust > 0);
  return (
    <main className="relative min-h-dvh overflow-x-clip bg-[#05050b] text-white">
      <img src="/games/every-world.webp" alt="" className="absolute inset-x-0 top-0 h-[78dvh] min-h-[480px] w-full object-cover object-[50%_40%]" fetchPriority="high" />
      <div aria-hidden className="absolute inset-x-0 top-0 h-[78dvh] min-h-[480px] bg-gradient-to-b from-[#05050b]/70 via-[#05050b]/25 to-[#05050b]" />
      <div className="relative mx-auto flex min-h-dvh max-w-[1180px] flex-col px-4 pb-10 sm:px-8">
        <nav aria-label="Alienbook" className="flex h-16 items-center justify-between gap-3"><Link href="/feed" className="flex h-11 items-center gap-2 rounded-full bg-black/55 pl-2.5 pr-4 text-[17px] font-extrabold tracking-[-0.02em] backdrop-blur hover:bg-black/80"><ArrowLeft aria-hidden className="h-5 w-5" /><AlienbookLogo size={26} />Alienbook</Link><div className="flex gap-2"><Link href="/games" className="flex h-11 items-center gap-2 rounded-full bg-black/55 px-4 text-[15px] font-bold backdrop-blur hover:bg-black/80"><Gamepad2 aria-hidden className="h-5 w-5 max-[430px]:hidden" />Games</Link>{user ? null : <Link href="/auth?next=/every-world" className="flex h-11 items-center whitespace-nowrap rounded-full bg-black/55 px-4 text-[15px] font-bold backdrop-blur hover:bg-black/80">Sign in</Link>}</div></nav>
        <header className="mt-[14dvh] md:mt-[9dvh] [@media(max-height:500px)]:!mt-0"><h1 className="text-[clamp(54px,11vw,116px)] [@media(max-height:500px)]:!text-[44px] font-extrabold leading-[0.9] tracking-[-0.05em]">Every World</h1><p className="mt-4 max-w-[34ch] text-[19px] md:max-w-[52ch] font-semibold leading-7 text-white/90 sm:text-[22px] sm:leading-8">You have a house on the Strip in Las Vegas, and an Alienbook car at the door. Work for credits, collect ships from real cases, find Area 51, and leave Earth through a black hole.</p></header>
        {arrived ? <p role="status" className="mt-6 w-fit max-w-[62ch] rounded-2xl bg-[#d3f82b] px-5 py-3.5 text-[17px] font-extrabold leading-6 text-[#0b0e0a]">{arrived}</p> : null}
        <section aria-labelledby="who" className="mt-8">
          <h2 id="who" className="text-[24px] font-extrabold tracking-[-0.02em]">Who are you this time?</h2>
          <p className="mt-1 max-w-[62ch] text-[17px] leading-6 text-white/85">29 peoples. Each one has its own power, and its own ship from a real case.</p>
          <Chooser being={being} woman={me?.woman ?? false} mine={BEINGS.some((x) => x.key === species) ? (species as BeingKey) : null} onPick={(k, woman) => { if (!me) return; const s = { ...me, being: k, woman, chosen: true, ship: k === me.being ? me.ship : null }; store(s); setSave(s); }} />
          <div className="sticky bottom-3 z-10 mt-4 flex flex-wrap items-center gap-3">
            <button disabled={!save || !ready} onClick={() => begin()} className={`${btn} h-16 gap-3 bg-[#d3f82b] px-9 text-[21px] font-extrabold text-[#0b0e0a] hover:scale-[1.03]`}><Play className="h-6 w-6" fill="currentColor" strokeWidth={0} />{going ? "Keep playing" : "Play"}</button>
            {going && save!.at ? <button onClick={() => begin(true)} className={`${btn} h-16 gap-2.5 bg-white px-6 text-[18px] font-extrabold text-[#0b0e0a] hover:scale-[1.03]`}><House aria-hidden className="h-5 w-5" />Start at home</button> : null}
            {going ? <button onClick={() => { const s = { ...freshSave(being), woman: me!.woman, chosen: true }; store(s); setSave(s); if (user) keepWorld(s).catch(() => {}); }} className="h-12 rounded-full px-4 text-[16px] font-bold text-white/80 hover:text-white hover:underline">Start over</button> : null}
          </div>
          <p className="mt-3 text-[15px] text-white/75">{going ? `${save!.credits.toLocaleString("en-US")} credits, ${karmaName(save!.karma).toLowerCase()} karma, ${Math.min(save!.mission, MISSIONS.length)} of ${MISSIONS.length} missions, ${save!.seen.length || 1} of ${WORLD_KEYS.length} worlds.` : "Free, in the browser, nothing to install."}{user ? "" : <> Your progress is kept on this device. <Link href="/auth?next=/every-world" className="font-bold text-white underline">Join Alienbook</Link> to meet other players and own a home.</>}</p>
          <NowHere />
        </section>
        {me ? <div className="mt-12 grid gap-x-12 gap-y-9 border-t border-white/15 pt-8 md:grid-cols-2"><section aria-labelledby="today"><h2 id="today" className="text-[24px] font-extrabold tracking-[-0.02em]">Today</h2><TodayList today={me.today} /></section><section aria-labelledby="hour"><h2 id="hour" className="mb-3 text-[24px] font-extrabold tracking-[-0.02em]">Every hour, over every city</h2><LiveList done={me.live} /></section></div> : null}
        <section aria-labelledby="ships" className="mt-12 border-t border-white/15 pt-8"><h2 id="ships" className="text-[24px] font-extrabold tracking-[-0.02em]">Three ways to get a ship</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-3">{WAYS.map(([img, name, line]) => <li key={name} className="overflow-hidden rounded-2xl bg-white/[0.07]"><img src={`/games/worlds/ships/${img}.webp`} alt="" width={640} height={360} loading="lazy" className="aspect-[2/1] w-full object-cover" /><div className="p-4"><p className="text-[18px] font-extrabold">{name}</p><p className="mt-1 text-[15px] leading-[22px] text-white/80">{line}</p></div></li>)}</ul></section>
        <div className="mt-12 grid gap-8 border-t border-white/15 pt-8 md:grid-cols-[1.3fr_1fr]">
          <Controls /><section aria-labelledby="top"><h2 id="top" className="flex items-center gap-2 text-[20px] font-extrabold"><Trophy className="h-5 w-5 text-[#d3f82b]" />Most credits earned</h2>
            {board === null ? <Spinner label="Loading the leaderboard" /> : board === "none" ? <p className="mt-3 text-[16px] leading-6 text-white/75">Nobody is on the board yet. {user ? "Finish a mission to be first." : "Sign in and finish a mission to be first."}</p> : <ol className="mt-3 divide-y divide-white/12">{board.entries.map((e) => <li key={e.being.id} className="flex items-center gap-3 py-2.5 text-[16px]"><span className="w-5 font-bold tabular-nums text-white/60">{e.rank}</span><Link href={`/profile/${e.being.handle}`} className="min-w-0 flex-1 truncate font-bold hover:underline">{e.being.display_name}</Link><span className="font-bold tabular-nums">{e.score.toLocaleString("en-US")}</span></li>)}</ol>}
          </section>
        </div>
        <section aria-labelledby="more" className="mt-12 max-w-[620px] border-t border-white/15 pt-8"><h2 id="more" className="mb-4 text-[24px] font-extrabold tracking-[-0.02em]">Done for now?</h2><Onward /></section>
      </div>
    </main>
  );
}

/** Who is playing at this moment. Says nothing when nobody is. */
function NowHere() {
  const [now, setNow] = useState<Partial<Record<WorldKey, number>> | null>(null);
  useEffect(() => { let on = true; const ask = () => { if (document.visibilityState !== "hidden") worldNow().then((n) => on && setNow(n), () => {}); }; ask(); const t = setInterval(ask, 45_000); return () => { on = false; clearInterval(t); }; }, []);
  const list = WORLD_KEYS.filter((w) => now?.[w]).sort((a, b) => now![b]! - now![a]!), all = list.reduce((n, w) => n + now![w]!, 0);
  return all ? <p className="mt-3 flex flex-wrap items-center gap-x-2 text-[16px] font-bold"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-[#d3f82b]" />{all.toLocaleString("en-US")} {all === 1 ? "member is" : "members are"} playing now: {list.slice(0, 3).map((w) => `${now![w]} in ${WORLDS[w].name}`).join(", ")}</p> : null;
}
const WAYS: [string, string, string][] = [["saucer", "Call your own", "You have one from the start. Press T, or tap the signal button, and it comes to you anywhere."], ["arrow", "Take one", "One is parked down the Strip from your house, more at the port, and they change every hour. Land one at home and it stays yours."], ["crown", "Buy a better one", "Do jobs, save credits, press M and open Ships. The best ones ask for the right karma too."]];
const K = ({ children }: { children: string }) => <kbd className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-white/15 px-2 font-sans text-[13px] font-bold text-white">{children}</kbd>;
const KEYS: [string[], string][] = [[["W", "A", "S", "D"], "Walk, drive, fly"], [["Mouse"], "Look around, click to shoot"], [["Shift"], "Run, or go faster"], [["Space"], "Jump, handbrake, or rise"], [["C"], "Sink, when you fly"], [["E"], "Get in, get out"], [["Q"], "Use your power"], [["T"], "Call your ship"], [["B"], "Call your car"], [["F"], "Hold for the beam"], [["G"], "Light speed, in space"], [["Z"], "Stunts, when you fly: with A or D a roll, with S a flip turn, alone a loop"], [["V"], "Slow motion"], [["R"], "Change the radio station"], [["J"], "Take the job you are offered"], [["1", "2", "3", "4"], "Wave, bow, cheer, dance"], [["Y"], "Say yes to a race"], [["N"], "The city map"], [["M"], "Jobs, cars, people, homes, ships"], [["O"], "Your phone: take a picture, post it, see what is new"], [["K"], "Film 15 seconds, with Shift like a movie"], [["L"], "Go to what happens on the hour"], [["Esc"], "Pause"]];
function Controls() {
  return <section aria-labelledby="keys"><h2 id="keys" className="flex items-center gap-2 text-[20px] font-extrabold"><Gamepad2 className="h-5 w-5 text-[#d3f82b]" />How to play</h2><dl className="mt-3 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">{KEYS.map(([k, t]) => <div key={t} className="flex items-center gap-3"><dt className="flex shrink-0 gap-1">{k.map((x) => <K key={x}>{x}</K>)}</dt><dd className="text-[15px] text-white/85">{t}</dd></div>)}</dl><p className="mt-3 text-[15px] leading-6 text-white/75">On a phone, the left thumb moves and the right thumb looks around. Everything else is a button.</p></section>;
}

const EMPTY: Hud = { mode: "foot", place: "Earth", credits: 0, karma: 0, dust: 0, heat: 0, health: 100, speed: 0, alt: 0, prompt: null, power: { name: "", ready: 1, on: 0 }, race: null, offer: null, goal: null, street: "", ride: "", turn: null, radio: null, signals: [0, 12], light: false, nearShip: false, shipHere: false, flying: false, carrying: false, people: 0, close: null, dare: null, slow: { left: 1, on: false }, hold: 0, gate: false, live: null };
/** Why the game is not running: no 3D graphics, graphics that stopped, files that did not arrive, or our own mistake. */
type Fail = { why: "graphics" | "stopped" | "files" | "crash"; detail: string };
const FAILS: Record<Fail["why"], { title: string; text: string; go: string }> = {
  graphics: { title: "3D graphics are off", text: "This browser did not give the game its 3D graphics. If you opened the game inside another app, open alienbook.io in Chrome, Safari, Edge or Firefox. If you are already there, turn on graphics acceleration in its settings and restart it.", go: "Try again" },
  stopped: { title: "The graphics stopped", text: "Your device stopped the 3D graphics. Your progress is saved. Go on with lighter graphics.", go: "Go on" },
  files: { title: "The game did not load", text: "Some of its files did not arrive. Your progress is saved. Load the page again to get the newest version.", go: "Load again" },
  crash: { title: "The game could not start", text: "Something went wrong on our side, and it was reported. Your progress is saved.", go: "Try again" },
};
const words = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 180);

type StageProps = { being: BeingKey; save: Save; tier: Tier; signedIn: boolean; /** The homes you hold. */ owned?: Owned[]; onOwned?: (l: Owned[]) => void; /** What the shop has and what you wear; null while it does not exist. */ shop?: ShopData | null; onShop?: (d: ShopData) => void; onSaved: (s: Save, why: "auto" | "mission" | "leave") => void; onLeave: () => void; onTier: (t: Tier) => void; /** A race game: only this race. */ race?: Ride; onRaced?: (r: RaceResult) => void; /** Start at the house in Las Vegas. */ home?: boolean };

export function Stage({ being, save, tier, signedIn, owned = [], onOwned, shop = null, onShop, onSaved, onLeave, onTier, race, onRaced, home }: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null), map = useRef<HTMLCanvasElement>(null), marks = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), game = useRef<Game | null>(null);
  const [hud, setHud] = useState<Hud>(EMPTY), [state, setState] = useState<"load" | "play" | "pause" | "link" | "phone" | "leave" | "fail" | "result" | "read" | "door" | "shop" | "ask" | "tag">("load"), [lot, setLot] = useState<Lot | null>(null), [hands, setHands] = useState(false), [page, setPage] = useState<{ e: Exhibit; first: boolean } | null>(null), [touch, setTouch] = useState(false), [busy, setBusy] = useState<string | null>(trackOf(race?.key)?.name ?? "Earth"), [mute, setMute] = useState(false), [, again] = useState(0);
  const [fail, setFail] = useState<Fail | null>(null), [tab, setTab] = useState<"jobs" | "map" | "races" | "people">("jobs"), [res, setRes] = useState<{ r: RaceResult; best: number | null } | null>(null), [shots, setShots] = useState<Shots>({ world: null, self: null }), ride = useRef<Ride | null>(race ?? null), old = useRef<Record<string, number>>({}), [tuned, setTuned] = useState(0);
  const rid = hud.radio?.id ?? 0; useEffect(() => { if (!rid) return; setTuned(rid); const t = setTimeout(() => setTuned(0), 3800); return () => clearTimeout(t); }, [rid]);
  const [say, setSay] = useState<{ id: number; text: string } | null>(null), [big, setBig] = useState<{ id: number; text: string; sub?: string } | null>(null), [gains, setGains] = useState<{ id: number; text: string; warn: boolean }[]>([]);
  const keep = useRef({ race, onRaced, onSaved, onTier, being, save, tier, signedIn, owned, onOwned, shop, home }), st = useRef(state); st.current = state; keep.current.onSaved = onSaved; keep.current.onTier = onTier; keep.current.onRaced = onRaced;

  useEffect(() => {
    const kept = keep.current; let g: Game | null = null, off = false, n = 0; const timers = new Set<ReturnType<typeof setTimeout>>(), later = (f: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };
    setTouch(matchMedia("(pointer: coarse)").matches); document.documentElement.style.overscrollBehavior = "none"; document.documentElement.style.scrollbarGutter = "auto"; const was = document.body.style.overflow; document.body.style.overflow = "hidden";
    const note = (x: Note) => { const id = ++n; if (x.kind === "say") { setSay({ id, text: x.text }); later(() => setSay((s) => (s?.id === id ? null : s)), 6500); } else if (x.kind === "big") { setBig({ id, text: x.text, sub: x.sub }); later(() => setBig((s) => (s?.id === id ? null : s)), 3600); } else { setGains((l) => [...l.slice(-2), { id, text: x.text, warn: x.kind === "warn" }]); later(() => setGains((l) => l.filter((y) => y.id !== id)), 2800); } };
    const resize = () => g?.resize();
    const stop = (why: Fail["why"], detail: string) => { if (off) return; void logClientEvent("error", `Every World: ${why}`, undefined, detail.slice(0, 200)); setFail({ why, detail }); setBusy(null); setState("fail"); if (document.pointerLockElement) document.exitPointerLock(); };
    void headlines();   // asked for now, so they are on the screens when you arrive
    const engine = () => import("./engine/game"), wait = (ms: number) => new Promise<void>((f) => setTimeout(f, ms));
    later(() => { void engine().catch(() => wait(900).then(engine)).then(async ({ Game, warm }) => {
      await warm(keep.current.being, keep.current.save.woman, keep.current.home ? "earth" : keep.current.save.world, keep.current.race, keep.current.race ? null : lotsOf);
      if (off) return; const k = keep.current;
      const got = await openGraphics(canvas.current!, () => off);
      if (off) { if (got.gl) closeGraphics(got.gl); return; }
      if (!got.gl) { stop("graphics", got.why); return; }
      const tier = got.full ? k.tier : "low";
      try { g = new Game(canvas.current!, { gl: got.gl, lost: () => stop("stopped", tier), being: k.being, wear: k.shop?.wear, save: structuredClone(k.save), tier, marks: marks.current!, map: map.current!, hud: setHud, note, saved: (s, w) => k.onSaved({ ...s }, w), busy: (l) => { if (!off) setBusy(l); }, race: k.race, link: k.signedIn && !k.race ? (w, b, h) => new Line(w, b, h) : null, lots: k.race ? null : lotsOf, meet: k.signedIn ? meet : null, door: (l) => { if (off) return; setLot(l); g?.setPaused(true); st.current = "door"; setState("door"); if (document.pointerLockElement) document.exitPointerLock(); }, read: (e, first) => { if (off) return; setPage({ e, first }); g?.setPaused(true); st.current = "read"; setState("read"); if (document.pointerLockElement) document.exitPointerLock(); }, home: k.home, asked: () => { if (off) return; st.current = "ask"; setState("ask"); if (document.pointerLockElement) document.exitPointerLock(); }, raced: (r) => { if (off) return; if (!r) { setRes(null); return; } keep.current.onRaced?.(r); setRes({ r, best: old.current[r.key] ?? null }); setShots({ world: null, self: null }); void g?.photo().then((world) => { if (!off) setShots({ world, self: null }); }); st.current = "result"; setState("result"); if (document.pointerLockElement) document.exitPointerLock(); } }); old.current = { ...k.save.races }; }
      catch (e) { console.error(e); closeGraphics(got.gl); if (k.tier === "high") { void logClientEvent("error", "Every World: high graphics failed", undefined, words(e)); k.onTier("low"); } else stop("crash", words(e)); return; }
      game.current = g; g.owned = k.owned; const town = g; void headlines().then((l) => { if (!off && l.length) town.news(l.map((x) => x.title)); }); g.sound.wake(); g.start(); setBusy(null); st.current = "play"; setState("play"); window.addEventListener("resize", resize); if (process.env.NODE_ENV !== "production") (window as unknown as { __world?: Game }).__world = g;
    }).catch((e: unknown) => { if (off || (isChunkError(e) && reloadForNewBuild())) return; stop(isChunkError(e) ? "files" : "crash", words(e)); }); }, 60);
    return () => { off = true; timers.forEach(clearTimeout); window.removeEventListener("resize", resize); document.body.style.overflow = was; document.documentElement.style.overscrollBehavior = ""; document.documentElement.style.scrollbarGutter = ""; if (document.pointerLockElement) document.exitPointerLock(); if (g) { const s = { ...g.save }; g.dispose(); kept.onSaved(s, "leave"); } game.current = null; };
  }, []);

  const open_ = useRef(false); open_.current = !!shop?.open; useEffect(() => { if (shop) game.current?.dressed(shop.wear); }, [shop]);
  const pause = useCallback((v: boolean, to: "pause" | "link" | "phone" | "leave" | "shop" = "pause") => { const g = game.current; if (!g || st.current === "fail") return; g.setPaused(v); setState(v ? to : "play"); if (v && document.pointerLockElement) document.exitPointerLock(); if (!v && !matchMedia("(pointer: coarse)").matches) lock(canvas.current); }, []);

  /** Takes the phone out: it has just taken a picture of the place, and one of you. */
  const phone = useCallback(() => { const g = game.current; if (!g || st.current === "fail" || st.current === "load") return; setClip(null); setShots({ world: null, self: null }); const b = g.canSelfie ? g.photo(true) : null, a = g.photo(); pause(true, "phone"); void Promise.all([a, b]).then(([world, self]) => setShots({ world, self })); }, [pause]);

  /** Films the next 15 seconds, and shows them on the phone. A short press of the same key ends it early. */
  const [reel, setReel] = useState<{ left: number } | null>(null), [clip, setClip] = useState<File | null>(null), filming = useRef<Film | null>(null);
  const cut = useCallback(async () => { const f = filming.current, g = game.current; if (!f) return; filming.current = null; if (g) { g.onDraw = null; g.movie = null; } setReel(null); const file = await f.stop(); if (!file || !game.current) return; if (f.secs >= CLIP.secs - 0.5) game.current.task("snap"); setClip(file); if (st.current === "play") pause(true, "phone"); }, [pause]);
  const film = useCallback((movie: boolean) => {
    const g = game.current; if (!g) return; if (filming.current) { void cut(); return; } pause(false); setClip(null); g.sound.wake();
    try { const f = new Film(canvas.current!, g.sound.tap(), () => g.placeName, keep.current.tier === "low"); let shown = -1; filming.current = f; g.movie = movie ? { t: 0 } : null; setReel({ left: CLIP.secs }); g.onDraw = () => { f.frame(); const left = Math.ceil(CLIP.secs - f.secs); if (left !== shown) { shown = left; setReel({ left: Math.max(0, left) }); } if (f.secs >= CLIP.secs) void cut(); }; }
    catch { filming.current = null; setReel(null); setGains((l) => [...l, { id: -1, text: "This browser cannot film the game", warn: true }]); setTimeout(() => setGains((l) => l.filter((x) => x.id !== -1)), 2800); }
  }, [pause, cut]);
  useEffect(() => { if (state !== "play" && filming.current) void cut(); }, [state, cut]);
  useEffect(() => () => { const f = filming.current; filming.current = null; void f?.stop(); }, []);

  /** Starts a race, or the same one again. */
  const racing = (r: Ride) => { const g = game.current; if (!g) return null; old.current = { ...g.save.races }; const e = g.startRace(r); if (e) return e; ride.current = r; setRes(null); setBig(null); pause(false); return null; };
  const unrace = () => { if (race) { onLeave(); return; } setRes(null); game.current?.endRace(); pause(false); };

  // Keyboard and mouse.
  useEffect(() => {
    const down = new Set<string>(), tapped = { k: "", t: 0 };
    const sync = () => { const h = game.current?.held; if (!h) return; const k = (...c: string[]) => c.some((x) => down.has(x)); h.x = (k("KeyD", "ArrowRight") ? 1 : 0) - (k("KeyA", "ArrowLeft") ? 1 : 0); h.y = (k("KeyW", "ArrowUp") ? 1 : 0) - (k("KeyS", "ArrowDown") ? 1 : 0); h.run = k("ShiftLeft", "ShiftRight"); h.up = k("Space"); h.down = k("KeyC"); h.beam = k("KeyF"); };
    const kd = (e: KeyboardEvent) => {
      if (st.current === "load" || st.current === "fail") return; if (e.code !== "Escape" && e.target instanceof HTMLElement && e.target.matches("textarea, input")) return;
      if (st.current === "result" || st.current === "ask") return; if (st.current === "read" || st.current === "door" || st.current === "shop") { if (e.code === "Escape" || (e.code === "KeyE" && !e.repeat && st.current === "read")) { e.preventDefault(); pause(false); } return; } if (e.code === "KeyO" && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); if (e.repeat) return; if (st.current === "play") phone(); else if (st.current === "phone") pause(false); return; } if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); if (e.repeat) return; pause(st.current === "play"); return; }
      if (e.code === "KeyM" || e.code === "Tab" || e.code === "KeyN") { if (e.code === "Tab" && st.current !== "play") return; e.preventDefault(); if (!e.repeat) { if (st.current === "play") { if (game.current?.race) return; setTab(e.code === "KeyN" ? "map" : "jobs"); pause(true, "link"); } else if (st.current === "link") pause(false); } return; } if (st.current !== "play" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^(Arrow|Space|Key[WASDCEFGQTJRVZBKLHY]|Shift)/.test(e.code)) e.preventDefault(); const g = game.current; if (!g) return; g.sound.wake(); const first = !down.has(e.code); down.add(e.code); sync(); if (!first || e.repeat) return;
      if (e.code === "KeyA" || e.code === "KeyD" || e.code === "ArrowLeft" || e.code === "ArrowRight") { const now = performance.now(); if (tapped.k === e.code && now - tapped.t < 300) { g.stunt(e.code === "KeyA" || e.code === "ArrowLeft" ? "left" : "right"); tapped.t = 0; } else { tapped.k = e.code; tapped.t = now; } return; }
      if (e.code === "KeyK") film(e.shiftKey); else if (e.code === "KeyL") g.act("live"); else if (e.code === "KeyE") g.act("enter"); else if (e.code === "KeyQ") g.act("power"); else if (e.code === "KeyT") g.act("call"); else if (e.code === "KeyJ") g.act("offer"); else if (e.code === "KeyB") g.act("car"); else if (e.code === "KeyG") g.act("light"); else if (e.code === "KeyV") g.act("slow"); else if (e.code === "KeyZ") g.act("stunt"); else if (e.code === "Space") g.act("jump"); else if (e.code === "KeyX") g.act("shoot"); else if (e.code === "KeyY") g.act("answer"); else if (e.code === "KeyH") { if (open_.current && !g.race) pause(true, "shop"); } else if (/^Digit[1-4]$/.test(e.code)) g.act(GESTURES[Number(e.code[5]) - 1].key); else if (e.code === "KeyR" && g.mode !== "foot") g.sound.tune(1);
    };
    const ku = (e: KeyboardEvent) => { down.delete(e.code); sync(); }, blur = () => { down.clear(); sync(); if (game.current) game.current.held.fire = false; };
    const hide = () => { if (document.visibilityState === "hidden" && st.current === "play") pause(true); };
    let locked = false; const lk = () => { const on = document.pointerLockElement === canvas.current; if (locked && !on && st.current === "play") pause(true); locked = on; };
    const mm = (e: MouseEvent) => { if (st.current !== "play") return; if (document.pointerLockElement === canvas.current || (e.buttons & 3 && e.target === canvas.current)) game.current?.look(clampMove(e.movementX) * 0.0023, clampMove(e.movementY) * 0.0021); };
    const mu = () => { if (game.current) game.current.held.fire = false; };
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku); window.addEventListener("blur", blur); document.addEventListener("visibilitychange", hide); document.addEventListener("pointerlockchange", lk); window.addEventListener("mousemove", mm); window.addEventListener("mouseup", mu);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); window.removeEventListener("blur", blur); document.removeEventListener("visibilitychange", hide); document.removeEventListener("pointerlockchange", lk); window.removeEventListener("mousemove", mm); window.removeEventListener("mouseup", mu); };
  }, [pause, phone, film]);
  const press = (e: React.PointerEvent) => { if (e.pointerType !== "mouse" || e.button !== 0 || state !== "play") return; game.current?.sound.wake(); if (document.pointerLockElement === canvas.current) { game.current!.held.fire = true; game.current!.act("shoot"); } else lock(canvas.current); };

  const h = hud, fly = h.mode === "ship" || h.mode === "space", play = state === "play" && !busy, near = h.goal?.dist != null ? (h.mode === "space" || h.mode === "tunnel" ? null : `${Math.round(h.goal.dist)} m`) : null;
  const credits = <p className="ew-text flex items-center gap-1.5 text-[18px] font-extrabold tabular-nums sm:text-[28px]"><Coins aria-hidden className="h-5 w-5 text-[#d3f82b]" /><span className="sr-only">Credits </span>{h.credits.toLocaleString("en-US")}</p>;
  const stop = <button onClick={() => pause(true)} aria-label="Pause" className={`${btn} pointer-events-auto h-11 w-11 bg-black/45 hover:bg-black/70`}><Pause className="h-5 w-5" fill="currentColor" strokeWidth={0} /></button>;
  const offer = h.offer ? <button key={h.offer.name} onPointerDown={(e) => { e.stopPropagation(); game.current?.act("offer"); }} className={`ab-in pointer-events-auto flex h-11 max-w-[calc(100vw-24px)] items-center gap-2.5 rounded-full bg-black/70 pr-4 text-[15px] font-extrabold ring-1 ring-[#d3f82b]/70 ${touch ? "pl-3.5" : "pl-1.5"}`}>{touch ? <BriefcaseBusiness aria-hidden className="h-4 w-4 shrink-0 text-[#d3f82b]" /> : <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#d3f82b] text-[#0b0e0a]">J</span>}<span className="truncate">{h.offer.name}</span><span className="shrink-0 tabular-nums text-[#d3f82b]">+{h.offer.pay.toLocaleString("en-US")}</span>{h.offer.streak > 0 ? <span className="shrink-0 text-[13px] font-bold text-white/80 pointer-coarse:portrait:hidden">{h.offer.streak} in a row</span> : null}</button> : null;
  const exit = <button onClick={() => pause(true, "leave")} aria-label="Leave the game" className={`${btn} pointer-events-auto h-11 gap-2 bg-black/45 text-[15px] font-extrabold hover:bg-black/70 ${touch ? "w-11" : "px-4"}`}><LogOut aria-hidden className="h-5 w-5" />{touch ? null : "Exit"}</button>;
  return (
    <div ref={box} className="ew fixed inset-0 z-[90] select-none overflow-hidden bg-black text-white" style={{ touchAction: "none", WebkitTouchCallout: "none" }} onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={canvas} tabIndex={-1} aria-label="Every World, the game" onPointerDown={press} className="absolute inset-0 h-full w-full outline-none" />
      <div ref={marks} aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${play ? "" : "opacity-0"}`} />
      {touch && play && !h.gate ? <TouchPad game={game} hud={h} /> : null}

      <div className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${play ? "" : "opacity-0"}`}>
        {/* Where you are and what is next */}
        <div className={`absolute left-[calc(12px+env(safe-area-inset-left))] top-[calc(12px+env(safe-area-inset-top))] flex items-start ${touch ? "gap-3" : "flex-col gap-3"} ${touch ? "max-w-[calc(100vw-184px)] landscape:max-w-[36vw]" : "max-w-[min(64vw,430px)]"}`}>
          <div className={`shrink-0 rounded-full ring-2 ring-white/25 ${h.mode === "tunnel" ? "invisible" : ""} ${touch ? "relative h-[84px] w-[84px]" : "fixed bottom-6 left-6 h-[190px] w-[190px]"}`}><button disabled={!!h.race} onClick={() => { setTab("map"); pause(true, "link"); }} aria-label="Open the map" className="pointer-events-auto block h-full w-full rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70"><canvas ref={map} width={380} height={380} aria-hidden className="h-full w-full rounded-full" /></button><Ring value={h.health / 100} /></div>
          {h.race ? <RacePlace r={h.race} touch={touch} /> : h.goal ? <div className="ew-text min-w-0 pt-0.5"><p className="text-[13px] font-bold leading-4 text-[#d3f82b] sm:text-[15px]">{h.goal.name}{near && !touch ? `, ${near}` : ""}</p><p className="mt-0.5 text-[15px] font-bold leading-[19px] sm:text-[19px] sm:leading-6">{h.goal.text}</p>{h.turn && h.goal.dist != null ? <Way turn={h.turn} /> : null}{h.goal.left != null ? <p className={`mt-1 text-[26px] font-extrabold tabular-nums leading-7 ${h.goal.left < 15 ? "text-[#ff5a5a]" : ""}`}>{Math.max(0, h.goal.left).toFixed(1)}</p> : null}</div> : <div className="ew-text pt-0.5"><p className="text-[19px] font-extrabold">{h.place}</p><p className="text-[15px] font-semibold">The universe is open.</p></div>}
          {h.offer && !touch ? offer : null}
        </div>
        {h.offer && touch ? <div className="absolute left-[calc(12px+env(safe-area-inset-left))] top-[calc(106px+env(safe-area-inset-top))]">{offer}</div> : null}
        {/* Stardust and who is watching */}
        <div className="absolute right-[calc(12px+env(safe-area-inset-right))] top-[calc(12px+env(safe-area-inset-top))] flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-2">{touch ? null : <>{h.race ? null : credits}{exit}</>}{h.race ? touch ? stop : null : <><button onClick={phone} aria-label="Your Alienbook phone" className={`${btn} pointer-events-auto h-11 w-11 bg-black/45 hover:bg-black/70`}><Smartphone className="h-5 w-5" /></button><button onClick={() => { setTab("jobs"); pause(true, "link"); }} aria-label="Jobs, ships and home" className={`${btn} pointer-events-auto h-11 w-11 bg-[#d3f82b] text-[#0b0e0a]`}><BriefcaseBusiness className="h-5 w-5" /></button></>}{touch ? exit : stop}</div>
          {touch && !h.race ? <div className="flex items-center gap-2">{credits}{stop}</div> : null}
          {h.race ? null : h.heat > 0 ? <p className="flex gap-0.5" aria-label={`Wanted by the Federation, level ${Math.ceil(h.heat)} of 5`}>{[0, 1, 2, 3, 4].map((i) => <Badge key={i} on={h.heat > i} />)}</p> : <p className={`ew-text text-[13px] font-bold text-white/85 ${touch ? "portrait:hidden" : ""}`}>{h.mode === "tunnel" ? "Between galaxies" : h.mode === "space" ? h.place : touch && h.street ? h.street : `${h.place}, ${h.signals[0]} of ${h.signals[1]} signals`}</p>}
          {h.hold > 0.02 ? <p className="w-[138px] sm:w-[170px]"><span className="ew-text block text-right text-[13px] font-extrabold">They are holding you</span><span aria-hidden className="mt-1 block h-2 overflow-hidden rounded-full bg-black/60"><span className="block h-full bg-[#ff3a4a]" style={{ width: `${h.hold * 100}%` }} /></span></p> : null}
          {h.race ? null : <p className={`ew-text text-[13px] font-bold ${h.karma >= 30 ? "text-[#d3f82b]" : h.karma <= -30 ? "text-[#ff8a94]" : "text-white/85"}`}>{karmaName(h.karma)}, karma {h.karma}</p>}
          <ul className="mt-1 flex max-w-[46vw] flex-col items-end gap-1 text-right" aria-live="polite">{gains.map((g) => <li key={g.id} className={`ab-in rounded-full px-3 py-1 text-[15px] font-extrabold ${g.warn ? "bg-black/70 text-white" : "bg-[#d3f82b] text-[#0b0e0a]"}`}>{g.text}</li>)}</ul>
        </div>
        {/* The street, and the car */}
        {!touch && h.street ? <p className="ew-text absolute bottom-[230px] left-7 max-w-[300px] text-[20px] font-extrabold leading-6">{h.street}<span className="block text-[15px] font-semibold text-white/85">{h.place}</span></p> : null}
        {tuned && h.radio && h.mode !== "foot" && !(touch && h.race) ? <div key={h.radio.id} role="status" className={`ab-in absolute left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-2xl bg-black/70 py-2.5 pl-3 pr-5 ${touch ? "top-[calc(262px+env(safe-area-inset-top))] landscape:top-[calc(12px+env(safe-area-inset-top))]" : "top-6"}`}><span className="flex h-11 min-w-11 items-center justify-center rounded-xl px-2 text-[15px] font-extrabold tabular-nums text-[#0b0e0a]" style={{ background: h.radio.color }}>{h.radio.dial || <Music2 aria-hidden className="h-5 w-5" />}</span><span><b className="block whitespace-nowrap text-[17px] leading-5">{h.radio.name}</b>{h.radio.title ? <span className="block whitespace-nowrap text-[14px] font-semibold text-white/80">{h.radio.title}</span> : null}</span></div> : null}
        {/* A film you are making, or what is going on over the city */}
        {reel ? <button onPointerDown={(e) => { e.stopPropagation(); void cut(); }} className={`ab-in pointer-events-auto absolute left-1/2 flex h-11 -translate-x-1/2 items-center gap-2.5 whitespace-nowrap rounded-full bg-black/75 px-4 text-[15px] font-extrabold tabular-nums ${touch ? "top-[calc(160px+env(safe-area-inset-top))] landscape:top-[calc(12px+env(safe-area-inset-top))]" : "top-6"}`}><span aria-hidden className="h-3 w-3 animate-pulse rounded-full bg-[#ff3a4a]" />Filming, {reel.left}<span className="text-white/70">Stop</span></button> : h.live && !(tuned && h.radio && h.mode !== "foot") ? <button disabled={!h.live.on} onPointerDown={(e) => { e.stopPropagation(); game.current?.act("live"); }} className={`ab-in pointer-events-auto absolute left-1/2 flex min-h-12 max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 rounded-full bg-black/75 py-1.5 pr-5 text-left ring-1 ring-[#ffb25a]/80 ${touch ? "top-[calc(160px+env(safe-area-inset-top))] pl-5 landscape:top-[calc(12px+env(safe-area-inset-top))]" : "top-6 pl-1.5"}`}>{touch || !h.live.on ? null : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ffb25a] text-[17px] font-extrabold text-[#0b0e0a]">L</span>}<span className={h.live.on || touch ? "" : "pl-4"}><b className="block whitespace-nowrap text-[16px] leading-5">{h.live.name}</b><span className="block whitespace-nowrap text-[13px] font-semibold leading-4 tabular-nums text-white/80">{h.live.on ? `On now, ${inWords(h.live.left)} left` : `Starts in ${inWords(h.live.left)}`}</span></span></button> : null}
        {/* Speed */}
        {h.mode !== "foot" && h.mode !== "tunnel" ? <p className={`ew-text absolute text-right font-extrabold tabular-nums ${touch ? "left-1/2 top-[calc(12px+env(safe-area-inset-top))] hidden -translate-x-1/2 text-[20px] landscape:block" : "bottom-6 right-7 text-[54px] leading-none"}`}>{h.light ? "Light speed" : Math.round(h.mode === "space" ? h.speed * 40 : h.speed).toLocaleString("en-US")}{h.light ? null : <span className="ml-1.5 text-[0.36em]">km/h</span>}{!touch && h.ride ? <span className="mt-1.5 block text-[17px] leading-5"><span className="text-white/75">{h.ride.split("|")[0]}</span> {h.ride.split("|")[1]}</span> : null}{h.mode === "ship" && !touch ? <span className="mt-1 block text-[18px]">{Math.round(h.alt)} m up</span> : null}</p> : null}
        {h.race ? <><RaceBoost r={h.race} touch={touch} /><RaceCall r={h.race} /></> : null}
        {/* The aim */}
        {!touch && (h.mode === "foot" || h.mode === "ship") ? <span aria-hidden className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_2px_rgba(0,0,0,.45)]" /> : null}
        {/* What you can press now */}
        {!touch ? <div className="absolute inset-x-0 bottom-6 flex flex-col items-center gap-3">
          {h.prompt ? <p className="ab-in flex items-center gap-2.5 rounded-full bg-black/70 py-2 pl-2.5 pr-5 text-[18px] font-extrabold"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#d3f82b] text-[17px] text-[#0b0e0a]">E</span>{h.prompt}</p> : null}
          <div className="flex items-end gap-2 max-[820px]:hidden">{h.mode === "foot" ? <><Chip k="Q" t={h.carrying ? "Throw it" : h.power.name} fill={h.power.on > 0 ? h.power.on : h.power.ready} hot={h.power.on > 0} />{h.shipHere ? null : <Chip k="T" t="Call your ship" />}<Chip k="M" t="Jobs and ships" /><Chip k="O" t="Phone" /><span className="hidden items-end gap-2 min-[1140px]:flex">{shop?.open ? <Chip k="B" t="Shop" /> : null}{shop?.wear.car ? <Chip k="V" t="Your car" /> : null}</span>{h.close ? <Chip k="1" t={`Wave at ${h.close.slice(0, 18)}`} hot /> : null}</> : null}{h.race && h.mode === "ship" ? <><Chip k="A D" t="Turn" /><Chip k="Mouse" t="Aim" /><Chip k="Space" t="Rise" /><span className="hidden xl:contents"><Chip k="C" t="Sink" /></span></> : h.mode === "ship" ? <><Chip k="Z" t="Stunt" /><Chip k="F" t="Beam" /><Chip k="Shift" t="Faster" /><Chip k="Space" t="Rise" /><span className="hidden xl:contents"><Chip k="C" t="Sink" /></span></> : null}{h.race || h.gate || h.mode === "tunnel" ? null : <Chip k="V" t="Slow motion" fill={h.slow.left} hot={h.slow.on} />}{h.mode === "space" && !h.gate ? <Chip k="Z" t="Stunt" /> : null}{h.mode === "space" ? <Chip k="G" t={h.light ? "Slow down" : "Light speed"} hot={h.light} /> : null}{h.mode === "car" ? <>{h.race ? null : <Chip k="Shift" t="Faster" />}<Chip k="Space" t={h.race ? "Drift" : "Handbrake"} /><Chip k="R" t="Radio" /></> : null}<Chip k="Esc" t="Menu, exit" /></div>
        </div> : null}
        {h.dare ? <button onPointerDown={(e) => { e.stopPropagation(); game.current?.act("answer"); }} className={`ab-in pointer-events-auto absolute inset-x-0 z-10 mx-auto flex w-fit max-w-[92vw] items-center gap-3 rounded-full bg-[#d3f82b] py-2 pl-2 pr-5 text-left text-[16px] font-extrabold leading-5 text-[#0b0e0a] ${touch ? "top-[calc(226px+env(safe-area-inset-top))] landscape:top-3" : "top-6"}`}><span className="flex h-10 min-w-10 items-center justify-center rounded-full bg-[#0b0e0a] text-white">{touch ? <Flag aria-hidden className="h-5 w-5" /> : "Y"}</span><span>{h.dare.name} wants to race you<span className="block text-[14px] font-bold">{h.dare.track}. {touch ? "Tap to start" : "Press Y to start"}</span></span></button> : null}
        {touch && h.mode === "foot" && h.people > 0 && !h.race ? <div className="absolute right-[calc(14px+env(safe-area-inset-right))] top-[calc(164px+env(safe-area-inset-top))] flex items-center gap-2 landscape:right-[calc(330px+env(safe-area-inset-right))] landscape:top-[calc(12px+env(safe-area-inset-top))]">{hands ? <div className="ab-in flex gap-1.5 rounded-full bg-black/70 p-1.5">{GESTURES.map((g) => <button key={g.key} onPointerDown={(e) => { e.stopPropagation(); game.current?.act(g.key as Gesture); setHands(false); }} className={`${btn} pointer-events-auto h-10 bg-white/15 px-3.5 text-[14px] font-extrabold`}>{g.name}</button>)}</div> : null}<button aria-label="Greet somebody" aria-expanded={hands} onPointerDown={(e) => { e.stopPropagation(); setHands(!hands); }} className={`${btn} pointer-events-auto h-11 w-11 ${h.close ? "bg-[#d3f82b] text-[#0b0e0a]" : "bg-black/45"}`}><Hand className="h-5 w-5" /></button></div> : null}
        {say ? <p key={say.id} role="status" className={`ab-in ew-text absolute inset-x-0 z-10 mx-auto w-fit max-w-[min(92vw,640px)] rounded-2xl bg-black/60 px-4 py-2 text-center text-[17px] font-semibold italic leading-6 ${touch ? "top-[calc(160px+env(safe-area-inset-top))] landscape:top-auto landscape:bottom-6 landscape:max-w-[44vw]" : "bottom-[150px] !max-w-[clamp(260px,calc(100vw-460px),640px)] text-[21px] !leading-7"}`}>{say.text}</p> : null}
        {big ? <div key={big.id} role="status" className="ab-in ew-text absolute inset-x-4 top-[24%] text-center"><p className="text-[clamp(38px,8vw,88px)] font-extrabold leading-[0.95] tracking-[-0.04em]">{big.text}</p>{big.sub ? <p className="mt-3 text-[17px] font-bold sm:text-[22px]">{big.sub}</p> : null}</div> : null}
        {h.health < 45 && fly === false ? <div aria-hidden className="absolute inset-0" style={{ boxShadow: `inset 0 0 140px rgba(255,40,60,${(45 - h.health) / 70})` }} /> : null}
      </div>

      <div className={`pointer-events-none absolute inset-0 flex items-center justify-center bg-[#05050b] transition-opacity duration-300 ${busy ? "opacity-100" : "opacity-0"}`} aria-hidden={!busy}>{busy ? <div className="flex flex-col items-center gap-5"><p className="text-[clamp(32px,6vw,60px)] font-extrabold tracking-[-0.03em]">{busy}</p><Spinner label="Loading" /></div> : null}</div>
      {state === "fail" && fail ? <Panel title={FAILS[fail.why].title}><p className="mt-2 text-[17px] leading-6 text-white/80">{FAILS[fail.why].text}</p><button autoFocus onClick={() => { if (fail.why === "files") location.reload(); else onTier("low"); }} className={`${btn} mt-6 h-14 w-full bg-[#d3f82b] text-[18px] font-extrabold text-[#0b0e0a]`}>{FAILS[fail.why].go}</button><button onClick={onLeave} className={`${btn} mt-2.5 h-12 w-full bg-white/12 text-[16px] font-bold hover:bg-white/20`}>Back</button><p className="mt-4 break-words text-[13px] leading-5 text-white/60">Details: {fail.why}, {fail.detail}</p></Panel> : null}
      {state === "link" && game.current ? <div role="dialog" aria-modal="true" aria-label="Jobs, ships and home" className="ab-in absolute inset-0 z-20 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"><MindLink game={game.current} first={tab} signedIn={signedIn} onOwned={(l) => onOwned?.(l)} onRace={racing} onShop={shop?.open && !h.race ? () => setState("shop") : undefined} onClose={() => pause(false)} /></div> : null}
      {state === "shop" && shop && game.current ? <Shop game={game.current} data={shop} signedIn={signedIn} onData={(d) => onShop?.(d)} onJobs={() => { setTab("jobs"); setState("link"); }} onClose={() => pause(false)} /> : null}
      {state === "door" && lot && game.current ? <DoorPanel game={game.current} lot={lot} bought={shop?.bought} onBought={(b) => { if (shop) onShop?.({ ...shop, bought: b }); }} signedIn={signedIn} onOwned={(l) => onOwned?.(l)} onClose={() => pause(false)} /> : null}
      {state === "read" && page ? <Reader e={page.e} first={page.first} onClose={() => pause(false)} /> : null}
      {state === "phone" ? <Phone shots={shots} place={h.street ? `${h.street}, ${h.place}` : h.place} onClose={() => pause(false)} clip={clip} onFilm={canFilm() ? film : undefined} /> : null}
      {state === "result" && res ? <Result key={`${res.r.key} ${res.r.time}`} shot={shots.world} res={res} standalone={!!race} signedIn={signedIn} onAgain={() => racing({ ...ride.current! })} onNext={() => { const k = trackOf(res.r.key)!.kind, l = TRACKS.filter((t) => t.kind === k), i = l.findIndex((t) => t.key === res.r.key); racing({ ...ride.current!, key: l[(i + 1) % l.length].key }); }} onLeave={unrace} /> : null}
      {(state === "ask" || state === "tag") && game.current ? <Check key={state} pass={state === "tag" ? game.current.save.pass : null} being={being} woman={game.current.save.woman} duty={game.current.save.duty} onWhy={(w) => game.current!.stamp(w)} onClose={() => { if (state === "ask") game.current?.enterEarth(); pause(false); }} /> : null}
      {state === "leave" ? <Panel title="Where to?" onClose={() => pause(false)}><p className="mb-4 mt-1.5 text-[16px] leading-6 text-white/80">Your progress is saved. {signedIn ? "Come back any time." : <><Link replace href="/auth?next=/every-world" className="font-bold text-[#d3f82b] underline">Join Alienbook</Link> to {h.dust ? `put your ${h.dust.toLocaleString("en-US")} credits on the leaderboard` : "keep a score on the leaderboard"}.</>}</p><Onward replace /><button autoFocus onClick={() => pause(false)} className={`${btn} mt-4 h-14 w-full gap-2 bg-[#d3f82b] text-[18px] font-extrabold text-[#0b0e0a]`}><Play className="h-5 w-5" fill="currentColor" strokeWidth={0} />Keep playing</button></Panel> : null}
      {state === "pause" ? <Panel title="Paused" onClose={() => pause(false)}>
        <button autoFocus onClick={() => pause(false)} className={`${btn} mt-5 h-14 w-full gap-2 bg-[#d3f82b] text-[19px] font-extrabold text-[#0b0e0a]`}><Play className="h-5 w-5" fill="currentColor" strokeWidth={0} />Keep playing</button>
        {h.race ? <div className="mt-3 grid grid-cols-2 gap-2.5 text-[16px] font-bold"><button onClick={() => racing({ ...ride.current! })} className={`${btn} h-12 bg-white/12 hover:bg-white/20`}>Start again</button><button onClick={unrace} className={`${btn} h-12 bg-white/12 hover:bg-white/20`}>{race ? "Other tracks" : "Leave the race"}</button></div> : null}
        <div className="mt-3 grid grid-cols-2 gap-2.5 text-[16px] font-bold">
          <button onClick={() => { setMute(!mute); game.current?.sound.mute(!mute); }} aria-pressed={!mute} className={`${btn} h-12 gap-2 bg-white/12 hover:bg-white/20`}>{mute ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}{mute ? "Sound off" : "Sound on"}</button>
          <button onClick={() => onTier(tier === "high" ? "low" : "high")} className={`${btn} h-12 bg-white/12 hover:bg-white/20`}>{tier === "high" ? "Lighter graphics" : "Richer graphics"}</button>
          <button onClick={phone} className={`${btn} h-12 gap-2 bg-white/12 hover:bg-white/20`}><Camera className="h-5 w-5" />Photo, post</button>{h.race ? null : <button onClick={() => { setTab("jobs"); setState("link"); }} className={`${btn} h-12 gap-2 bg-white/12 hover:bg-white/20`}><BriefcaseBusiness className="h-5 w-5" />Jobs, ships</button>}
          {game.current?.save.pass && !h.race ? <button onClick={() => setState("tag")} className={`${btn} h-12 gap-2 bg-white/12 hover:bg-white/20`}><IdCard className="h-5 w-5" />Federation tag</button> : null}<button onClick={() => void share()} className={`${btn} h-12 gap-2 bg-white/12 hover:bg-white/20`}><Share2 className="h-5 w-5" />Share</button>{h.race ? null : <button onClick={onLeave} className={`${btn} h-12 bg-white/12 hover:bg-white/20`}>Change being</button>}
          {shop?.open && !h.race ? <button onClick={() => setState("shop")} className={`${btn} col-span-2 h-12 gap-2 bg-white/12 hover:bg-white/20`}><Shirt className="h-5 w-5" />Shop</button> : null}
        </div>
        <fieldset className="mt-4"><legend className="flex items-center gap-2 text-[15px] font-bold"><Music2 aria-hidden className="h-4 w-4" />Radio, in cars and ships</legend><div className="mt-2 flex flex-wrap gap-2">{[...STATIONS, null].map((q) => { const on = (game.current?.sound.station ?? null) === (q?.key ?? null); return <button key={q?.key ?? "off"} aria-pressed={on} onClick={() => { game.current?.sound.tune(q?.key ?? null); again((n) => n + 1); }} className={`${btn} h-10 px-3.5 text-[14px] font-bold ${on ? "bg-white text-black" : "bg-white/12 hover:bg-white/20"}`}>{q?.name ?? "Off"}</button>; })}</div></fieldset>
        <div className="mt-5 border-t border-white/15 pt-5"><Onward replace short /></div>
        <p className="mt-4 text-[15px] leading-6 text-white/75">{signedIn ? "What you earn goes on the leaderboard by itself." : <><Link replace href="/auth?next=/every-world" className="font-bold text-[#d3f82b] underline">Join Alienbook</Link> to {h.dust ? `put the ${h.dust.toLocaleString("en-US")} credits you earned` : "put your score"} on the leaderboard.</>}</p>
        <details className="mt-3 text-[15px]"><summary className="flex cursor-pointer items-center gap-2 py-2 font-bold"><HelpCircle className="h-5 w-5" />How to play</summary><Controls /></details>
      </Panel> : null}
    </div>
  );
}
const PLACE = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth"];
function Result({ res: { r, best }, shot, standalone, signedIn, onAgain, onNext, onLeave }: { res: { r: RaceResult; best: number | null }; shot: Blob | null; standalone: boolean; signedIn: boolean; onAgain: () => void; onNext: () => void; onLeave: () => void }) {
  const fresh = best === null || r.time < best;
  return <Panel title={r.place === 1 ? "You won" : `${PLACE[r.place]} place`}><p className="mt-1 text-[17px] font-semibold text-white/80">{trackOf(r.key)!.name}</p><p className="mt-4 text-[60px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">{clock(r.time)}</p>
    <p className={`mt-2 text-[17px] font-bold ${fresh ? "text-[#d3f82b]" : "text-white/80"}`}>{best === null ? "Your first time on this track." : fresh ? `Your best time, ${(best - r.time).toFixed(2)} seconds faster.` : `Your best is ${clock(best)}.`}{r.missed ? ` ${r.missed} missed ${r.missed === 1 ? "ring" : "rings"} cost you ${r.missed * 2} seconds.` : ""}</p><p className="mt-1 text-[17px] font-bold">+{racePay(r.place).toLocaleString("en-US")} credits{standalone ? " in Every World" : ""}</p>
    <button autoFocus onClick={onAgain} className={`${btn} mt-6 h-14 w-full bg-[#d3f82b] text-[19px] font-extrabold text-[#0b0e0a]`}>Race again</button><div className="mt-2.5 grid grid-cols-2 gap-2.5 text-[16px] font-bold"><button onClick={onNext} className={`${btn} h-12 bg-white/12 hover:bg-white/20`}>Next track</button><button onClick={onLeave} className={`${btn} h-12 bg-white/12 hover:bg-white/20`}>{standalone ? "Other tracks" : "Back to the city"}</button></div>
    {signedIn ? <div className="mt-4 border-t border-white/15 pt-4"><PostIt soft shot={shot} first={`${clock(r.time)} on ${trackOf(r.key)!.name}. Beat that.`} alt={`The finish of a race on ${trackOf(r.key)!.name}, in Alienbook`} path={trackOf(r.key)!.kind === "ship" ? "/star-race" : "/street-race"} /></div> : null}
    {standalone && !signedIn ? <p className="mt-4 text-[15px] leading-6 text-white/75"><Link replace href={`/auth?next=${location.pathname}`} className="font-bold text-[#d3f82b] underline">Join Alienbook</Link> to be on the leaderboard.</p> : null}</Panel>;
}
const clampMove = (v: number) => Math.max(-160, Math.min(160, v));
function lock(c: HTMLCanvasElement | null) { try { const p = c?.requestPointerLock?.() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* dragging still looks around */ } }
async function share() { const race = location.pathname !== "/every-world", d = { title: race ? "Race me on Alienbook" : "Every World", text: race ? "A 3D race, free in the browser." : "An open world for every being. Free in the browser.", url: location.origin + location.pathname }; try { if (navigator.share) await navigator.share(d); else await navigator.clipboard.writeText(d.url); } catch { /* closed */ } }

function Panel({ title, children, onClose }: { title: string; children: React.ReactNode; onClose?: () => void }) {
  return <div role="dialog" aria-modal="true" aria-label={title} className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-md" style={{ touchAction: "pan-y" }}><div className="ab-in relative my-auto w-full max-w-[460px] rounded-3xl bg-[#101018] p-6 ring-1 ring-white/15"><h2 className="text-[30px] font-extrabold tracking-[-0.03em]">{title}</h2>{onClose ? <button onClick={onClose} aria-label="Close" className={`${btn} absolute right-4 top-4 h-11 w-11 bg-white/10 hover:bg-white/20`}><X className="h-5 w-5" /></button> : null}{children}</div></div>;
}
/** The next corner, as a road sign says it. */
function Way({ turn: t }: { turn: NonNullable<Hud["turn"]> }) { const I = t.way === "left" ? CornerUpLeft : t.way === "right" ? CornerUpRight : t.way === "back" ? Undo2 : t.way === "there" ? Flag : ArrowUp, d = t.dist > 950 ? `${(t.dist / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(t.dist / 10) * 10)} m`; return <p className="mt-1.5 flex items-center gap-2 text-[15px] font-extrabold leading-5 sm:text-[17px]"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#d3f82b] text-[#0b0e0a]"><I aria-label={{ left: "Turn left", right: "Turn right", back: "Turn around", there: "Straight on", ahead: "Straight on" }[t.way]} className="h-5 w-5" strokeWidth={2.6} /></span><span>{d}{t.street ? `, ${t.street}` : ""}</span></p>; }
/** One badge of the Federation for every level they want you. */
function Badge({ on }: { on: boolean }) { return <svg viewBox="0 0 24 28" className={`h-6 w-5 sm:h-8 sm:w-7 ${on ? "ew-badge" : "opacity-40"}`} aria-hidden><path d="M12 1 23 5v9c0 7-5 11-11 13C6 25 1 21 1 14V5Z" fill={on ? "#1b46ac" : "#000"} stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /><path d="m12 6 1.5 5.5L19 13l-5.500 1.500L12 20l-1.500-5.500L5 13l5.500-1.500Z" fill={on ? "#fff" : "#777"} /></svg>; }
/** Health, as the rim of the map. */
function Ring({ value }: { value: number }) { const c = 2 * Math.PI * 48.6; return <svg viewBox="0 0 100 100" className="absolute -inset-[3px] h-[calc(100%+6px)] w-[calc(100%+6px)] -rotate-90" aria-hidden><circle cx="50" cy="50" r="48.6" fill="none" stroke={value < 0.35 ? "#ff3a4a" : LIME} strokeWidth="2.6" strokeDasharray={`${c * value} ${c}`} strokeLinecap="round" className="transition-[stroke-dasharray] duration-300" /></svg>; }
function Chip({ k, t, fill, hot }: { k: string; t: string; fill?: number; hot?: boolean }) { return <p className={`relative flex items-center gap-2 overflow-hidden rounded-xl bg-black/55 py-1.5 pl-1.5 pr-3 text-[15px] font-bold ${hot ? "text-[#d3f82b]" : ""} ${fill !== undefined && fill < 1 && !hot ? "text-white/60" : ""}`}><span className="flex h-7 min-w-7 items-center justify-center rounded-md bg-white/20 px-1.5 text-[13px] text-white">{k}</span>{t}{fill !== undefined && fill < 1 ? <span aria-hidden className="absolute bottom-0 left-0 h-[3px] bg-[#d3f82b]" style={{ width: `${fill * 100}%` }} /> : null}</p>; }

/** Thumbs: the left half moves, the right half looks, and round buttons do the rest. */
function TouchPad({ game, hud: h }: { game: React.RefObject<Game | null>; hud: Hud }) {
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null), ids = useRef({ move: -1, look: -1, x: 0, y: 0, sx: 0, sy: 0 }), fast = useRef(false), [boost, setBoost] = useState(false);
  const G = () => game.current; useEffect(() => { fast.current = false; setBoost(false); }, [h.mode]);
  const down = (e: React.PointerEvent) => { G()?.sound.wake(); const i = ids.current; e.currentTarget.setPointerCapture(e.pointerId); if (e.clientX < innerWidth * 0.45 && i.move < 0) { i.move = e.pointerId; i.sx = e.clientX; i.sy = e.clientY; setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); } else if (i.look < 0) { i.look = e.pointerId; i.x = e.clientX; i.y = e.clientY; } };
  const move = (e: React.PointerEvent) => { const i = ids.current, g = G(); if (!g) return; if (e.pointerId === i.move) { let dx = e.clientX - i.sx, dy = e.clientY - i.sy; const l = Math.hypot(dx, dy), R = 56; if (l > R) { dx *= R / l; dy *= R / l; } const dz = l < 7 ? 0 : 1; g.held.x = (dx / R) * dz; g.held.y = (-dy / R) * dz; g.held.run = fast.current || (h.mode === "foot" && l > R * 0.9); setStick({ x: i.sx, y: i.sy, dx, dy }); } else if (e.pointerId === i.look) { g.look((e.clientX - i.x) * 0.0062, (e.clientY - i.y) * 0.0052); i.x = e.clientX; i.y = e.clientY; } };
  const up = (e: React.PointerEvent) => { const i = ids.current, g = G(); if (e.pointerId === i.move) { i.move = -1; setStick(null); if (g) { g.held.x = 0; g.held.y = 0; g.held.run = fast.current; } } if (e.pointerId === i.look) i.look = -1; };
  const hold = (k: "up" | "down" | "beam" | "fire") => ({ onPointerDown: (e: React.PointerEvent) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); const g = G(); if (!g) return; g.sound.wake(); g.held[k] = true; if (k === "up") g.act("jump"); }, onPointerUp: () => { const g = G(); if (g) g.held[k] = false; }, onPointerCancel: () => { const g = G(); if (g) g.held[k] = false; } });
  const tap = (f: (g: Game) => void) => ({ onPointerDown: (e: React.PointerEvent) => { e.stopPropagation(); const g = G(); if (g) f(g); } }), B = `${btn} pointer-events-auto bg-black/45 ring-1 ring-white/30 backdrop-blur-sm`, sm = "h-[52px] w-[52px]", lg = "h-[68px] w-[68px]";
  const slow = () => { fast.current = false; const g = G(); if (g) g.held.run = false; }; const go = { ...tap((g) => { fast.current = !fast.current; setBoost(fast.current); g.held.run = fast.current; }) }, foot = h.mode === "foot", ship = h.mode === "ship", space = h.mode === "space";
  const radioBtn = <button {...tap((g) => g.sound.tune(1))} aria-label="Change the radio station" className={`${B} ${sm}`}><Music2 className="h-6 w-6" /></button>;
  const slowBtn = h.race || h.gate ? null : <button {...tap((g) => g.act("slow"))} aria-label="Slow motion" aria-pressed={h.slow.on} className={`${B} ${sm} relative overflow-hidden ${h.slow.on ? "!ring-2 !ring-[#d3f82b] text-[#d3f82b]" : ""}`}><span aria-hidden className="absolute inset-x-0 bottom-0 bg-[#d3f82b]/40" style={{ height: `${h.slow.left < 1 ? h.slow.left * 100 : 0}%` }} /><Timer className="relative h-6 w-6" /></button>;
  return (
    <div className="absolute inset-0" style={{ touchAction: "none" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div aria-hidden className="pointer-events-none absolute h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/25 ring-2 ring-white/35" style={stick ? { left: stick.x, top: stick.y } : { left: "calc(84px + env(safe-area-inset-left))", bottom: "-2px", top: "auto", marginBottom: 40}}><span className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-white/75" style={{ transform: `translate(calc(-50% + ${stick?.dx ?? 0}px), calc(-50% + ${stick?.dy ?? 0}px))` }} /></div>
      <div className="pointer-events-none absolute bottom-[calc(18px+env(safe-area-inset-bottom))] right-[calc(14px+env(safe-area-inset-right))] flex flex-col items-end gap-3">
        {h.prompt ? <button {...tap((g) => g.act("enter"))} className={`${btn} pointer-events-auto h-[52px] gap-2 bg-[#d3f82b] px-5 text-[17px] font-extrabold text-[#0b0e0a]`}>{/^Read/.test(h.prompt) ? <BookOpen className="h-5 w-5" /> : /home/i.test(h.prompt) ? <House className="h-5 w-5" /> : h.mode === "foot" && !h.nearShip && !/^Go /.test(h.prompt) ? <Car className="h-5 w-5" /> : <DoorOpen className="h-5 w-5" />}{h.prompt}</button> : null}
        {(ship || space) && !h.race && !h.gate ? <div className="flex items-end gap-3">{radioBtn}{slowBtn}<button {...tap((g) => g.act("stunt"))} aria-label="Stunt: a loop, or a roll with the stick to the side" className={`${B} ${sm}`}><RotateCw className="h-6 w-6" /></button></div> : null}
        <div className="flex items-end gap-3">
          {foot && !h.shipHere ? <button {...tap((g) => g.act("call"))} aria-label="Call your ship" className={`${B} ${sm}`}><Radio className="h-6 w-6" /></button> : null}
          {foot ? <button {...tap((g) => g.act("power"))} aria-label={h.power.name} className={`${B} ${sm} relative overflow-hidden ${h.power.on > 0 ? "text-[#d3f82b]" : ""}`}><span aria-hidden className="absolute inset-x-0 bottom-0 bg-[#d3f82b]/45" style={{ height: `${(h.power.on || (h.power.ready < 1 ? h.power.ready : 0)) * 100}%` }} /><Brain className="relative h-6 w-6" /></button> : null}
          {ship || (foot && h.flying) || space ? <button {...hold("down")} aria-label="Sink" className={`${B} ${sm}`}><ArrowDown className="h-6 w-6" /></button> : null}
          {h.race && ship ? <button {...hold("up")} aria-label="Rise" className={`${B} ${sm}`}><ArrowUp className="h-6 w-6" /></button> : null}
          {h.mode === "car" || (h.race && ship) ? radioBtn : null}
          {ship && !h.race ? <button {...hold("beam")} aria-label="Hold for the beam" className={`${B} ${sm}`}><Zap className="h-6 w-6" /></button> : null}
          {h.mode === "car" || foot ? slowBtn : null}
          {space ? <button {...tap((g) => g.act("light"))} aria-label={h.light ? "Slow down" : "Light speed"} className={`${btn} pointer-events-auto h-[52px] gap-2 px-5 text-[16px] font-extrabold ${h.light ? "bg-white text-black" : "bg-[#d3f82b] text-[#0b0e0a]"}`}><ChevronsUp className="h-5 w-5" />{h.light ? "Stop" : "Light"}</button> : null}
        </div>
        <div className="flex items-end gap-3">
          {!foot && !h.race ? <button {...go} aria-pressed={boost} aria-label="Go faster" className={`${B} ${sm} ${boost ? "!bg-[#d3f82b] text-[#0b0e0a]" : ""}`}><ChevronsUp className="h-6 w-6" /></button> : null}
          {h.race ? <button onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); fast.current = true; const g = G(); if (g) g.held.run = true; }} onPointerUp={slow} onPointerCancel={slow} className={`${btn} pointer-events-auto h-[68px] w-[68px] bg-[#d3f82b] text-[14px] font-extrabold text-[#0b0e0a]`}>Boost</button> : null}
          {!space && !h.race ? <button {...hold("fire")} aria-label="Shoot" className={`${B} ${lg}`}><Crosshair className="h-7 w-7" /></button> : null}
          {h.race && ship ? null : <button {...hold("up")} aria-label={foot ? "Jump" : h.mode === "car" ? "Handbrake" : "Rise"} className={`${B} ${lg}`}>{h.mode === "car" ? <span className="text-[14px] font-extrabold">Drift</span> : <ArrowUp className="h-7 w-7" />}</button>}
        </div>
      </div>
    </div>
  );
}
