"use client";
// The player that follows you around the site: nothing at all until a session starts, then a small dock on every page
// and a full-screen player. The state lives in player.ts, so moving between pages never stops the sound.
import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { useListen } from "@/features/listen/player";
import { getPlayer, subscribePlayer } from "./player";

const Dock = dynamic(() => import("./SoundPlayer"), { ssr: false });
export function SoundDock() {
  const on = useSyncExternalStore(subscribePlayer, () => !!getPlayer().cur, () => false);
  const reading = useListen().status;
  // One dock at a time: a piece being read aloud has its own, and the paused music comes back when it stops.
  return on && reading !== "playing" && reading !== "loading" ? <Dock /> : null;
}
