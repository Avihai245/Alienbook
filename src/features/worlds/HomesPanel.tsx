"use client";
// Homes in real buildings: what you read at the door, and the list of the ones you hold and the ones close to you.
import NextLink from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Coins } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { Spinner } from "@/components/ui/Spinner";
import { toAppError } from "@/lib/errors";
import { WORLDS, type WorldKey } from "./data";
import { buyLot, collectRent, giveBack, keepWorld, lotView } from "./link";
import { PostIt } from "./Phone";
import { HOMES_MAX, type Lot, type LotView, type Owned } from "./online";
import type { Game } from "./engine/game";

const n = (v: number) => v.toLocaleString("en-US"), pill = "flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-[16px] font-extrabold transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70 disabled:opacity-50", lime = "bg-[#d3f82b] text-[#0b0e0a]", soft = "bg-white/12 hover:bg-white/20";
const Money = ({ v }: { v: number }) => <span className="inline-flex items-center gap-1 tabular-nums"><Coins aria-hidden className="h-[1em] w-[1em] text-[#d3f82b]" />{n(v)}</span>;

export function DoorPanel({ game, lot, signedIn, bought = 0, onBought, onOwned, onClose }: { /** Credits you bought. They pay for homes too, after the ones you earned. */ bought?: number; onBought?: (left: number) => void; game: Game; lot: Lot; signedIn: boolean; onOwned: (l: Owned[]) => void; onClose: () => void }) {
  const [v, setV] = useState<LotView | null>(null), [why, setWhy] = useState<string | null>(null), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), [fresh, setFresh] = useState<number | null>(null), [shot, setShot] = useState<Blob | null>(null), have = game.save.credits + bought;
  const load = useCallback(async () => { try { const q = await lotView(lot.id); if (q) setV(q); else setWhy("This building is not there any more."); } catch (e) { setWhy(toAppError(e).message); } }, [lot.id]);
  useEffect(() => { void load(); }, [load]);
  /** The server decides; the game and the sign follow. */
  const act = async (f: () => Promise<void>) => { setBusy(true); setWhy(null); try { await f(); await load(); } catch (e) { setWhy(toAppError(e).message); } setBusy(false); };
  const buy = () => act(async () => { await keepWorld(game.save); const r = await buyLot(lot.id); game.credit(-r.paid); if (r.bought !== undefined) onBought?.(r.bought); game.homeSet({ ...lot, taken: lot.taken + 1, mine: r.floor, top: lot.top ?? "You" }, r.homes); onOwned(r.homes); setFresh(r.floor); void game.photo().then(setShot); });
  const back = () => act(async () => { const r = await giveBack(lot.id); game.credit(r.paid, "You gave it back"); game.homeSet({ ...lot, taken: Math.max(0, (v?.taken ?? 1) - 1), mine: null, top: null }, r.homes); onOwned(r.homes); setSure(false); setFresh(null); });
  const free = v ? v.floors - v.taken : 0, here = game.save.lives?.lot === lot.id;
  return <div role="dialog" aria-modal="true" aria-labelledby="lot-name" className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-black/60 p-4" style={{ touchAction: "pan-y" }}><article className="ab-in my-auto w-full max-w-[560px] rounded-3xl bg-[#101018] p-6 ring-1 ring-white/15 sm:p-8">
    <h2 id="lot-name" className="text-[28px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[34px]">{fresh ? "This is your home now" : lot.name}</h2><p className="mt-1.5 text-[16px] font-semibold text-white/80">{fresh ? `Floor ${fresh}, ${lot.name}` : WORLDS[game.world as WorldKey]?.name}{v && !fresh ? `. ${v.floors} ${v.floors === 1 ? "floor" : "floors"}, ${free ? `${free} free` : "none free"}` : ""}</p>
    {why ? <p role="alert" className="mt-4 rounded-xl bg-[#ff4a5a]/20 px-4 py-3 text-[15px] font-bold">{why}</p> : null}
    {!v ? why ? null : <div className="mt-6"><Spinner label="Looking inside" /></div> : <>
      <dl className="mt-5 grid grid-cols-2 gap-4 text-[15px] text-white/75"><div><dt>{v.mine ? "Your floor" : "Price"}</dt><dd className="mt-0.5 text-[26px] font-extrabold text-white">{v.mine ?? <Money v={v.price} />}</dd></div><div><dt>Earns every day</dt><dd className="mt-0.5 text-[26px] font-extrabold text-white"><Money v={v.rent} /></dd></div></dl>
      <h3 className="mt-5 text-[17px] font-extrabold">{v.people.length ? "Who lives here" : "Nobody lives here yet"}</h3>{v.people.length ? <ul className="mt-1.5 max-h-[168px] overflow-y-auto">{v.people.map((p) => <li key={p.floor} className="flex items-center gap-3 py-1.5"><span className="h-9 w-9 shrink-0"><BeingAvatar being={{ handle: p.handle, display_name: p.name, avatar_url: p.avatar }} /></span><a href={`/profile/${p.handle}`} target="_blank" rel="noopener" className="min-w-0 flex-1 truncate text-[16px] font-bold hover:underline">{p.name}</a><span className="text-[14px] text-white/70">Floor {p.floor}</span></li>)}</ul> : <p className="mt-1 text-[15px] leading-[22px] text-white/80">You would be the first, with your name on the sign outside.</p>}
      {sure ? <div className="mt-5 rounded-2xl bg-black/40 p-4"><p className="text-[16px] font-bold">Give your home back for {n(v.back)} credits?</p><div className="mt-3 flex gap-2.5"><button disabled={busy} onClick={back} className={`${pill} bg-[#ff4a5a] text-white`}>Give it back</button><button onClick={() => setSure(false)} className={`${pill} ${soft}`}>Keep it</button></div></div>
        : <div className="mt-6 flex flex-wrap gap-2.5"><button autoFocus onClick={() => { onClose(); game.goUp({ ...lot, mine: v.mine }); }} className={`${pill} ${v.mine ? lime : soft} ${v.mine ? "" : "order-2"}`}>{v.mine ? "Go up to the roof" : "See the roof"}</button>{v.mine ? <>{here ? null : <button onClick={() => { game.liveIn(lot); setV({ ...v }); }} className={`${pill} ${soft}`}>Wake up here</button>}<button onClick={() => setSure(true)} className={`${pill} ${soft}`}>Give it back</button></> : !signedIn ? <NextLink replace href="/auth?next=/every-world" className={`${pill} ${lime}`}>Join to live here</NextLink> : free ? <button disabled={busy || have < v.price} onClick={buy} className={`${pill} ${lime}`}>{have < v.price ? `${n(v.price - have)} credits to go` : busy ? "One moment" : "Buy it"}</button> : null}<button onClick={onClose} className={`${pill} order-3 ${soft}`}>Back to the street</button></div>}
      {here ? <p className="mt-4 text-[15px] font-bold text-[#d3f82b]">You wake up here.</p> : null}
      {fresh ? <div className="mt-5 border-t border-white/15 pt-4"><PostIt soft shot={shot} first={`I live in ${lot.name} now, floor ${fresh}.`} alt={`The street outside ${lot.name}, in Every World`} path="/every-world" /></div> : null}
    </>}
  </article></div>;
}

export function HomesList({ game, signedIn, onOwned, onClose }: { game: Game; signedIn: boolean; onOwned: (l: Owned[]) => void; onClose: () => void }) {
  const [why, setWhy] = useState<string | null>(null), [busy, setBusy] = useState(false), [, again] = useState(0), l = game.owned, near = game.homes?.close(game.spot, 6, (q) => !q.mine && q.taken < q.floors) ?? [], waiting = l.reduce((t, h) => t + h.waiting, 0), here = game.world;
  const take = async () => { setBusy(true); setWhy(null); try { await keepWorld(game.save); const r = await collectRent(); if (r.paid) game.credit(r.paid, "Your homes earned"); game.owned = r.homes; onOwned(r.homes); again((x) => x + 1); } catch (e) { setWhy(toAppError(e).message); } setBusy(false); };
  const show = (x: number, z: number, label: string) => { game.goTo_({ x, z, label }); onClose(); };
  return <><h3 className="text-[22px] font-extrabold tracking-[-0.02em]">A home in a real building</h3><p className="mt-1.5 max-w-[60ch] text-[16px] leading-6 text-white/85">Las Vegas, New York and San Francisco have {n(1684)} buildings you can live in. One home is one floor, with your name at the door and a terrace on the roof. It earns credits every day, also when you are away, and holds three days of them. You can have {HOMES_MAX}.</p>
    {why ? <p role="alert" className="mt-4 rounded-xl bg-[#ff4a5a]/20 px-4 py-3 text-[15px] font-bold">{why}</p> : null}
    {l.length ? <><div className="mt-5 flex items-center gap-4 rounded-2xl bg-black/35 p-4"><p className="min-w-0 flex-1 text-[17px] font-extrabold"><Money v={waiting} /> waiting</p><button disabled={busy || !waiting} onClick={take} className={`${pill} ${lime}`}>Collect</button></div><ul className="mt-2">{l.map((h) => <li key={h.lot} className="flex items-center gap-3 border-b border-white/12 py-3"><span className="min-w-0 flex-1"><b className="block text-[16px] leading-5">{h.name}</b><span className="text-[14px] text-white/70">Floor {h.floor}, {WORLDS[h.world as WorldKey]?.name}. {n(h.rent)} credits a day{game.save.lives?.lot === h.lot ? ". You wake up here" : ""}</span></span>{h.world === here ? <button onClick={() => show(h.x, h.z, "Your home")} className={`${pill} !h-10 !px-4 !text-[14px] ${soft}`}>Show the way</button> : null}</li>)}</ul></> : null}
    {near.length ? <><h4 className="mt-6 text-[17px] font-extrabold">For sale near you</h4><ul className="mt-1">{near.map(({ l: q, d }) => <li key={q.id} className="flex items-center gap-3 border-b border-white/12 py-2.5"><span className="min-w-0 flex-1"><b className="block text-[16px] leading-5">{q.name}</b><span className="text-[14px] text-white/70">{n(q.price)} credits, {d > 950 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`} away{q.taken ? `, ${q.taken} ${q.taken === 1 ? "person lives" : "people live"} there` : ""}</span></span><button onClick={() => show(q.dx, q.dz, q.name)} className={`${pill} !h-10 !px-4 !text-[14px] ${soft}`}>Show the way</button></li>)}</ul></> : null}
    {signedIn ? null : <p className="mt-4 text-[15px] leading-6 text-white/80"><NextLink replace href="/auth?next=/every-world" className="font-bold text-[#d3f82b] underline">Join Alienbook</NextLink> to buy one.</p>}</>;
}
