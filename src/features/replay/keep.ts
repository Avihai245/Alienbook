"use client";
// A film waits in this browser while its maker signs up, and is there when they come back.
import type { Round } from "./round";
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open("ab-replay", 1); r.onupgradeneeded = () => r.result.createObjectStore("s"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try { const d = await db(); return await new Promise<T>((ok, no) => { const r = fn(d.transaction("s", mode).objectStore("s")); r.onsuccess = () => { ok(r.result); d.close(); }; r.onerror = () => no(r.error); }); }
  catch { return undefined; }   // private mode: the film can still be saved as a file
}
export const keepRound = (r: Round) => run("readwrite", (s) => s.put({ ...r, at: Date.now() }, "round"));
export async function takeKeptRound(): Promise<Round | null> {
  const r = (await run("readonly", (s) => s.get("round"))) as (Round & { at: number }) | undefined;
  return r && Date.now() - r.at < 864e5 ? r : null;
}
export const dropKeptRound = () => run("readwrite", (s) => s.delete("round"));
