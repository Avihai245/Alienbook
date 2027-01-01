"use client";
// Every World on the profile: who somebody is in the game, the tag the Federation gave them, and what they collected.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { WORLDS, WORLD_KEYS, beingOf, faceOf, readSave, type Save, type ShipKind } from "./data";
import { karmaName, shipOf } from "./economy";
import { craftOf } from "./cases";
import { editionOf } from "./estate";
import { EXHIBITS, seenKey } from "./evidence";
import { RANKS, WHY, rankOf } from "./federation";
import { worldCard } from "./link";

type Card = NonNullable<Awaited<ReturnType<typeof worldCard>>>;
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ab-accent";
const play = `inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-ab-accent px-4 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover ${ring}`;
const few = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function ProfileWorld({ handle, me }: { handle: string; me: boolean }) {
  const [card, setCard] = useState<Card | null | "off">("off");
  useEffect(() => { let on = true; setCard("off"); worldCard(handle).then((c) => on && setCard(c), () => {}); return () => { on = false; }; }, [handle]);
  if (card === "off") return null;
  if (!card) return me ? <section aria-label="Every World" className="mx-4 mt-3 flex items-center gap-3.5 rounded-2xl bg-ab-surf2 p-3.5 sm:mx-6"><img src={faceOf("grey")} alt="" width={480} height={640} className="h-14 w-14 shrink-0 rounded-xl object-cover object-[50%_18%]" /><p className="min-w-0 flex-1 text-[15px] leading-5 text-ab-text"><b className="block text-[16px]">A house and a car wait for you in Every World</b><span className="text-ab-muted">What you collect there shows here.</span></p><Link href="/every-world" className={play}>Play</Link></section> : null;
  return <Life card={card} save={readSave(JSON.stringify(card.save))} me={me} />;
}

function Life({ card, save, me }: { card: Card; save: Save; me: boolean }) {
  const b = beingOf(save.being), rank = RANKS[rankOf(save.duty)].name, why = save.pass ? WHY.find((w) => w.key === save.pass!.why)?.tag : null, face = faceOf(save.being, save.woman);
  // The ship somebody was born to fly first, then the ones they found or bought.
  const ships = [...new Set<ShipKind>([b.ship as ShipKind, ...save.ships])], editions = save.cars.flatMap((c) => editionOf(c.edition) ?? []), seen = EXHIBITS.filter((e) => save.found.includes(seenKey(e))).length, top = card.homes[0];
  const facts = [
    `${few(save.seen.length || 1, "world", "worlds")} of ${WORLD_KEYS.length} visited`,
    seen ? `${seen} of ${EXHIBITS.length} pieces of evidence seen` : null,
    few(save.cars.length, "car", "cars"),
    card.met ? `Met ${few(card.met, "member", "members")} there` : null,
  ].filter(Boolean);
  return <section aria-labelledby="pw" className="mx-4 mt-3 overflow-hidden rounded-2xl bg-ab-surf2 sm:mx-6">
    <div className="flex gap-4 p-3.5">
      <img src={face} alt={`${b.name}, as they look in the game`} width={480} height={640} className="h-[132px] w-[104px] shrink-0 rounded-xl object-cover object-[50%_12%] sm:h-[150px] sm:w-[124px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <h3 id="pw" className="text-[20px] font-extrabold leading-6 tracking-[-0.01em] text-ab-text">{b.name} in Every World</h3>
        <p className="-mt-2 text-[15px] leading-[21px] text-ab-muted">{save.pass ? <><span className="font-bold text-ab-text">{rank} of the Galactic Federation</span><span className="block">{why}, tag {save.pass.no}</span></> : "Not through the Federation gate yet"}{karmaName(save.karma) === "Unknown" ? null : <span className="block">{karmaName(save.karma)} karma in the game</span>}</p>
        <Link href="/every-world" className={`${play} mt-auto w-fit`}><Play aria-hidden className="h-4 w-4" fill="currentColor" strokeWidth={0} />{me ? "Keep playing" : "Play too"}</Link>
      </div>
    </div>
    <ul aria-label="Ships" className="flex gap-2.5 overflow-x-auto overscroll-x-contain px-3.5 pb-1">{ships.map((k) => { const c = craftOf(k); return <li key={k} className="w-[148px] shrink-0"><img src={`/games/worlds/ships/${k}.webp`} alt="" loading="lazy" width={640} height={360} className="aspect-video w-full rounded-xl object-cover" /><p className="mt-1.5 truncate text-[14px] font-bold leading-[18px] text-ab-text">{shipOf(k).name}</p><p className="truncate text-[13px] leading-[18px] text-ab-muted">{c ? `${c.case}, ${c.year}` : "From Every World"}</p></li>; })}</ul>
    {editions.length ? <ul aria-label="Limited edition cars" className="flex flex-wrap gap-x-4 gap-y-1.5 px-3.5 pt-3">{editions.map((e) => <li key={e.key} className="flex items-center gap-2 text-[14px] font-bold text-ab-text"><span aria-hidden className="h-5 w-5 rounded-full ring-1 ring-ab-line2" style={{ background: `linear-gradient(135deg, ${e.paint} 50%, ${e.second} 50%)` }} />{e.name} car</li>)}</ul> : null}
    <p className="px-3.5 pb-3.5 pt-3 text-[14px] leading-5 text-ab-muted">{top ? <span className="block text-ab-text">Lives on floor {top.floor} at {top.name}, {WORLDS[top.world]?.name ?? "far away"}{card.homes.length > 1 ? `, and has ${few(card.homes.length - 1, "more home", "more homes")}` : ""}</span> : null}{facts.join(", ")}{card.hidden ? <span className="mt-1 block font-bold text-ab-text">Only you see this, because you play alone.</span> : null}</p>
  </section>;
}
