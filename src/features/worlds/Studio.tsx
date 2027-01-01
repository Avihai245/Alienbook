"use client";
// The studio: time stands still and the camera is yours, or the last seconds play again from a better angle. What you make
// here goes to the phone, where you post it. Nothing is sent from here.
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Clapperboard, EyeOff, UserRound, X } from "lucide-react";
import type { Game } from "./engine/game";
import { Film, canFilm, pictureOf } from "./film";
import { FRAMES, LOOKS, css, type FrameKey } from "./looks";
import { GESTURES, type Gesture } from "./online";

const ring = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70", btn = `flex items-center justify-center rounded-full transition-transform active:scale-95 ${ring}`;
export type Kind = "photo" | "replay";
const CAMS = [["movie", "Movie"], ["drone", "Drone"], ["mine", "As I saw it"]] as const;

/** A row of choices, one of them on. */
function Row<T extends string | number | null>({ name, list, on, pick }: { name: string; list: readonly (readonly [T, string])[]; on: T; pick: (v: T) => void }) {
  return <div role="group" aria-label={name} className="mt-3"><p className="text-[14px] font-bold text-white/75">{name}</p><div className="ew-row mt-1.5 flex gap-1.5 overflow-x-auto landscape:flex-wrap">{list.map(([k, t]) => <button key={String(k)} aria-pressed={on === k} onClick={() => pick(k)} className={`${btn} h-10 shrink-0 whitespace-nowrap px-3.5 text-[14px] font-extrabold ${on === k ? "bg-white text-[#0b0e0a]" : "bg-white/12 hover:bg-white/20"}`}>{t}</button>)}</div></div>;
}

export function Studio({ game: g, canvas, first, place, low, onMade, onClose }: { game: Game; canvas: HTMLCanvasElement; first: Kind; place: string; low: boolean; onMade: (f: File, kind: Kind) => void; onClose: () => void }) {
  const foot = g.mode === "foot", films = canFilm() && g.canReplay;
  const [kind, setKind] = useState<Kind>(first === "replay" && films ? "replay" : "photo"), [frame, setFrame] = useState<FrameKey>("post"), [look, setLook] = useState("true"), [pose, setPose] = useState<Gesture | null>(null), [hide, setHide] = useState(false), [cam, setCam] = useState<(typeof CAMS)[number][0]>("movie"), [speed, setSpeed] = useState(1), [secs, setSecs] = useState(15), [left, setLeft] = useState<number | null>(null), [error, setError] = useState("");
  const film = useRef<Film | null>(null), fingers = useRef(new Map<number, { x: number; y: number }>()), made = useRef(onMade); made.current = onMade;
  const steps = (LOOKS.find((l) => l.key === look) ?? LOOKS[0]).steps, size = FRAMES.find((f) => f.key === (kind === "replay" ? "reel" : frame))!, k = low ? 2 / 3 : 1;
  const [tints] = useState(() => "filter" in CanvasRenderingContext2D.prototype);
  useEffect(() => { g.openStudio(kind); }, [g, kind]);
  useEffect(() => { g.shape({ w: Math.round(size.w * k), h: Math.round(size.h * k) }); }, [g, kind, size, k]);
  useEffect(() => { canvas.style.filter = css(steps); return () => { canvas.style.filter = ""; }; }, [canvas, steps]);
  useEffect(() => { const r = g.rig; if (!r) return; r.pose = pose; r.hide = hide; r.t = 0; }, [g, kind, pose, hide]);
  useEffect(() => { const r = g.rig; if (!r || kind !== "replay") return; r.cam = cam; r.speed = speed; r.from = Math.max(0, g.replay.secs - secs); r.t = 0; r.loop = true; }, [g, kind, cam, speed, secs]);
  useEffect(() => () => { const f = film.current; film.current = null; g.onDraw = null; void f?.stop(); g.closeStudio(); }, [g]);

  const shoot = async () => { try { const f = await pictureOf(g.still(size.w, size.h), steps, place); if (f) made.current(f, "photo"); else setError("The picture did not come out. Try again."); } catch { setError("The picture did not come out. Try again."); } };
  const cut = useCallback(async () => { const f = film.current; if (!f) return; film.current = null; g.onDraw = null; setLeft(null); if (g.rig) g.rig.loop = true; const file = await f.stop(); if (file && g.rig) made.current(file, "replay"); }, [g]);
  const record = () => {
    const r = g.rig; if (!r || film.current) return; setError(""); g.sound.wake(); const long = Math.min(15, (g.replay.secs - r.from) / r.speed); let shown = -1;
    try { const f = new Film(canvas, g.sound.tap(), () => place, low, css(steps)); film.current = f; r.t = 0; r.loop = false; g.onDraw = () => { f.frame(); const n = Math.ceil(long - f.secs); if (n !== shown) { shown = n; setLeft(Math.max(0, n)); } if (f.secs >= long) void cut(); }; } catch { film.current = null; setError("This browser cannot film the game."); }
  };
  const busy = left !== null;
  useEffect(() => { const kd = (e: KeyboardEvent) => { if (kind !== "photo" || e.metaKey || e.ctrlKey || e.altKey) return; const q = ({ KeyW: { zoom: 0.93 }, KeyS: { zoom: 1.07 }, KeyA: { side: -0.06 }, KeyD: { side: 0.06 }, ArrowLeft: { yaw: -0.07 }, ArrowRight: { yaw: 0.07 }, ArrowUp: { pitch: 0.05 }, ArrowDown: { pitch: -0.05 }, KeyR: { up: 0.06 }, KeyF: { up: -0.06 } } as Record<string, Parameters<Game["aimStudio"]>[0]>)[e.code]; if (q) { e.preventDefault(); g.aimStudio(q); } }; window.addEventListener("keydown", kd); return () => window.removeEventListener("keydown", kd); }, [g, kind]);
  const move = (e: React.PointerEvent) => {
    const m = fingers.current, was = m.get(e.pointerId); if (!was || kind !== "photo") return; const dx = e.clientX - was.x, dy = e.clientY - was.y, two = [...m.entries()].find(([id]) => id !== e.pointerId)?.[1];
    if (two) { const a = Math.hypot(was.x - two.x, was.y - two.y), b = Math.hypot(e.clientX - two.x, e.clientY - two.y); g.aimStudio({ zoom: a / Math.max(20, b), side: -dx * 0.0015, up: dy * 0.0015 }); } else if (e.buttons & 2) g.aimStudio({ side: -dx * 0.003, up: dy * 0.003 }); else g.aimStudio({ yaw: -dx * 0.006, pitch: dy * 0.005 });
    m.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const gone = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); };
  return <div role="dialog" aria-modal="true" aria-label="The studio" className="absolute inset-0 z-20">
    <div aria-hidden className={`absolute inset-0 ${kind === "photo" ? "cursor-grab active:cursor-grabbing" : ""}`} style={{ touchAction: "none" }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove={move} onPointerUp={gone} onPointerCancel={gone} onWheel={(e) => { if (kind === "photo") g.aimStudio({ zoom: Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022) }); }} />
    <div className="absolute inset-x-0 bottom-0 max-h-[46dvh] overflow-y-auto bg-[#101018] px-4 pb-[calc(14px+env(safe-area-inset-bottom))] pt-3 landscape:inset-y-0 landscape:left-auto landscape:right-0 landscape:max-h-none landscape:w-[340px] landscape:pt-4" style={{ touchAction: "pan-y" }}>
      <div className="flex items-center gap-2">{films ? <div role="group" aria-label="What to make" className="flex flex-1 gap-1 rounded-full bg-white/10 p-1">{([["photo", "Photo"], ["replay", "Replay"]] as const).map(([v, t]) => <button key={v} disabled={busy} aria-pressed={kind === v} onClick={() => setKind(v)} className={`${btn} h-10 flex-1 text-[15px] font-extrabold ${kind === v ? "bg-white text-[#0b0e0a]" : "hover:bg-white/15"}`}>{t}</button>)}</div> : <h2 className="flex-1 text-[22px] font-extrabold tracking-[-0.02em]">Photo</h2>}<button autoFocus onClick={onClose} aria-label="Close the studio" className={`${btn} h-11 w-11 shrink-0 bg-white/10 hover:bg-white/20`}><X className="h-5 w-5" /></button></div>
      {kind === "photo" ? <>
        <button onClick={() => void shoot()} className={`${btn} mt-3 h-12 w-full gap-2 bg-[#d3f82b] text-[17px] font-extrabold text-[#0b0e0a]`}><Camera aria-hidden className="h-5 w-5" />Take the picture</button>
        {foot ? <div className="mt-2.5 grid grid-cols-2 gap-2 text-[14px] font-extrabold"><button onClick={() => { setHide(false); g.selfieStudio(); }} className={`${btn} h-10 gap-2 bg-white/12 hover:bg-white/20`}><UserRound aria-hidden className="h-4 w-4" />Selfie</button><button aria-pressed={hide} onClick={() => setHide(!hide)} className={`${btn} h-10 gap-2 ${hide ? "bg-white text-[#0b0e0a]" : "bg-white/12 hover:bg-white/20"}`}><EyeOff aria-hidden className="h-4 w-4" />Without me</button></div> : null}
        <Row name="Shape" list={FRAMES.map((f) => [f.key, f.name] as const)} on={frame} pick={setFrame} />
        {foot && !hide ? <Row name="Pose" list={[[null, "As I was"] as const, ...GESTURES.map((x) => [x.key as Gesture, x.name] as const)]} on={pose} pick={setPose} /> : null}
        <Row name="Look" list={LOOKS.map((l) => [l.key, l.name] as const)} on={look} pick={setLook} />
        <p className="mt-3 text-[14px] leading-5 text-white/75"><span className="pointer-coarse:hidden">Drag to turn, scroll to get closer, drag with the right button to move.</span><span className="hidden pointer-coarse:inline">Drag to turn. Use two fingers to get closer and to move.</span></p>
      </> : <>
        <button onClick={() => (busy ? void cut() : record())} className={`${btn} mt-3 h-12 w-full gap-2 text-[17px] font-extrabold tabular-nums ${busy ? "bg-white text-[#0b0e0a]" : "bg-[#d3f82b] text-[#0b0e0a]"}`}>{busy ? <><span aria-hidden className="h-3 w-3 animate-pulse rounded-full bg-[#e0182c]" />Filming, {left}. Stop</> : <><Clapperboard aria-hidden className="h-5 w-5" />Make the film</>}</button>
        <fieldset disabled={busy} className={busy ? "opacity-50" : ""}>
          <Row name="Camera" list={CAMS} on={cam} pick={setCam} />
          <Row name="How much" list={[[15, `Last ${Math.round(Math.min(15, g.replay.secs))} seconds`], ...[[8, "Last 8"], [4, "Last 4"]].filter(([n]) => +n < g.replay.secs - 1) as [number, string][]] as [number, string][]} on={secs} pick={setSecs} />
          <Row name="Speed" list={[[1, "Normal"], [0.5, "Slow motion"]] as const} on={speed} pick={setSpeed} />
          {tints ? <Row name="Look" list={LOOKS.map((l) => [l.key, l.name] as const)} on={look} pick={setLook} /> : null}
        </fieldset>
      </>}
      {error ? <p role="alert" className="mt-3 text-[15px] font-semibold text-[#ff8a94]">{error}</p> : null}
    </div>
  </div>;
}
