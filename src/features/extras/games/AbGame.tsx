"use client";
import { useEffect, useRef } from "react";
import { installArcade } from "./engine/ab-arcade";
import { installBrain } from "./engine/ab-brain";
import { installInner } from "./engine/ab-inner";
import { installGameElements } from "./engine/ab-games";

type GameEl = HTMLElement & { start?: () => void };

function install() {
  installArcade();   // window.ABG (44 games)
  installBrain();    // +8 brain games into ABG
  installInner();    // +6 perception games into ABG
  installGameElements(); // <ab-game> and <ab-cover> custom elements
}

/**
 * The design's <ab-game> canvas element. `demo` plays itself (bot) for cards and the hero. `bare` leaves the score and
 * the start and end text off the canvas, for pages that draw their own.
 * Fires onScore while playing and onOver with the final score.
 */
export function AbGame({ game, demo, bare, label, onScore, onOver, onReady }: {
  game: string; demo?: boolean; bare?: boolean; label?: string;
  onScore?: (score: number) => void; onOver?: (score: number) => void; onReady?: (api: { restart: () => void }) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const cb = useRef({ onScore, onOver, onReady });
  cb.current = { onScore, onOver, onReady };

  useEffect(() => {
    install();
    const el = document.createElement("ab-game") as GameEl;
    if (demo) el.setAttribute("demo", "");
    if (bare) el.setAttribute("bare", "");
    el.setAttribute("game", game);
    const s = (e: Event) => cb.current.onScore?.((e as CustomEvent<{ score: number }>).detail.score);
    const o = (e: Event) => cb.current.onOver?.((e as CustomEvent<{ score: number }>).detail.score);
    el.addEventListener("score", s);
    el.addEventListener("gameover", o);
    host.current?.appendChild(el);
    if (!demo) {
      const cv = el.querySelector("canvas");
      cv?.setAttribute("aria-label", `${label ?? game}${bare ? "" : ": press Space or tap to start"}`);
      cv?.setAttribute("role", "img");
    }
    cb.current.onReady?.({ restart: () => el.start?.() });
    return () => { el.removeEventListener("score", s); el.removeEventListener("gameover", o); el.remove(); };
  }, [game, demo, bare, label]);

  return <div ref={host} className="h-full w-full" aria-hidden={demo ? true : undefined} />;
}

/** The design's animated <ab-cover> art for Match / Trivia / Pulse. */
export function AbCover({ game }: { game: "match" | "trivia" | "pulse" }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    install();
    const el = document.createElement("ab-cover");
    el.setAttribute("game", game);
    host.current?.appendChild(el);
    return () => el.remove();
  }, [game]);
  return <div ref={host} aria-hidden className="absolute inset-0" />;
}
