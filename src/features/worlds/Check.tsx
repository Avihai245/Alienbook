"use client";
// The gate of Earth: the one question the Galactic Federation asks, and the tag you carry from then on.
import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { beingOf, faceOf, type BeingKey } from "./data";
import { RANKS, WHY, rankOf, type Pass, type Why } from "./federation";
import { PostIt } from "./Phone";

const btn = "flex items-center justify-center rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70", W = 1200, H = 750;
const face = (src: string) => new Promise<HTMLImageElement | null>((f) => { const i = new Image(); i.onload = () => f(i); i.onerror = () => f(null); i.src = src; });

/** The star with three paths round it, drawn flat. */
function star(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, line: string, middle: string) {
  x.save(); x.translate(cx, cy); x.strokeStyle = line; x.fillStyle = line; x.lineWidth = r * 0.06; x.beginPath(); x.arc(0, 0, r * 0.95, 0, 7); x.stroke(); x.lineWidth = r * 0.045; for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; x.beginPath(); x.ellipse(0, 0, r * 0.76, r * 0.27, a, 0, 7); x.stroke(); x.beginPath(); x.arc(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76, r * 0.07, 0, 7); x.fill(); }
  x.fillStyle = middle; x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, d = i % 2 ? r * 0.1 : r * 0.36; x.lineTo(Math.cos(a) * d, Math.sin(a) * d); } x.closePath(); x.fill(); x.restore();
}
async function paint(c: HTMLCanvasElement, p: Pass, being: BeingKey, woman: boolean, name: string, duty: number) {
  await document.fonts?.ready; const x = c.getContext("2d")!, img = await face(faceOf(being, woman)), b = beingOf(being), font = getComputedStyle(document.body).fontFamily, say = (t: string, px: number, py: number, size: number, color: string, weight = 800, max = 660) => { x.fillStyle = color; x.font = `${weight} ${size}px ${font}`; x.fillText(t, px, py, max); };
  x.clearRect(0, 0, W, H); x.save(); x.beginPath(); x.roundRect(0, 0, W, H, 56); x.clip(); x.fillStyle = "#e9eef5"; x.fillRect(0, 0, W, H);
  // Fine lines across the card, like the ones on a passport.
  x.lineWidth = 1.4; for (let i = 0; i < 46; i++) { x.strokeStyle = i % 2 ? "rgba(27,70,172,.13)" : "rgba(47,107,255,.1)"; x.beginPath(); for (let q = 0; q <= W; q += 12) { const y = 170 + i * 13 + Math.sin(q * 0.009 + i * 0.3) * 34 * Math.sin(i * 0.11 + 0.4); if (q) x.lineTo(q, y); else x.moveTo(q, y); } x.stroke(); }
  x.fillStyle = "#13265e"; x.fillRect(0, 0, W, 150); x.fillStyle = "#2f6bff"; x.fillRect(0, 150, W, 8); star(x, 92, 76, 54, "#ffffff", "#8fdcff"); say("GALACTIC FEDERATION", 172, 74, 50, "#ffffff"); say("Entry to Earth", 172, 118, 32, "#8fdcff", 700);
  x.save(); x.beginPath(); x.roundRect(52, 206, 360, 440, 28); x.clip(); x.fillStyle = "#0b1020"; x.fillRect(52, 206, 360, 440); if (img) { const k = Math.max(360 / img.width, 440 / img.height); x.drawImage(img, 232 - (img.width * k) / 2, 206 - Math.max(0, img.height * k - 440) * 0.12, img.width * k, img.height * k); } x.restore();
  const row = (l: string, v: string, px: number, py: number, max: number, size = 42) => { say(l, px, py, 25, "#4a5a86", 700, max); say(v, px, py + size + 4, size, "#0c1738", 800, max); };
  row("Name", name, 462, 236, 680, 62); row("Species", b.name, 462, 366, 330); row("Rank", RANKS[rankOf(duty)].name, 822, 366, 320); row("Here as", WHY.find((w) => w.key === p.why)!.tag, 462, 476, 330); row("Since", new Date(p.day + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }), 822, 476, 320); say(p.no, 462, 640, 54, "#13265e");
  // The mark that shines when you turn it.
  const g = x.createLinearGradient(960, 560, 1150, 730); ["#8fdcff", "#d3f82b", "#ff9ad8", "#8fa8ff", "#8fdcff"].forEach((q, i) => g.addColorStop(i / 4, q)); x.fillStyle = g; x.beginPath(); x.arc(1066, 634, 74, 0, 7); x.fill(); star(x, 1066, 634, 62, "rgba(12,23,56,.75)", "#ffffff"); x.fillStyle = "#13265e"; x.fillRect(0, 700, W, 50); say("alienbook.io", 52, 735, 27, "#ffffff", 700); x.restore();
}

/** `pass`: show the tag you already have. Without it, the Federation asks first. */
export function Check({ pass, being, woman, duty, onWhy, onClose }: { pass: Pass | null; being: BeingKey; woman: boolean; duty: number; onWhy: (w: Why) => Pass; onClose: () => void }) {
  const { user, profile } = useAuth(), [p, setP] = useState(pass), [shot, setShot] = useState<Blob | null>(null), c = useRef<HTMLCanvasElement>(null), name = profile?.display_name ?? "Traveller", fresh = !pass;
  useEffect(() => { const q = c.current; if (!p || !q) return; let on = true; void paint(q, p, being, woman, name, duty).then(() => { if (on) q.toBlob((b) => { if (on) setShot(b); }, "image/png"); }); return () => { on = false; }; }, [p, being, woman, name, duty]);
  const save = () => { if (!shot) return; const a = document.createElement("a"); a.href = URL.createObjectURL(shot); a.download = "federation-tag.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  return <div role="dialog" aria-modal="true" aria-label={p ? "Your Federation tag" : "The Galactic Federation has a question"} className={`absolute inset-0 z-20 flex overflow-y-auto p-4 ${p ? "bg-black/55" : ""}`} style={{ touchAction: "pan-y" }}>
    {p ? <div className="ab-in m-auto w-full max-w-[520px]"><canvas ref={c} width={W} height={H} role="img" aria-label={`Galactic Federation tag. ${name}, ${beingOf(being).name}, ${RANKS[rankOf(duty)].name}, number ${p.no}`} className="ew-tag w-full rounded-[24px] shadow-[0_30px_90px_rgba(0,0,0,.7)]" />
      <p className="mt-4 text-center text-[18px] font-bold leading-6">{fresh ? "This is your tag. Next time they only look." : RANKS[rankOf(duty)].line}</p>
      <div className="mt-4 flex gap-2.5"><button autoFocus onClick={onClose} className={`${btn} h-14 flex-1 bg-[#d3f82b] text-[19px] font-extrabold text-[#0b0e0a]`}>{fresh ? "Enter Earth" : "Back to the game"}</button><button onClick={save} disabled={!shot} aria-label="Save the tag as a picture" className={`${btn} h-14 w-14 bg-white/20 hover:bg-white/30`}><Download className="h-5 w-5" /></button></div>
      {user ? <div className="mt-3 rounded-3xl bg-[#101018] p-4"><PostIt soft shot={shot} first="I am cleared for Earth." alt={`A Galactic Federation tag for entry to Earth, number ${p.no}`} path="/every-world" /></div> : null}</div>
    : <div className="ab-in mx-auto mt-auto w-full max-w-[560px] pb-[env(safe-area-inset-bottom)]"><div className="rounded-3xl bg-[#0c1738]/95 p-5 ring-1 ring-[#8fdcff]/40 sm:p-6"><p className="text-[15px] font-bold text-[#8fdcff]">Galactic Federation</p><h2 className="mt-1 text-[26px] font-extrabold leading-8 tracking-[-0.02em]">Why are you going to Earth?</h2>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">{WHY.map((w, i) => <button key={w.key} autoFocus={i === 0} onClick={() => setP(onWhy(w.key))} className={`${btn} min-h-[52px] bg-white/12 px-5 text-[17px] font-bold hover:bg-white/25`}>{w.say}</button>)}</div></div></div>}
  </div>;
}
