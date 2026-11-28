"use client";
import { useEffect, useState } from "react";

export type Theme = "dark" | "light";
const KEY = "alienbook_theme";

export function readTheme(): Theme {
  try { return localStorage.getItem(KEY) === "light" ? "light" : "dark"; } catch { return "dark"; }
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, set] = useState<Theme>("dark");
  useEffect(() => { set(readTheme()); }, []);
  const apply = (t: Theme) => {
    set(t);
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem(KEY, t); } catch { /* private mode */ }
  };
  return [theme, apply];
}

// Inline, pre-hydration script: applies the saved theme before first paint (no flash).
export const THEME_BOOT = `try{var t=localStorage.getItem("${KEY}");document.documentElement.setAttribute("data-theme",t==="light"?"light":"dark")}catch(e){document.documentElement.setAttribute("data-theme","dark")}`;
