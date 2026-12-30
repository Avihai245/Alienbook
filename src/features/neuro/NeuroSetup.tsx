"use client";
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { AlienbookLogo } from "@/components/brand/AlienbookLogo";
import { recommend, stepDwell, type AimSample, type NeuroMode } from "./calibrate";
import { neuro, useNeuro } from "./store";

const SPOTS = [[50, 42], [16, 22], [84, 74], [82, 20], [18, 76], [50, 80]];
const HOLD = 800;
const big = "flex min-h-16 items-center justify-center rounded-2xl px-8 text-[19px] font-bold transition-colors";
const primary = `${big} bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover`;
const plain = `${big} border border-ab-line2 text-ab-text hover:bg-ab-text/[0.08]`;

/**
 * Connects someone who moves the cursor with a brain implant, eye gaze or a head mouse. One gesture on the first screen
 * tells us both things we need: that the cursor arrives, and whether the person can click or only hold still.
 * Until then holding still works as a click, so the setup itself never needs a click.
 */
export function NeuroSetup({ onDone }: { onDone: () => void }) {
  const s = useNeuro();
  const [step, setStep] = useState<"cursor" | "aim" | "ready">("cursor");
  const [seen, setSeen] = useState<"none" | "cursor" | "touch">("none");
  const keep = useRef<() => void>(() => {});
  useEffect(() => {
    // Leaving half-way keeps the settings the person already had.
    const { on, mode, dwellMs, reach, large, keyboard } = neuro.get();
    let kept = false;
    keep.current = () => { kept = true; };
    neuro.set({ setup: true, mode: "dwell", dwellMs: 1800 });
    return () => neuro.set(kept ? { setup: false } : { setup: false, on, mode, dwellMs, reach, large, keyboard });
  }, []);
  useEffect(() => {
    const move = (e: PointerEvent) => setSeen((v) => (e.pointerType !== "touch" ? "cursor" : v === "none" ? "touch" : v));
    window.addEventListener("pointermove", move, { passive: true }); window.addEventListener("pointerdown", move, { passive: true });
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerdown", move); };
  }, []);

  // A press made by holding still is dispatched by us, so it is not "trusted"; a click from the device is.
  const connect = (e: ReactMouseEvent) => { neuro.set({ mode: e.nativeEvent.isTrusted ? "click" : "dwell", dwellMs: 1200 }); setStep("aim"); };
  const finishAim = (samples: AimSample[]) => { neuro.set(samples.length ? recommend(samples) : {}); setStep("ready"); };
  const enter = () => { keep.current(); neuro.set({ on: true }); onDone(); };
  const leaveOff = () => { keep.current(); neuro.set({ on: false }); onDone(); };
  const setMode = (mode: NeuroMode) => neuro.set({ mode });

  return (
    <main className="fixed inset-0 z-[250] overflow-y-auto bg-ab-bg text-ab-text">
      {step !== "ready" ? <Field /> : null}
      <div className="relative flex min-h-full flex-col px-5 py-5 md:px-10">
        <header className="flex items-center justify-between gap-4">
          <AlienbookLogo size={34} />
          <button type="button" onClick={step === "ready" ? leaveOff : onDone} className="min-h-14 rounded-full px-6 text-[17px] font-bold text-ab-text2 hover:bg-ab-text/[0.08]">{step === "ready" ? "Leave it off" : "Skip"}</button>
        </header>

        {step === "cursor" ? (
          <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col items-center justify-center py-6 text-center">
            <h1 className="text-[clamp(32px,5vw,52px)] font-extrabold leading-[1.05] tracking-[-0.035em]">Bring your cursor here</h1>
            <p className="mt-3 max-w-[46ch] text-[18px] leading-7 text-ab-text2">Click the circle. If you can&apos;t click, hold the cursor still on it.</p>
            <button type="button" onClick={connect} className="mt-8 flex h-[220px] w-[220px] shrink-0 items-center justify-center rounded-full border-2 border-ab-ink bg-ab-bg text-[22px] font-extrabold text-ab-text transition-colors hover:bg-ab-accent hover:text-ab-onaccent">{seen === "none" ? "Here" : "Click or hold"}</button>
            <p role="status" className="mt-6 text-[17px] font-bold text-ab-ink">{seen === "none" ? "Waiting for your cursor" : seen === "cursor" ? "Your cursor is here" : "That was a touch. Use the device you control with your cursor."}</p>
            <p className="mt-6 max-w-[62ch] bg-ab-bg text-[15px] leading-6 text-ab-muted">With an implant such as Neuralink&apos;s, turn on cursor control in its own app first. The same works for eye gaze and head mice. Alienbook only follows the cursor: it doesn&apos;t connect to the implant and never receives brain signals.</p>
          </div>
        ) : null}

        {step === "aim" ? <Aim mode={s.mode} onDone={finishAim} /> : null}

        {step === "ready" ? (
          <div className="mx-auto w-full max-w-[720px] flex-1 py-8">
            <h1 className="text-[clamp(32px,5vw,52px)] font-extrabold leading-[1.05] tracking-[-0.035em]">Set to your cursor</h1>
            <p className="mt-3 text-[18px] leading-7 text-ab-text2">Change anything that doesn&apos;t feel right. It is saved on this device only.</p>
            <div className="mt-6 divide-y divide-ab-line border-y border-ab-line">
              <Row label="Pressing" sub={s.mode === "dwell" ? "Hold the cursor still on something to press it" : "Click. A near miss still counts"}>
                <Choice on={s.mode === "click"} onClick={() => setMode("click")}>Click</Choice><Choice on={s.mode === "dwell"} onClick={() => setMode("dwell")}>Hold still</Choice>
              </Row>
              {s.mode === "dwell" ? (
                <Row label="How long to hold" sub={`${(s.dwellMs / 1000).toFixed(1)} seconds`}>
                  <button type="button" aria-label="Shorter hold" onClick={() => neuro.set({ dwellMs: stepDwell(s.dwellMs, -1) })} className={plain}><Minus className="h-6 w-6" aria-hidden /></button>
                  <button type="button" aria-label="Longer hold" onClick={() => neuro.set({ dwellMs: stepDwell(s.dwellMs, 1) })} className={plain}><Plus className="h-6 w-6" aria-hidden /></button>
                </Row>
              ) : null}
              <Row label="Size of controls"><Choice on={!s.large} onClick={() => neuro.set({ large: false })}>Normal</Choice><Choice on={s.large} onClick={() => neuro.set({ large: true })}>Larger</Choice></Row>
              <Row label="On-screen keyboard" sub="Turn off if you already have your own"><Choice on={s.keyboard} onClick={() => neuro.set({ keyboard: true })}>On</Choice><Choice on={!s.keyboard} onClick={() => neuro.set({ keyboard: false })}>Off</Choice></Row>
            </div>
            <p className="mt-5 text-[15px] leading-6 text-ab-muted">A strip on the right edge is always there: menu, back, scroll, and Rest, which stops all pressing while you read.{s.mode === "dwell" ? " Browsers want one real click before they play sound or open your files; holding still can't replace it." : ""}</p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={enter} className={`${primary} sm:flex-1`}>Turn on and continue</button>
              <button type="button" onClick={() => setStep("aim")} className={plain}>Test again</button>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}

function Row({ label, sub, children }: { label: string; sub?: string; children: React.ReactNode }) {
  return <div role="group" aria-label={label} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-[200px] flex-1"><p className="text-[19px] font-bold">{label}</p>{sub ? <p className="text-[15px] leading-5 text-ab-muted">{sub}</p> : null}</div><div className="flex gap-3">{children}</div></div>;
}
function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={on ? `${big} border border-ab-text bg-ab-text text-ab-bg` : plain}>{children}</button>;
}

/** Six targets, one at a time. A target that is missed grows, so nobody gets stuck. */
function Aim({ mode, onDone }: { mode: NeuroMode; onDone: (s: AimSample[]) => void }) {
  const [i, setI] = useState(0);
  const [misses, setMisses] = useState(0);
  const samples = useRef<AimSample[]>([]);
  const area = useRef<HTMLDivElement>(null), dot = useRef<HTMLDivElement>(null);
  const done = useRef(onDone); done.current = onDone;
  const size = 96 + Math.min(misses, 6) * 24;
  useEffect(() => {
    const el = dot.current!; const zone = area.current!;
    const off = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); };
    const inside = (d: number) => d <= el.getBoundingClientRect().width / 2;
    const hit = (error: number) => {
      samples.current.push({ error, misses });
      setMisses(0);
      if (i + 1 < SPOTS.length) setI(i + 1); else done.current(samples.current);
    };
    if (mode === "click") {
      const down = (e: PointerEvent) => { const d = off(e); if (inside(d)) hit(d); else setMisses(misses + 1); };
      zone.addEventListener("pointerdown", down);
      return () => zone.removeEventListener("pointerdown", down);
    }
    let timer: ReturnType<typeof setTimeout> | null = null, d = 0;
    const move = (e: PointerEvent) => {
      d = off(e);
      if (inside(d)) { if (!timer) { el.dataset.hold = ""; timer = setTimeout(() => hit(d), HOLD); } }
      else if (timer) { clearTimeout(timer); timer = null; delete el.dataset.hold; setMisses(misses + 1); }
    };
    window.addEventListener("pointermove", move);
    return () => { window.removeEventListener("pointermove", move); if (timer) clearTimeout(timer); delete el.dataset.hold; };
  }, [i, misses, mode]);
  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto text-center">
        <h1 className="text-[clamp(26px,4vw,40px)] font-extrabold leading-tight tracking-[-0.03em]">{mode === "click" ? "Click each circle" : "Hold still on each circle"}</h1>
        <p role="status" className="mt-1 text-[17px] text-ab-text2">{i + 1} of {SPOTS.length}. This sets the size and timing for you.</p>
      </div>
      <div ref={area} data-neuro-off className="relative mt-4 min-h-[380px] flex-1 touch-none select-none">
        <div ref={dot} data-testid="aim" className="ab-neuro-aim absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-ab-accent" style={{ width: size, height: size, left: `${SPOTS[i][0]}%`, top: `${SPOTS[i][1]}%`, ["--hold" as string]: `${HOLD}ms` }}>
          <span className="absolute inset-0 m-auto h-3 w-3 rounded-full bg-ab-onaccent" />
        </div>
      </div>
      <button type="button" onClick={() => done.current([])} className={`${plain} mx-auto mt-3`}>Use standard settings</button>
    </div>
  );
}

/** A field of points that lights up around the cursor: the person sees that it is being received. */
function Field() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, g = c.getContext("2d"); if (!g) return;
    let raf = 0, at = { x: -999, y: -999 };
    const draw = () => {
      raf = 0;
      const dpr = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight, gap = 34;
      if (c.width !== w * dpr || c.height !== h * dpr) { c.width = w * dpr; c.height = h * dpr; }
      const css = getComputedStyle(document.documentElement);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      const ink = css.getPropertyValue("--ab-ink"), dim = css.getPropertyValue("--ab-muted");
      for (let y = gap / 2; y < h; y += gap) for (let x = gap / 2; x < w; x += gap) {
        const dx = x - at.x, dy = y - at.y, near = Math.max(0, 1 - Math.hypot(dx, dy) / 240);
        g.globalAlpha = 0.16 + near * 0.84; g.fillStyle = near > 0 ? ink : dim;
        g.beginPath(); g.arc(x - dx * near * 0.22, y - dy * near * 0.22, 1 + near * 2.2, 0, 7); g.fill();
      }
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const move = (e: PointerEvent) => { at = { x: e.clientX, y: e.clientY }; ask(); };
    ask();
    window.addEventListener("pointermove", move, { passive: true }); window.addEventListener("resize", ask);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", move); window.removeEventListener("resize", ask); };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 h-full w-full" />;
}
