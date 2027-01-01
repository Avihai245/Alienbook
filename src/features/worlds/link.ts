"use client";
// The line to the others: the server says which room you are in and who is there, and inside it everybody tells where they are.
// Nothing is kept, nothing but a place, a gesture or a race is sent, and a name always comes from the server, never from a player.
import type { RealtimeChannel } from "@supabase/supabase-js";
import { rpc } from "@/features/extras/shared/api";
import { supabase } from "@/lib/supabase/client";
import { openCredits } from "@/features/membership/api";
import { readWear, type Pack, type Shop, type Wear } from "./shop";
import type { BeingKey, Save, WorldKey } from "./data";
import { gestureOf, lotOf, raceWord, unpack, pack, type Gesture, type Life, type Lot, type LotRow, type LotView, type Owned, type Person, type RaceWord, type Room, type Where } from "./online";
import { readWeek, type HoodKey } from "./turf";

export const worldLife = () => rpc<Life>("world_life");
export const keepWorld = (s: Save) => rpc<{ credits: number }>("world_keep", { _save: s });
export const lotsOf = async (w: WorldKey): Promise<Lot[]> => (await rpc<LotRow[]>("world_lots", { _world: w })).map(lotOf);
export const lotView = (id: number) => rpc<LotView | null>("world_lot", { _lot: id });
export const buyLot = (id: number) => rpc<{ floor: number; paid: number; /** What is left of the credits you bought. Only with the shop. */ bought?: number; homes: Owned[] }>("world_buy", { _lot: id });
export const giveBack = (id: number) => rpc<{ paid: number; homes: Owned[] }>("world_give_back", { _lot: id });
export const collectRent = () => rpc<{ paid: number; homes: Owned[] }>("world_collect");
/** What a profile shows of a life in the game. Null when there is none, or it is not for you to see. */
export const worldCard = (handle: string) => rpc<{ hidden: boolean; save: unknown; met: number; homes: { world: WorldKey; name: string; floor: number }[] } | null>("world_card", { _handle: handle });
/** How many members are in every world now. */
export const worldNow = () => rpc<Partial<Record<WorldKey, number>>>("world_now");
export type Said = { id: string; text: string; at: string; handle: string; name: string; avatar: string | null; replies: number };
export const talkAbout = (link: string) => rpc<{ count: number; posts: Said[] }>("world_talk", { _link: link });
/** The week of everybody. Null when the server does not know it. */
export const worldWeek = async () => readWeek(await rpc<unknown>("world_week"));
export const pushWeek = async (b: BeingKey, p: Partial<Record<HoodKey, number>>) => readWeek(await rpc<unknown>("world_push", { _being: b, _points: p }));
export const meet = (tag: string) => rpc<boolean>("world_meet", { _tag: tag });

export type Heard = { at: (p: Person, w: Where) => void; did: (p: Person, g: Gesture) => void; race: (p: Person, w: RaceWord) => void; people: (l: Person[]) => void };
const BEAT = 25_000;
// A room is left before the next one is joined.
let closing: Promise<unknown> = Promise.resolve();

export class Link {
  tag = ""; private people = new Map<string, Person>(); private ch: RealtimeChannel | null = null; private topic = ""; private on = false; private over = false; private timer: ReturnType<typeof setInterval>; private asked = 0;
  constructor(private world: WorldKey, private being: BeingKey, private heard: Heard) { this.timer = setInterval(() => void this.enter(), BEAT); void closing.then(() => this.enter()); }
  /** True when somebody is there to hear you. */
  get open() { return this.on && this.people.size > 0; }
  private async enter() {
    if (this.over || (document.visibilityState === "hidden" && this.on)) return; this.asked = Date.now(); let r: Room;
    try { r = await rpc<Room>("world_enter", { _world: this.world, _being: this.being }); } catch { return; } if (this.over) return;
    this.tag = r.tag; this.people = new Map(r.people.map((p) => [p.tag, p])); this.heard.people(r.people); if (r.topic !== this.topic) { this.topic = r.topic; await this.join(); }
  }
  private async join() {
    const sb = supabase(), old = this.ch, topic = this.topic; this.ch = null; this.on = false; if (old) await sb.removeChannel(old).catch(() => {}); await sb.realtime.setAuth().catch(() => {}); if (this.over || topic !== this.topic) return;
    const ch = (this.ch = sb.channel(topic, { config: { private: true, broadcast: { self: false } } }));
    const from = (payload: unknown, f: (p: Person, v: unknown) => void) => { const { t, d } = (payload ?? {}) as { t?: unknown; d?: unknown }; if (typeof t !== "string") return; const p = this.people.get(t); if (p) f(p, d); else if (Date.now() - this.asked > 2500) void this.enter(); };
    ch.on("broadcast", { event: "at" }, ({ payload }) => from(payload, (p, v) => { const w = unpack(v); if (w) this.heard.at(p, w); }))
      .on("broadcast", { event: "do" }, ({ payload }) => from(payload, (p, v) => { const g = gestureOf(v); if (g) this.heard.did(p, g); }))
      .on("broadcast", { event: "race" }, ({ payload }) => from(payload, (p, v) => { const w = raceWord(v); if (w) this.heard.race(p, w); }))
      .subscribe((s) => { if (this.ch === ch) this.on = s === "SUBSCRIBED"; });
  }
  private send(event: string, d: unknown) { if (this.on && this.ch) void this.ch.send({ type: "broadcast", event, payload: { t: this.tag, d } }); }
  at(w: Where) { this.send("at", pack(w)); }
  gesture(g: Gesture) { this.send("do", g); }
  race(w: RaceWord) { this.send("race", [w.do, w.to, w.track, w.time]); }
  close() { if (this.over) return; this.over = true; clearInterval(this.timer); const ch = this.ch; this.ch = null; closing = Promise.all([closing, ch ? supabase().removeChannel(ch).catch(() => {}) : null, rpc("world_leave").catch(() => {})]); }
}

// ——— the shop. The server knows the prices, what is yours, and every credit that was paid for. ———
export const shopNow = async (): Promise<Shop> => { const d = await rpc<Shop>("world_shop"); return { ...d, wear: readWear(d.wear) }; };
export const getItem = (key: string) => rpc<{ paid: number; bought: number }>("world_get", { _item: key });
export const putOn = async (w: Wear): Promise<Wear> => readWear(await rpc<unknown>("world_wear", { _wear: w }));
export const monthCredits = () => rpc<{ credits: number; bought: number }>("world_month");
/** Leaves for Stripe's page. */
export async function payForPack(p: Pack, bought: number) { try { sessionStorage.setItem("ab_world_bought", String(bought)); } catch { /* private mode */ } await openCredits(p.key); }
