"use client";
// Our own planet, turning, with a hello from where each language is spoken. The land is a 2.5 degree dot grid taken from
// Natural Earth (public domain). The lights that travel are decoration: they do not stand for members or messages.
import { useRef } from "react";
import { useCanvasLoop } from "@/features/brand/useCanvasLoop";

// One row per 2.5 degrees of latitude from 80 to -55; each hex digit holds four cells, west to east, 1 = land.
const LAND = "03e0000 00bc0080 0147009c00 0151e003fa0 387678181ffc0 bffedc03dffffe 3fff6310d7fffff8 1fff088037ffffffc 18ff8400073fffffe8 043fe380044ffffff080 001ffff00093ffffff860 0007ff7c0017fffffffe20 0007fff80001fffffffff000 0000fffe4000fffffffffc000 0000ffff00001fe73fffffc000 0000ffff00003cb867fffff2000 00007fff00000e05fdfffffc0000 00003fff800003843fbfffff44000 00001fffc000007e11ffffffcb8000 000007ffc000007f90fffffff880000 000003fe4000001ffffeffffff800000 000001780000001ffff79fffffe00000 0000003c0000000ffffdf43ffff800000 0000001c1800000fffff7f8ffff8000000 0000000e23000007ffff9f81f3e0000000 00000003e0000003ffffe7c0f0f82000000 0000000038000001fffffb80301f0000000 000000000c000000fffffe000c0781000000 00000000007c00007fffffe0040081000000 0000000001ff00003fffffe0010000c00000 00000000007fe0000a3fffe0000586000000 00000000007ff000000fffc0000146000000 0000000000fff000000fff800000ce000000 0000000000fffe00000fff000000ce870000 0000000001ffff80000ffe00000040038000 0000000000ffffc00007fe0000003003c200 0000000000ffff80000ffe00000002004000 0000000000ffff00000ffc00000000320000 0000000000fffc00003ff880000003cc000 00000000007ffc00007fe60000001ff0000 00000000007ff00000ff8c000000ffe000 00000000007fe00000ff10000007ffc000 0000000000ff000001fc2000001fff800 0000000001fe000007f00000007ffc00 0000000003f800000f80000003fff000 000000000fe000001c0000001e3f000 000000001f0000000000000040f000 000000003e0000000000000007008 00000000f0000000000000000008 00000000c000000000000000810 00000003000000000000000020 0000000e00000000000000000 000000180000000000000000 0000002000000000000000 000000400000000000000";
const RAD = Math.PI / 180;
type P3 = [number, number, number];
const on = (lat: number, lon: number): P3 => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
const DOTS: P3[] = LAND.split(" ").flatMap((row, r) => {
  const lat = 80 - r * 2.5, k = Math.max(6, Math.round(144 * Math.cos(lat * RAD))), out: P3[] = [];
  for (let i = 0; i < k; i++) if ((parseInt(row[i >> 2], 16) >> (3 - (i % 4))) & 1) out.push(on(lat, -180 + (360 * (i + 0.5)) / k));
  return out;
});
const HELLO: { say: string; at: P3 }[] = ([
  ["Hello", 40, -96], ["Hola", 21, -101], ["Olá", -11, -52], ["Hola", -34, -64], ["Bonjour", 47, 2], ["Hallo", 57, 14], ["Привет", 58, 48], ["שלום", 31, 35], ["مرحبا", 23, 44],
  ["Sannu", 11, 8], ["Habari", -5, 36], ["Sawubona", -29, 26], ["Merhaba", 39, 30], ["नमस्ते", 24, 79], ["你好", 34, 106], ["こんにちは", 37, 139], ["Halo", -3, 114], ["G'day", -25, 134],
] as [string, number, number][]).map(([say, lat, lon]) => ({ say, at: on(lat, lon) }));
const TILT = 0.3;

export function World({ className = "" }: { className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useCanvasLoop(cv, (c, w, h, t, still) => {
    const small = w < 700, R = small ? Math.min(w * 0.46, h * 0.46) : Math.min(w * 0.4, h * 0.88), cx = w / 2, cy = small ? h * 0.5 : R + h * 0.09;
    const a = (still ? -0.5 : -0.5 - t * 0.1), sa = Math.sin(a), ca = Math.cos(a), st = Math.sin(TILT), ct = Math.cos(TILT);
    const turn = ([x, y, z]: P3): P3 => { const X = x * ca + z * sa, Z = -x * sa + z * ca; return [X, y * ct - Z * st, y * st + Z * ct]; };
    const air = c.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.22);
    air.addColorStop(0, "rgba(211,248,43,.34)"); air.addColorStop(0.3, "rgba(211,248,43,.1)"); air.addColorStop(1, "rgba(211,248,43,0)");
    c.fillStyle = air; c.beginPath(); c.arc(cx, cy, R * 1.22, 0, 7); c.fill();
    const ball = c.createRadialGradient(cx - R * 0.3, cy - R * 0.5, R * 0.1, cx, cy, R);
    ball.addColorStop(0, "#0d1605"); ball.addColorStop(0.75, "#040702"); ball.addColorStop(1, "#141f05");
    c.fillStyle = ball; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill();
    c.strokeStyle = "rgba(226,255,122,.75)"; c.lineWidth = 1.2; c.stroke();
    const size = Math.max(1.1, R / 210);
    c.fillStyle = "#d3f82b";
    for (const d of DOTS) {
      const [x, y, z] = turn(d); if (z < 0.02) continue;
      c.globalAlpha = 0.2 + z * 0.7; const s = size * (0.7 + z * 0.75);
      c.fillRect(cx + x * R - s, cy - y * R - s, s * 2, s * 2);
    }
    // Hellos carried from place to place.
    c.lineCap = "round";
    if (!still) for (let i = 0; i < 7; i++) {
      const q = t * 0.24 + i / 7, n = Math.floor(q) * 5 + i * 3, p = q % 1, from = HELLO[n % HELLO.length].at, to = HELLO[(n + 4 + i) % HELLO.length].at;
      const dot = Math.max(-1, Math.min(1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2])), W = Math.acos(dot); if (W < 0.1) continue;
      for (let s = 0; s < 30; s++) {
        const u = p * 1.3 - s * 0.008; if (u < 0 || u > 1) continue;
        const f = Math.sin((1 - u) * W) / Math.sin(W), g = Math.sin(u * W) / Math.sin(W), up = 1 + Math.sin(u * Math.PI) * Math.min(0.28, W * 0.16);
        const [x, y, z] = turn([from[0] * f + to[0] * g, from[1] * f + to[1] * g, from[2] * f + to[2] * g]); if (z < 0) continue;
        c.globalAlpha = (1 - s / 30) * Math.min(1, z * 3); c.fillStyle = "#f3ffc4"; c.beginPath(); c.arc(cx + x * R * up, cy - y * R * up, size * (2 - s * 0.05), 0, 7); c.fill();
      }
    }
    // The words sit on their own dark pill, nearest the viewer brightest. One that would cover another waits its turn.
    const px = small ? 15 : Math.round(Math.min(23, R / 20)), used: [number, number, number, number][] = [];
    c.font = `700 ${px}px Figtree, "Noto Sans", system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    for (const o of HELLO.map((e) => ({ say: e.say, p: turn(e.at) })).filter((e) => e.p[2] > 0.3).sort((p, q) => q.p[2] - p.p[2])) {
      const x = cx + o.p[0] * R, y = cy - o.p[1] * R, bw = c.measureText(o.say).width + px * 1.3, bh = px * 1.85;
      if (y + bh > h || used.some((u) => Math.abs(u[0] - x) < (u[2] + bw) / 2 + 4 && Math.abs(u[1] - y) < (u[3] + bh) / 2 + 4)) continue;
      used.push([x, y, bw, bh]);
      const k = Math.min(1, (o.p[2] - 0.3) / 0.25); c.globalAlpha = k;
      c.fillStyle = "#020302"; c.strokeStyle = "rgba(211,248,43,.7)"; c.lineWidth = 1.2; c.beginPath(); c.roundRect(x - bw / 2, y - bh / 2, bw, bh, [bh / 2, bh / 2, bh / 2, 3]); c.fill(); c.stroke();
      c.fillStyle = "#fff"; c.fillText(o.say, x, y + 1);
    }
    c.globalAlpha = 1;
  });
  return <canvas ref={cv} role="img" aria-label="The Earth turning, with a hello in the languages of the world" className={`block w-full ${className}`} />;
}
