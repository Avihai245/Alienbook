"use client";
import { useEffect, useRef, type RefObject } from "react";
import { findTarget, press } from "./dom";
import type { NeuroMode } from "./calibrate";

type Opts = { mode: NeuroMode; dwellMs: number; reach: number; paused: boolean; pick: (s: HTMLSelectElement) => void };

/**
 * Presses controls for the cursor. Hold mode: resting on a control presses it when the ring closes. Click mode: a real
 * click that lands just beside a control goes to that control.
 *
 * Against accidental presses, after every press, scroll or page change the cursor must move before anything can be
 * pressed again, so content that appears under a resting cursor is never pressed.
 */
export function useCursor(active: boolean, opts: Opts, ring: RefObject<HTMLDivElement | null>, box: RefObject<HTMLDivElement | null>, pathname: string) {
  const o = useRef(opts); o.current = opts;
  const lock = useRef<() => void>(() => {});
  useEffect(() => { lock.current(); }, [pathname]);
  useEffect(() => {
    if (!active) return;
    let x = -1, y = -1, el: HTMLElement | null = null, since = 0, seen = 0, raf = 0, last = 0, repeats = 0;
    let held: { x: number; y: number; at: number } | null = null;
    const hide = () => { if (ring.current) ring.current.style.opacity = "0"; if (box.current) box.current.style.opacity = "0"; };
    const drop = () => { el = null; hide(); };
    lock.current = () => { held = { x, y, at: performance.now() }; drop(); };
    const move = (e: PointerEvent) => { if (e.pointerType === "touch") { x = -1; drop(); return; } x = e.clientX; y = e.clientY; };
    const leave = () => { x = -1; drop(); };
    // Our own controls stay put while the page moves behind them, so a hold on them goes on.
    const scrolled = () => { if (x < 0 || !document.elementFromPoint(x, y)?.closest("[data-neuro-ui]")) lock.current(); };
    const fire = (t: HTMLElement) => { const px = x, py = y; lock.current(); press(t, px, py, o.current.pick); };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 30) return;
      last = now;
      const { mode, dwellMs, reach, paused } = o.current;
      if (x < 0) return;
      let t = findTarget(x, y, reach);
      if (paused && !t?.closest("[data-neuro-rest]")) t = null;
      if (held) {
        const still = Math.hypot(x - held.x, y - held.y) < 10;
        // Resting on a key types it once more, for double letters, and then stops: nobody fills a field by pausing to
        // think. Delete goes on for as long as the cursor stays.
        const more = still ? t?.closest<HTMLElement>("[data-neuro-repeat]")?.dataset.neuroRepeat : undefined;
        if (still && (!more || (more === "once" && repeats > 0))) return;
        if (now - held.at < (more === "once" ? dwellMs : 400)) return;
        repeats = still ? repeats + 1 : 0;
        held = null;
      }
      if (t !== el) {
        // A brief slip off the control does not restart the hold.
        if (el?.isConnected && now - seen < 160) return;
        el = t; since = now;
      }
      seen = now;
      if (!el) { hide(); return; }
      const r = el.getBoundingClientRect();
      if (box.current) Object.assign(box.current.style, { opacity: "1", transform: `translate(${r.left - 4}px,${r.top - 4}px)`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
      if (mode !== "dwell") return;
      const p = Math.min(1, (now - since) / dwellMs);
      if (ring.current) { ring.current.style.opacity = "1"; ring.current.style.transform = `translate(${x - 26}px,${y - 26}px)`; ring.current.style.setProperty("--p", `${p * 360}deg`); }
      if (p >= 1) fire(el);
    };
    const click = (e: MouseEvent) => {
      // A real click: nothing should be pressed a second time by holding still afterwards.
      if (!e.isTrusted) return;
      if (e.detail === 0 || o.current.paused) return;
      lock.current();
      const at = e.target as Element;
      if (findTarget(e.clientX, e.clientY, 0) || at.closest?.("[data-neuro-off]") || getSelection()?.toString()) return;
      const near = findTarget(e.clientX, e.clientY, o.current.reach);
      if (near) { e.preventDefault(); e.stopPropagation(); press(near, e.clientX, e.clientY, o.current.pick); }
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("scroll", scrolled, { capture: true, passive: true });
    window.addEventListener("click", click, true);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf); lock.current = () => {};
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("scroll", scrolled, true);
      window.removeEventListener("click", click, true);
    };
  }, [active, ring, box]);
}
