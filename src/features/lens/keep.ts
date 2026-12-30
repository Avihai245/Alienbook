"use client";
// A shot survives the trip to sign-up and back (kept in this browser only), and can be handed to the reel editor.
import type { LensId } from "./lenses";
export type Shot = { blob: Blob; lens: LensId };
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open("ab-lens", 1); r.onupgradeneeded = () => r.result.createObjectStore("s"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try { const d = await db(); return await new Promise<T>((ok, no) => { const r = fn(d.transaction("s", mode).objectStore("s")); r.onsuccess = () => { ok(r.result); d.close(); }; r.onerror = () => no(r.error); }); }
  catch { return undefined; }   // private mode: the person can still save the file
}
const DAY = 864e5;
export const keepShot = (s: Shot) => run("readwrite", (o) => o.put({ ...s, at: Date.now() }, "shot"));
export async function takeKeptShot(): Promise<Shot | null> {
  const s = (await run("readonly", (o) => o.get("shot"))) as (Shot & { at: number }) | undefined;
  if (s) await run("readwrite", (o) => o.delete("shot"));
  return s && Date.now() - s.at < DAY ? s : null;
}
let hand: Shot | null = null;
export const handOver = (s: Shot) => { hand = s; };
export const takeHandedOver = () => { const b = hand; hand = null; return b; };
