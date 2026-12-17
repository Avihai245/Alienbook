"use client";
import { useEffect, useState } from "react";

export type Theme = "dark" | "light";
const KEY = "alienbook_theme";

export function readTheme(): Theme {
  try { return localStorage.getItem(KEY) === "light" ? "light" : "dark"; } catch { return "dark"; }
}

const EVT = "ab:theme";

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, set] = useState<Theme>("dark");
  useEffect(() => {
    set(readTheme());
    // Every toggle (rail, drawer, auth page, Settings → Display) stays in sync, across tabs too.
    const onChange = (e: Event) => set((e as CustomEvent<Theme>).detail);
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) { const t = e.newValue === "light" ? "light" : "dark"; document.documentElement.setAttribute("data-theme", t); set(t); } };
    window.addEventListener(EVT, onChange);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(EVT, onChange); window.removeEventListener("storage", onStorage); };
  }, []);
  const apply = (t: Theme) => {
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem(KEY, t); } catch { /* private mode */ }
    window.dispatchEvent(new CustomEvent(EVT, { detail: t }));
  };
  return [theme, apply];
}

// Inline, pre-hydration script: applies the saved theme before first paint (no flash).
export const THEME_BOOT = `try{if(localStorage.getItem("alienbook-auth"))document.documentElement.setAttribute("data-auth","1")}catch(e){}try{var t=localStorage.getItem("${KEY}");document.documentElement.setAttribute("data-theme",t==="light"?"light":"dark")}catch(e){document.documentElement.setAttribute("data-theme","dark")}`;
