"use client";
// Today's Signal for whoever is here. Progress lives on the device, so a guest can play; a member's finished result is
// also saved to the account, and a result finished elsewhere (or before signing up) is picked up.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/features/auth/AuthProvider";
import { recordSignal } from "@/features/learn/learning";
import type { Profile } from "@/lib/types";
import { dayISO, finished, isRows, today } from "./signal";

export type Friend = { being: Profile; tries: number; solved: boolean };
type Board = { day: string; me: string | null; solved: number; friends: Friend[] };
type Kept = { day: number; rows: string; streak: number; last: number };
const KEY = "ab_signal";
function kept(): Kept { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null; if (v && typeof v.day === "number") return { day: v.day, rows: isRows(v.rows) ? v.rows : "", streak: Number(v.streak) || 0, last: Number(v.last) || 0 }; } catch { /* private mode */ } return { day: 0, rows: "", streak: 0, last: 0 }; }
const keep = (k: Kept) => { try { localStorage.setItem(KEY, JSON.stringify(k)); } catch { /* lasts for this visit */ } };

export function useSignal() {
  const { user, loading } = useAuth(), uid = user?.id;
  const [day, setDay] = useState<number | null>(null), [rows, setRows] = useState(""), [local, setLocal] = useState(0);
  const [board, setBoard] = useState<Board | null>(null), [ready, setReady] = useState(false);

  // The day turns over while the page is open, or while the phone slept.
  useEffect(() => {
    const sync = () => setDay((d) => (d === today() ? d : today()));
    sync(); const t = setInterval(sync, 30_000); document.addEventListener("visibilitychange", sync);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", sync); };
  }, []);

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc("signal_today");
    return error ? null : (data as Board);
  }, []);
  useEffect(() => {
    if (day == null || loading) return;
    let on = true; setReady(false);
    const k = kept(), mine = k.day === day ? k.rows : "";
    setRows(mine); setLocal(k.last >= day - 1 ? k.streak : 0);
    void load().then(async (b) => {
      if (b?.day !== dayISO(day)) b = null;      // the server is on another day: play on, the next load agrees
      if (b && uid && !b.me && finished(mine)) { await recordSignal(dayISO(day), mine).catch(() => undefined); b = await load(); }
      if (!on) return;
      setBoard(b);
      if (b?.me && isRows(b.me)) setRows(b.me);
    }).catch(() => undefined).finally(() => { if (on) setReady(true); });
    return () => { on = false; };
  }, [day, uid, loading, load]);

  /** Adds one try. Returns once it is kept on the device; the account follows. */
  const add = (row: string) => {
    if (day == null) return;
    const next = rows ? `${rows},${row}` : row, k = kept(), done = finished(next);
    const streak = !done || k.last === day ? k.streak : k.last === day - 1 ? k.streak + 1 : 1;
    keep({ day, rows: next, streak, last: done ? day : k.last });
    setRows(next); if (done) setLocal(streak);
    if (done && uid) void recordSignal(dayISO(day), next).then(load).then((b) => b && setBoard(b)).catch(() => undefined);
    else if (done) void load().then((b) => b && setBoard(b)).catch(() => undefined);
  };
  return { day, rows, add, board, ready, guestStreak: local };
}
