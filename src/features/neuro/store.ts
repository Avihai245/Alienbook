"use client";
import { useSyncExternalStore } from "react";
import { DEFAULT_AIM, DWELL_MAX, DWELL_MIN, type Aim, type NeuroMode } from "./calibrate";

// Hands-free settings live on this device only: they describe this person's cursor on this computer.
const KEY = "ab_neuro";
export type NeuroState = Aim & { on: boolean; mode: NeuroMode; keyboard: boolean; /** NeuroSetup is on screen (never stored). */ setup: boolean };
const DEFAULT: NeuroState = { ...DEFAULT_AIM, on: false, mode: "click", keyboard: true, setup: false };

let state = DEFAULT;
let loaded = false;
const listeners = new Set<() => void>();

function read(): NeuroState {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<NeuroState>;
    const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && v >= lo && v <= hi ? v : d);
    return {
      on: j.on === true, mode: j.mode === "dwell" ? "dwell" : "click", keyboard: j.keyboard !== false, large: j.large !== false, setup: false,
      reach: num(j.reach, 0, 60, DEFAULT.reach), dwellMs: num(j.dwellMs, DWELL_MIN, DWELL_MAX, DEFAULT.dwellMs),
    };
  } catch { return DEFAULT; }
}

export const neuro = {
  get: () => { if (!loaded && typeof window !== "undefined") { loaded = true; state = read(); } return state; },
  set: (patch: Partial<NeuroState>) => {
    state = { ...neuro.get(), ...patch };
    // JSON leaves undefined out, so `setup` is not stored.
    try { localStorage.setItem(KEY, JSON.stringify({ ...state, setup: undefined })); } catch { /* storage disabled: works until the tab closes */ }
    listeners.forEach((l) => l());
  },
};
const subscribe = (l: () => void) => {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { state = { ...read(), setup: state.setup }; l(); } };
  listeners.add(l); window.addEventListener("storage", onStorage);
  return () => { listeners.delete(l); window.removeEventListener("storage", onStorage); };
};
export const useNeuro = () => useSyncExternalStore(subscribe, neuro.get, () => DEFAULT);
