"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, BrainCircuit, LayoutGrid, LogIn, Pause, PenLine, Play, Settings, X } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { NAV_V2 } from "@/components/shell/nav";
import { createSheet } from "@/components/shell/compose-store";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { chooseOption, scrollerAt, textField, type TextField } from "./dom";
import { NeuroKeyboard } from "./NeuroKeyboard";
import { useNeuro } from "./store";
import { useCursor } from "./useCursor";

/**
 * Hands-free control of the whole site, for a cursor moved by a brain implant, eye gaze or a head mouse.
 *
 * There is no public way for a website to reach an implant such as Neuralink's. Its own app moves the cursor on the
 * person's computer, and a page sees an ordinary mouse. So this works from the cursor alone, and says so.
 */
export function NeuroLayer() {
  const s = useNeuro();
  const pathname = usePathname() || "/";
  const [paused, setPaused] = useState(false);
  const [menu, setMenu] = useState(false);
  const [select, setSelect] = useState<HTMLSelectElement | null>(null);
  const [field, setField] = useState<TextField | null>(null);
  const ring = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null);
  const active = s.on || s.setup;
  useCursor(active, { mode: s.mode, dwellMs: s.dwellMs, reach: s.setup ? 0 : s.reach, paused: paused && !s.setup, pick: setSelect }, ring, box, pathname);

  useEffect(() => { setMenu(false); setSelect(null); }, [pathname]);
  const shown = s.on && !s.setup;
  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute("data-neuro", shown);
    root.toggleAttribute("data-neuro-large", shown && s.large);
    return () => { root.removeAttribute("data-neuro"); root.removeAttribute("data-neuro-large"); };
  }, [shown, s.large]);

  useEffect(() => {
    if (!shown || !s.keyboard) { setField(null); return; }
    const sync = () => setTimeout(() => setField(textField(document.activeElement)), 0);
    sync();
    document.addEventListener("focusin", sync); document.addEventListener("focusout", sync);
    return () => { document.removeEventListener("focusin", sync); document.removeEventListener("focusout", sync); };
  }, [shown, s.keyboard]);
  useEffect(() => { document.documentElement.toggleAttribute("data-neuro-typing", !!field); }, [field]);

  // Browsers open the file chooser only for a real click. Say so instead of doing nothing.
  useEffect(() => {
    if (!shown) return;
    const onFile = (e: MouseEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type === "file" && !navigator.userActivation?.isActive) toast("Choosing a file needs one real click. Your browser doesn't allow it by holding still.");
    };
    // Hidden inputs may be detached from the page, so listen where the click starts.
    window.addEventListener("click", onFile, true);
    return () => window.removeEventListener("click", onFile, true);
  }, [shown]);

  if (!active) return null;
  return (
    <>
      {shown ? <Rail paused={paused} setPaused={setPaused} menuOpen={menu} openMenu={() => setMenu(true)} closeAll={() => { if (select) setSelect(null); else if (menu) setMenu(false); else return false; return true; }} /> : null}
      {shown && field?.isConnected && !menu && !select ? <NeuroKeyboard field={field} onHide={() => { field.blur(); setField(null); }} /> : null}
      {shown && menu ? <Menu onClose={() => setMenu(false)} /> : null}
      {select ? (
        <Sheet title={select.getAttribute("aria-label") || select.labels?.[0]?.textContent?.trim() || "Choose one"} onClose={() => setSelect(null)}>
          {[...select.options].filter((opt) => !opt.disabled).map((opt) => (
            <button key={opt.value} type="button" aria-pressed={opt.value === select.value} onClick={() => { chooseOption(select, opt.value); setSelect(null); }}
              className={`min-h-16 rounded-2xl border px-5 text-left text-[18px] font-bold ${opt.value === select.value ? "border-ab-accent bg-ab-accent text-ab-onaccent" : "border-ab-line bg-ab-surf text-ab-text hover:bg-ab-surf2"}`}>{opt.label}</button>
          ))}
        </Sheet>
      ) : null}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-[400] overflow-hidden">
        <div ref={box} className="absolute left-0 top-0 rounded-xl border-2 border-ab-ink opacity-0" />
        <div ref={ring} className="ab-neuro-halo absolute left-0 top-0 h-[52px] w-[52px] opacity-0"><div className="ab-neuro-ring h-full w-full rounded-full" /></div>
      </div>
    </>
  );
}

/** The strip along the right edge. Each control takes a fifth of the screen height, so it is hard to miss. */
function Rail({ paused, setPaused, menuOpen, openMenu, closeAll }: { paused: boolean; setPaused: (v: boolean) => void; menuOpen: boolean; openMenu: () => void; closeAll: () => boolean }) {
  const router = useRouter();
  const over = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const move = (e: PointerEvent) => { if (!(e.target as Element).closest?.("[data-neuro-rail]")) over.current = { x: e.clientX, y: e.clientY }; };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  const back = () => {
    if (closeAll()) return;
    // Anything open on the page closes first; otherwise the previous page.
    if (document.querySelector("[aria-modal=true],[role=menu],[role=listbox]")) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    else if (history.length > 1) router.back(); else router.push("/feed");
  };
  const cell = "flex w-full flex-1 flex-col items-center justify-center gap-1.5 border-b border-ab-line text-[13px] font-bold text-ab-text transition-colors last:border-0 hover:bg-ab-text/[0.08]";
  return (
    <nav data-neuro-ui data-neuro-rail aria-label="Hands-free controls" className="fixed inset-y-0 right-0 z-[300] flex w-[var(--neuro-rail)] flex-col border-l border-ab-line bg-ab-bg">
      <button type="button" onClick={menuOpen ? closeAll : openMenu} aria-expanded={menuOpen} className={cell}>{menuOpen ? <X className="h-7 w-7" aria-hidden /> : <LayoutGrid className="h-7 w-7" aria-hidden />}{menuOpen ? "Close" : "Menu"}</button>
      <button type="button" onClick={back} className={cell}><ArrowLeft className="h-7 w-7" aria-hidden />Back</button>
      <ScrollStrip dir={-1} over={over} className={cell}><ArrowUp className="h-7 w-7" aria-hidden />Up</ScrollStrip>
      <ScrollStrip dir={1} over={over} className={cell}><ArrowDown className="h-7 w-7" aria-hidden />Down</ScrollStrip>
      <button type="button" data-neuro-rest aria-pressed={paused} onClick={() => setPaused(!paused)} className={`${cell} ${paused ? "!bg-ab-accent !text-ab-onaccent" : ""}`}>{paused ? <Play className="h-7 w-7" aria-hidden /> : <Pause className="h-7 w-7" aria-hidden />}{paused ? "Resume" : "Rest"}</button>
    </nav>
  );
}

/** Scrolls for as long as the cursor is on it, gently at first. No click needed. */
function ScrollStrip({ dir, over, className, children }: { dir: 1 | -1; over: { current: { x: number; y: number } }; className: string; children: ReactNode }) {
  const raf = useRef(0);
  const stop = () => cancelAnimationFrame(raf.current);
  useEffect(() => stop, []);
  const start = () => {
    stop();
    const el = scrollerAt(over.current.x, over.current.y);
    const t0 = performance.now(); let last = t0, rest = 0;
    const step = (now: number) => {
      rest += dir * Math.min(1100, 260 + (now - t0) * 0.35) * ((now - last) / 1000);
      last = now;
      const whole = Math.trunc(rest); rest -= whole;
      if (whole) el.scrollBy({ top: whole, behavior: "instant" });
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };
  return (
    <button type="button" data-neuro-off aria-label={dir > 0 ? "Scroll down" : "Scroll up"} onPointerEnter={start} onPointerLeave={stop} onPointerCancel={stop}
      onClick={(e) => { if (e.detail === 0) scrollerAt(over.current.x, over.current.y).scrollBy({ top: dir * innerHeight * 0.7 }); }} className={className}>{children}</button>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close.current(); } };
    window.addEventListener("keydown", k, true);
    return () => { window.removeEventListener("keydown", k, true); prev?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div ref={ref} tabIndex={-1} data-neuro-ui role="dialog" aria-modal="true" aria-label={title} className="fixed inset-y-0 left-0 right-[var(--neuro-rail)] z-[295] overflow-y-auto bg-ab-bg p-4 outline-none md:p-8">
      <div className="mx-auto max-w-[1080px]">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-[28px] font-extrabold tracking-[-0.02em] text-ab-text">{title}</h2>
          <button type="button" onClick={onClose} className="flex h-14 items-center gap-2 rounded-full border border-ab-line2 px-6 text-[17px] font-bold text-ab-text hover:bg-ab-text/[0.08]"><X className="h-5 w-5" aria-hidden />Close</button>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
      </div>
    </div>
  );
}

function Menu({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, profile, isStaff } = useAuth();
  const go = (to: string) => { onClose(); if (to !== pathname) router.push(to); };
  const tile = "flex min-h-[112px] flex-col justify-between rounded-2xl border border-ab-line bg-ab-surf p-4 text-left text-[16px] md:text-[18px] font-bold leading-6 text-ab-text transition-colors hover:bg-ab-surf2";
  return (
    <Sheet title="Where to?" onClose={onClose}>
      {user ? <button type="button" onClick={() => { onClose(); createSheet.open(); }} className={`${tile} !border-ab-accent !bg-ab-accent !text-ab-onaccent`}><PenLine className="h-7 w-7" aria-hidden />Post</button>
        : <button type="button" onClick={() => go("/auth")} className={`${tile} !border-ab-accent !bg-ab-accent !text-ab-onaccent`}><LogIn className="h-7 w-7" aria-hidden />Sign in or join</button>}
      {NAV_V2.filter((n) => n.to !== "/more" && (!n.staff || isStaff) && (!n.member || !!user)).map((n) => (
        <button key={n.to} type="button" onClick={() => go(n.to === "/profile" && profile ? `/profile/${profile.handle}` : n.to)} className={tile}>
          {n.icon === "ali" ? <AliGlyph size={28} still /> : <n.icon className="h-7 w-7" strokeWidth={1.75} aria-hidden />}{n.label}
        </button>
      ))}
      <button type="button" onClick={() => go("/settings")} className={tile}><Settings className="h-7 w-7" strokeWidth={1.75} aria-hidden />Settings</button>
      <button type="button" onClick={() => go("/connect")} className={tile}><BrainCircuit className="h-7 w-7" strokeWidth={1.75} aria-hidden />Hands-free setup</button>
    </Sheet>
  );
}
