"use client";
import { Moon, Sun, Check } from "lucide-react";
import { useTheme, type Theme } from "@/features/auth/theme";
import { ScreenHeader } from "@/features/discovery/ui";
import { Help, SectionTitle } from "./ui";

const OPTIONS: { key: Theme; label: string; sub: string; icon: typeof Moon; bg: string; fg: string; line: string }[] = [
  { key: "dark", label: "Black", sub: "Pure black background, easy on OLED screens at night", icon: Moon, bg: "#000000", fg: "#f5f5f5", line: "#262628" },
  { key: "light", label: "White", sub: "Warm paper background for daylight reading", icon: Sun, bg: "#f5f2ea", fg: "#27243a", line: "#e6e0d2" },
];

/** /settings/display — the Black / White feed theme (stored on this device). Works signed out too. */
export function DisplaySettings() {
  const [theme, setTheme] = useTheme();
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Display" sub="Settings" back />
      <div className="max-w-[720px] pb-16">
        <SectionTitle first>Theme</SectionTitle>
        <Help>Saved on this device. The theme switch in the side menu changes the same setting.</Help>
        <div role="radiogroup" aria-label="Theme" className="grid gap-3 px-4 pt-2 sm:grid-cols-2">
          {OPTIONS.map((o) => {
            const on = theme === o.key;
            return (
              <button key={o.key} role="radio" aria-checked={on} onClick={() => setTheme(o.key)}
                className={`rounded-2xl border-2 p-3 text-left transition-colors ${on ? "border-ab-accent" : "border-ab-line hover:border-ab-line2"}`}>
                <span className="block overflow-hidden rounded-xl border" style={{ background: o.bg, borderColor: o.line }} aria-hidden>
                  <span className="flex items-center gap-2 border-b px-3 py-2" style={{ borderColor: o.line }}>
                    <span className="h-6 w-6 rounded-full" style={{ background: "#d3f82b" }} />
                    <span className="h-2.5 w-20 rounded" style={{ background: o.fg, opacity: 0.85 }} />
                  </span>
                  <span className="block space-y-1.5 px-3 py-3"><span className="block h-2 w-full rounded" style={{ background: o.fg, opacity: 0.5 }} /><span className="block h-2 w-4/5 rounded" style={{ background: o.fg, opacity: 0.5 }} /></span>
                </span>
                <span className="mt-3 flex items-center gap-2 text-[15px] font-bold text-ab-text"><o.icon className="h-4 w-4" />{o.label}{on ? <Check className="ml-auto h-5 w-5 text-ab-ink" /> : null}</span>
                <span className="mt-0.5 block text-[13px] text-ab-muted">{o.sub}</span>
              </button>
            );
          })}
        </div>
      </div>
    </main>
  );
}
