/* eslint-disable */
// @ts-nocheck
// Six perception and attention games for "Train your third eye". Same plug-in shape as ab-brain.ts: each engine is
// registered into window.ABG and drawn on the 480×480 <ab-game> canvas. No network, no storage.
let done = false;
export function installInner(): void {
  if (done || typeof window === "undefined" || !window.ABG) return;
  done = true;
  const ABG = window.ABG;
  const { W, H, TAU, R, ri, sc, bg, gl, ng, txt, hud, rr, bar, star, spr, tile, halo, hearts } = ABG.h;
  const cx = W / 2, cy = H / 2, SOFT = "rgba(255,255,255,0.88)", BAD = "#ff4d6d", GOOD = "#3fd07d";

  const lives = (c, n) => hearts(c, n);
  const mark = (S, ok) => { S.fb = 420; S.fbc = ok ? GOOD : BAD; };
  const tint = (c, S) => { if (S.fb > 0 && S.fbc === GOOD) { c.globalAlpha = Math.min(0.14, S.fb / 2000); c.fillStyle = S.fbc; c.fillRect(0, 0, W, H); c.globalAlpha = 1; } };
  const disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  const btn = (c, x, y, w, h, on, col) => { c.globalAlpha = on ? 1 : 0.5; tile(c, x, y, w, h, 18, "#2f2a55", 0); c.globalAlpha = 1; if (on) { c.strokeStyle = col; c.lineWidth = 2; rr(c, x, y, w, h - Math.min(8, h * 0.09), 18); c.stroke(); } };
  const moon = (c, x, y, r) => { const a = 0.95, k = r * Math.cos(a), h = r * Math.sin(a), d = r * 0.5, q = Math.hypot(k - d, h), e = Math.atan2(h, k - d); c.beginPath(); c.arc(x, y, r, a, TAU - a); c.arc(x + d, y, q, -e, e, true); c.closePath(); c.fill(); };

  // 1. WIDE GAZE: name what is in the centre and point to the light at the edge, from one short flash.
  // The task family (useful field of view) is the one used in speed-of-processing training.
  function wide(o) {
    const spot = (i) => { const a = (i / 8) * TAU - Math.PI / 2; return [cx + Math.cos(a) * 172, cy + 6 + Math.sin(a) * 172]; };
    const next = (S) => { S.ph = "ready"; S.p = 0; S.mid = ri(0, 1); S.at = ri(0, 7); S.show = Math.max(60, 520 * Math.pow(0.9, S.n)); S.hit = -1; };
    return { color: o.a,
      init(S) { S.n = 0; S.t = 0; S.lives = 3; S.fb = 0; S.fbc = GOOD; next(S); },
      fail(S, el) { S.lives--; mark(S, false); if (S.lives <= 0) return el.over(); S.ph = "reveal"; S.p = 0; },
      centre(S, el, i) { if (S.ph !== "centre") return; if (i !== S.mid) return this.fail(S, el); S.ph = "edge"; S.p = 0; },
      edge(S, el, i) { if (S.ph !== "edge") return; S.hit = i; if (i !== S.at) return this.fail(S, el); S.n++; sc(el, S.n); mark(S, true); next(S); },
      key(S, el, k) { if (S.ph === "centre") { if (k === "1" || k === "ArrowLeft") this.centre(S, el, 0); if (k === "2" || k === "ArrowRight") this.centre(S, el, 1); } else if (S.ph === "edge" && k >= "1" && k <= "8") this.edge(S, el, +k - 1); },
      ptr(S, el, x, y, type) {
        if (type !== "down") return;
        if (S.ph === "centre" && Math.abs(y - (cy + 6)) < 60) return this.centre(S, el, x < cx ? 0 : 1);
        if (S.ph === "edge") { let b = -1, bd = 52; for (let i = 0; i < 8; i++) { const [a, q] = spot(i), d = Math.hypot(x - a, y - q); if (d < bd) { bd = d; b = i; } } if (b >= 0) this.edge(S, el, b); }
      },
      bot(S, el) { if (S.ph === "centre" && S.p > 420) this.centre(S, el, S.mid); else if (S.ph === "edge" && S.p > 420) this.edge(S, el, S.at); },
      update(S, el, dt) { S.t += dt; S.p += dt; S.fb = Math.max(0, S.fb - dt);
        if (S.ph === "ready" && S.p > 900) { S.ph = "flash"; S.p = 0; } else if (S.ph === "flash" && S.p >= S.show) { S.ph = "mask"; S.p = 0; } else if (S.ph === "mask" && S.p > 260) { S.ph = "centre"; S.p = 0; } else if (S.ph === "reveal" && S.p > 1100) next(S); },
      draw(c, S, el) {
        bg(c, o.t, o.b, S.t); const y0 = cy + 6, show = S.ph === "flash" || S.ph === "reveal";
        for (let i = 0; i < 8; i++) { const [x, y] = spot(i); c.strokeStyle = S.ph === "edge" ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.12)"; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 26, 0, TAU); c.stroke();
          if (show && i === S.at) { halo(c, x, y, 60, o.a, 0.8); spr(c, "orbgold", x, y, 40); } else if (S.ph === "mask") { c.fillStyle = "rgba(255,255,255,0.35)"; for (let k = 0; k < 9; k++) c.fillRect(x - 20 + ((i * 13 + k * 17) % 40), y - 20 + ((i * 29 + k * 23) % 40), 5, 5); }
          if (S.ph === "edge") txt(c, String(i + 1), x, y, 18, "rgba(255,255,255,0.75)"); }
        if (S.ph === "ready") { c.fillStyle = "#fff"; disc(c, cx, y0, 5); }
        if (show) { c.fillStyle = "#fff"; if (S.mid === 0) { star(c, cx, y0, 30, 5); c.fill(); } else moon(c, cx, y0, 26); }
        if (S.ph === "mask") { c.fillStyle = "rgba(255,255,255,0.35)"; for (let k = 0; k < 16; k++) c.fillRect(cx - 32 + (k * 37) % 64, y0 - 32 + (k * 23) % 64, 7, 7); }
        if (S.ph === "centre") { btn(c, cx - 98, y0 - 42, 90, 84, true, o.a); btn(c, cx + 8, y0 - 42, 90, 84, true, o.a); c.fillStyle = "#fff"; star(c, cx - 53, y0, 22, 5); c.fill(); moon(c, cx + 53, y0, 20); }
        txt(c, S.ph === "centre" ? "What was in the centre?" : S.ph === "edge" ? "Where was the light?" : S.ph === "reveal" ? "It was here" : "Rest your eyes on the centre", cx, H - 16, 19, SOFT);
        lives(c, S.lives, o.a); tint(c, S); hud(c, el);
      } };
  }

  // 2. HIDDEN CURRENT: find the shared direction inside random motion.
  function current(o) {
    const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]], N = 170, RAD = 150, y0 = cy - 6;
    const dot = () => { const a = R() * TAU, r = Math.sqrt(R()) * RAD; return { x: Math.cos(a) * r, y: Math.sin(a) * r, a: R() * TAU, s: R(), life: ri(200, 900) }; };
    const next = (S) => { S.dir = ri(0, 3); S.coh = Math.max(0.1, 0.72 * Math.pow(0.91, S.n)); S.left = S.tl = Math.max(3500, 8000 - S.n * 180); S.qt = 0; };
    return { color: o.a,
      init(S) { S.n = 0; S.t = 0; S.lives = 3; S.fb = 0; S.fbc = GOOD; S.d = Array.from({ length: N }, dot); next(S); },
      pick(S, el, i) { if (i === S.dir) { S.n++; sc(el, S.n); mark(S, true); } else { S.lives--; mark(S, false); if (S.lives <= 0) return el.over(); } next(S); },
      key(S, el, k) { const i = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"].indexOf(k); if (i >= 0) this.pick(S, el, i); },
      ptr(S, el, x, y, type) { if (type !== "down") return; const dx = x - cx, dy = y - y0; if (Math.hypot(dx, dy) < 60) return; this.pick(S, el, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0); },
      bot(S, el) { if (S.qt > 1800) this.pick(S, el, S.dir); },
      update(S, el, dt) { S.t += dt; S.qt += dt; S.left -= dt; S.fb = Math.max(0, S.fb - dt); const v = 0.085 * dt;
        S.d.forEach((p, i) => { p.life -= dt; const [dx, dy] = p.s < S.coh ? DIR[S.dir] : [Math.cos(p.a), Math.sin(p.a)]; p.x += dx * v; p.y += dy * v; if (p.life <= 0 || Math.hypot(p.x, p.y) > RAD) S.d[i] = dot(); });
        if (S.left <= 0) { S.lives--; mark(S, false); if (S.lives <= 0) return el.over(); next(S); } },
      draw(c, S, el) { bg(c, o.t, o.b, S.t); bar(c, 110, H - 42, W - 220, 5, S.left / S.tl, o.a); c.strokeStyle = "rgba(255,255,255,0.12)"; c.lineWidth = 2; c.beginPath(); c.arc(cx, y0, RAD + 8, 0, TAU); c.stroke();
        c.fillStyle = o.a; S.d.forEach((p) => { c.globalAlpha = 0.85; disc(c, cx + p.x, y0 + p.y, 2.4); }); c.globalAlpha = 1;
        [[cx, y0 - 172, "▲"], [cx + 192, y0, "▶"], [cx, y0 + 180, "▼"], [cx - 192, y0, "◀"]].forEach(([x, y, s]) => txt(c, s, x, y, 24, "rgba(255,255,255,0.6)"));
        txt(c, "Which way does the current flow?", cx, H - 16, 19, SOFT); lives(c, S.lives, o.a); tint(c, S); hud(c, el); } };
  }

  // 3. STAR KEEPER: keep hold of marked stars while identical ones drift around them.
  function keeper(o) {
    const top = 62, bot = H - 42, rad = 17;
    const next = (S) => { S.k = Math.min(5, 2 + Math.floor(S.n / 3)); S.m = Math.min(12, S.k * 2 + 2); S.v = Math.min(0.2, 0.075 + S.n * 0.006); S.ph = "mark"; S.p = 0; S.got = []; S.s = [];
      for (let i = 0; i < S.m; i++) { let x, y, tries = 0; do { x = ri(40, W - 40); y = ri(top + 24, bot - 24); } while (tries++ < 80 && S.s.some((q) => Math.hypot(q.x - x, q.y - y) < 52)); const a = R() * TAU; S.s.push({ x, y, dx: Math.cos(a), dy: Math.sin(a), hot: i < S.k }); }
      for (let i = S.m - 1; i > 0; i--) { const j = ri(0, i), q = S.s[i]; S.s[i] = S.s[j]; S.s[j] = q; } }; // so the numbers never give the marked stars away
    return { color: o.a,
      init(S) { S.n = 0; S.t = 0; S.lives = 3; S.fb = 0; S.fbc = GOOD; next(S); },
      pick(S, el, i) { if (S.ph !== "pick" || S.got.includes(i)) return; S.got.push(i); if (!S.s[i].hot) { S.lives--; mark(S, false); if (S.lives <= 0) return el.over(); S.ph = "reveal"; S.p = 0; return; } if (S.got.length === S.k) { S.n++; sc(el, S.n); mark(S, true); S.ph = "reveal"; S.p = 0; } },
      key(S, el, k) { if (k >= "1" && k <= "9") { const i = +k - 1; if (i < S.m) this.pick(S, el, i); } },
      ptr(S, el, x, y, type) { if (type !== "down") return; let b = -1, bd = 34; S.s.forEach((q, i) => { const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; b = i; } }); if (b >= 0) this.pick(S, el, b); },
      bot(S, el) { if (S.ph === "pick" && S.p > 450) { S.p = 0; const i = S.s.findIndex((q, j) => q.hot && !S.got.includes(j)); if (i >= 0) this.pick(S, el, i); } },
      update(S, el, dt) { S.t += dt; S.p += dt; S.fb = Math.max(0, S.fb - dt);
        if (S.ph === "mark" && S.p > 1900) { S.ph = "move"; S.p = 0; } else if (S.ph === "reveal" && S.p > 1100) return next(S);
        if (S.ph === "move") { const st = S.v * dt; S.s.forEach((q) => { q.x += q.dx * st; q.y += q.dy * st; if (q.x < rad + 6 || q.x > W - rad - 6) { q.dx = (q.x < cx ? 1 : -1) * Math.abs(q.dx); } if (q.y < top + rad || q.y > bot - rad) { q.dy = (q.y < cy ? 1 : -1) * Math.abs(q.dy); } });
          for (let i = 0; i < S.m; i++) for (let j = i + 1; j < S.m; j++) { const a = S.s[i], b = S.s[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; if (d < rad * 2 + 6 && (b.dx - a.dx) * dx + (b.dy - a.dy) * dy < 0) { const t1 = a.dx, t2 = a.dy; a.dx = b.dx; a.dy = b.dy; b.dx = t1; b.dy = t2; } }
          if (S.p > 4200 + Math.min(2800, S.n * 200)) { S.ph = "pick"; S.p = 0; } } },
      draw(c, S, el) { bg(c, o.t, o.b, S.t); const pulse = 0.5 + 0.5 * Math.sin(S.t / 260);
        S.s.forEach((q, i) => { const got = S.got.includes(i), hot = q.hot && (S.ph === "mark" || S.ph === "reveal"); if (hot || got) gl(c, o.a, 14 + pulse * 10); ng(c); if (hot || (got && q.hot)) { halo(c, q.x, q.y, 42, o.a, 0.35 + pulse * 0.3); spr(c, "star3", q.x, q.y, 46); } else if (got) spr(c, "trap", q.x, q.y, 44); else { c.fillStyle = "#cfd6e4"; star(c, q.x, q.y, rad, 5); c.fill(); } if (S.ph === "pick" && i < 9) txt(c, String(i + 1), q.x + 20, q.y - 16, 11, "rgba(255,255,255,0.4)"); });
        txt(c, S.ph === "mark" ? `Remember these ${S.k} stars` : S.ph === "move" ? "Do not lose them" : S.ph === "pick" ? `Tap your stars · ${S.got.length} of ${S.k}` : S.lives > 0 && S.fbc === GOOD ? "All of them!" : "These were yours", cx, H - 16, 19, SOFT); lives(c, S.lives, o.a); tint(c, S); hud(c, el); } };
  }

  // 4. FLAME GAZE: stay with one flame and notice when it changes. Vigilance, after the yogic practice of trataka.
  // Two things can happen, and both are shown at the bottom all the time: the flame turns blue, or it shrinks.
  function flame(o) {
    const wait = (S) => { S.next = S.n + S.seen === 0 ? 2600 : ri(2200, 6500); S.p = 0; S.on = false; };
    const say = (S, m, col) => { S.msg = m; S.mc = col; S.mt = 1900; };
    // One living flame: a body of light built from noise that grows wilder towards the tip.
    const fire = (c, x, y, h, w, t, blue) => {
      const mix = (a, b) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * blue)).join(",")})`;
      const edge = (u, side, hh, ww) => { const b = Math.sin(Math.PI * Math.pow(u, 0.62)) * (1 - u * 0.35), n = Math.sin(t / 170 + u * 5.2 + side) * 0.05 + Math.sin(t / 91 + u * 9 + side * 2) * 0.03; return [x + side * ww * b * (1 + n * 2) + Math.sin(t / 620 + u * 2.4) * hh * 0.055 * u * u + Math.sin(t / 210 + u * 3) * hh * 0.022 * u * u, y - u * hh * (1 + 0.025 * Math.sin(t / 140))]; };
      const body = (hh, ww, y0) => { c.beginPath(); for (let i = 0; i <= 22; i++) { const [a, b] = edge(i / 22, -1, hh, ww); c.lineTo(a, b - y0); } for (let i = 22; i >= 0; i--) { const [a, b] = edge(i / 22, 1, hh, ww); c.lineTo(a, b - y0); } c.closePath(); };
      c.save(); c.globalCompositeOperation = "lighter";
      halo(c, x, y - h * 0.5, h * 1.9, mix([255, 150, 50], [60, 120, 255]), 0.42 + 0.04 * Math.sin(t / 130)); halo(c, x, y - h * 0.5, h * 0.85, mix([255, 190, 90], [90, 170, 255]), 0.5);
      let g = c.createLinearGradient(0, y, 0, y - h); g.addColorStop(0, "rgba(40,80,255,.75)"); g.addColorStop(0.16, mix([255, 110, 20], [30, 90, 255])); g.addColorStop(0.6, mix([255, 150, 30], [50, 140, 255])); g.addColorStop(1, mix([255, 90, 10], [40, 90, 255])); ABG.h.gl(c, mix([255, 140, 40], [60, 130, 255]), 26); c.fillStyle = g; body(h, w, 0); c.fill(); c.shadowBlur = 0;
      g = c.createLinearGradient(0, y, 0, y - h * 0.8); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.25, mix([255, 215, 120], [130, 200, 255])); g.addColorStop(1, mix([255, 200, 80], [100, 180, 255])); c.fillStyle = g; body(h * 0.78, w * 0.66, h * 0.04); c.fill();
      c.fillStyle = "rgba(255,250,230,.85)"; body(h * 0.46, w * 0.36, h * 0.08); c.fill(); c.restore();
    };
    return { color: o.a,
      init(S) { S.n = 0; S.seen = 0; S.t = 0; S.lives = 3; S.fb = 0; S.fbc = GOOD; S.amt = 0; S.msg = ""; S.mt = 0; S.mc = "#fff"; S.kind = 0; S.em = []; wait(S); },
      tap(S, el) { if (S.on) { const ms = Math.round(S.p); S.n++; el.mark(cx, 120, "#ffd24a", (ms / 1000).toFixed(2) + " s"); sc(el, S.n); mark(S, true); say(S, "Yes! You saw it", GOOD); S.kind = S.n === 1 ? 1 : ri(0, 1); wait(S); } else if (S.p < 500) return; else { S.lives--; mark(S, false); say(S, "Too early. It had not changed yet", "#ffb3c0"); if (S.lives <= 0) return el.over(); wait(S); } },
      key(S, el, k) { if (k === " " || k === "Enter") this.tap(S, el); },
      ptr(S, el, x, y, type) { if (type === "down") this.tap(S, el); },
      bot(S, el) { if (S.on && S.p > 1100) this.tap(S, el); },
      update(S, el, dt) { S.t += dt; S.p += dt; S.mt = Math.max(0, S.mt - dt); S.fb = Math.max(0, S.fb - dt); if (!S.on && S.p >= S.next) { S.on = true; S.p = 0; } const to = S.on ? Math.max(0.3, Math.pow(0.95, S.n)) : 0; S.amt += (to - S.amt) * Math.min(1, dt / 240);
        if (S.on && S.p > 2600) { S.lives--; S.seen++; mark(S, false); say(S, S.kind ? "Missed: it had shrunk" : "Missed: it had turned blue", "#ffb3c0"); if (S.lives <= 0) return el.over(); S.kind = ri(0, 1); wait(S); }
        if (R() < dt / 260) S.em.push({ x: cx + (R() - 0.5) * 16, y: 210, l: 1, s: 0.03 + R() * 0.04, p: R() * 6 }); S.em.forEach((e) => { e.l -= dt / 2600; e.y -= e.s * dt; e.x += Math.sin(S.t / 300 + e.p) * 0.35; }); S.em = S.em.filter((e) => e.l > 0); },
      draw(c, S, el) {
        const blue = S.kind === 0 ? Math.min(1, S.amt * 1.1) : 0, small = 1 - (S.kind === 1 ? S.amt * 0.56 : 0), y = 268, h = 168 * small;
        c.fillStyle = "#0b0508"; c.fillRect(0, 0, W, H); halo(c, cx, 200, 330, blue > 0.4 ? "#173a8a" : "#7a2f0e", 0.62 * (0.55 + small * 0.45)); halo(c, cx, 420, 260, "#5a2408", 0.5);
        c.fillStyle = "#1a0d0a"; c.fillRect(0, 392, W, 88); const tg = c.createLinearGradient(0, 392, 0, 440); tg.addColorStop(0, "rgba(255,170,90,.3)"); tg.addColorStop(1, "rgba(255,170,90,0)"); c.fillStyle = tg; c.fillRect(0, 392, W, 88);
        spr(c, "candle3", cx, 344, 190); fire(c, cx, y, h, 36 * (0.55 + 0.45 * small), S.t, blue);
        S.em.forEach((e) => { c.globalAlpha = e.l * 0.8; c.fillStyle = blue > 0.4 ? "#9cc8ff" : "#ffc46b"; c.beginPath(); c.arc(e.x, e.y, 1.6, 0, TAU); c.fill(); }); c.globalAlpha = 1;
        const teach = S.on && S.p > 700 && S.n + S.seen < 2; if (teach) { c.strokeStyle = "#d3f82b"; c.lineWidth = 4; c.globalAlpha = 0.6 + 0.4 * Math.sin(S.t / 90); c.beginPath(); c.arc(cx, 190, 116, 0, TAU); c.stroke(); c.globalAlpha = 1; }
        txt(c, teach ? "It changed. Tap now!" : S.mt > 0 ? S.msg : "Keep looking at the flame", cx, 40, teach ? 27 : 22, teach ? "#d3f82b" : S.mt > 0 ? S.mc : SOFT);
        [[70, "Turns blue", 1, 1], [W - 70, "Gets small", 0, 0.5]].forEach(([x, s, b, z]) => { c.fillStyle = "rgba(0,0,0,.45)"; rr(c, x - 60, 330, 120, 126, 20); c.fill(); c.strokeStyle = "rgba(255,255,255,.2)"; c.lineWidth = 1.5; c.stroke(); fire(c, x, 398, 46 * z, 11 * (0.5 + z / 2), S.t + x, b); txt(c, s, x, 418, 16, "#fff"); txt(c, "tap!", x, 438, 14, "#d3f82b"); });
        lives(c, S.lives); tint(c, S); hud(c, el); } };
  }

  // 5. SYMBOL SENSE: the classic 25-card Zener run. Every card is a fair 1-in-5 draw, made before the guess.
  function zener(o) {
    const draw1 = () => { const u = new Uint32Array(1); do crypto.getRandomValues(u); while (u[0] >= 4294967295 - (4294967295 % 5)); return u[0] % 5; };
    const sym = (c, k, x, y, r, col) => { c.strokeStyle = col; c.lineWidth = Math.max(3, r * 0.16); c.lineJoin = "round"; c.lineCap = "round"; c.beginPath();
      if (k === 0) c.arc(x, y, r, 0, TAU); if (k === 1) { c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); }
      if (k === 2) for (let j = -1; j <= 1; j++) for (let i = 0; i <= 16; i++) { const px = x + j * r * 0.65 + Math.sin((i / 16) * TAU) * r * 0.2, py = y - r + (i / 16) * r * 2; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
      if (k === 3) c.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8); if (k === 4) star(c, x, y, r * 1.1, 5); c.stroke(); };
    return { color: o.a,
      init(S) { S.i = 0; S.n = 0; S.t = 0; S.p = 0; S.fb = 0; S.fbc = GOOD; S.card = draw1(); S.ph = "guess"; S.g = -1; },
      pick(S, el, k) { if (S.ph !== "guess") return; S.g = k; S.ph = "show"; S.p = 0; S.i++; if (k === S.card) { S.n++; sc(el, S.n); mark(S, true); } },
      key(S, el, k) { if (k >= "1" && k <= "5") this.pick(S, el, +k - 1); },
      ptr(S, el, x, y, type) { if (type === "down" && y > H - 134) this.pick(S, el, Math.max(0, Math.min(4, Math.floor((x - 15) / 90)))); },
      bot(S, el) { if (S.ph === "guess" && S.p > 700) this.pick(S, el, ri(0, 4)); },
      update(S, el, dt) { S.t += dt; S.p += dt; S.fb = Math.max(0, S.fb - dt); if (S.ph === "show" && S.p > 800) { if (S.i >= 25) return el.over(); S.card = draw1(); S.ph = "guess"; S.p = 0; } },
      draw(c, S, el) { bg(c, o.t, o.b, S.t); const f = S.ph === "show" ? Math.min(1, S.p / 220) : 0, w = 150 * Math.max(0.04, Math.abs(Math.cos(f * Math.PI))), open = f > 0.5;
        halo(c, cx, 193, 190, open && S.g === S.card ? GOOD : o.a, 0.4); tile(c, cx - w / 2, 88, w, 216, Math.min(18, w / 2), open ? "#f7f5ee" : "#4b2bb0", 0);
        if (open) sym(c, S.card, cx, 193, 42 * (w / 150), "#120a24"); else if (w > 60) { c.strokeStyle = o.a; c.lineWidth = 2; c.beginPath(); c.ellipse(cx, 193, 44 * (w / 150), 24, 0, 0, TAU); c.stroke(); c.fillStyle = o.a; disc(c, cx, 193, 9); }
        for (let k = 0; k < 5; k++) { const x = 15 + k * 90; btn(c, x + 4, H - 130, 82, 88, S.ph === "guess" || S.g === k, o.a); sym(c, k, x + 45, H - 86, 21, "#fff"); }
        txt(c, `Card ${Math.min(25, S.i + (S.ph === "guess" ? 1 : 0))} of 25`, 60, 26, 15, SOFT); txt(c, `${S.n} right`, W - 46, 26, 15, SOFT); txt(c, S.ph === "guess" ? "Which symbol is on the hidden card? Tap it" : S.g === S.card ? "You sensed it!" : "Not this time", cx, 62, 18, S.ph === "show" && S.g === S.card ? GOOD : SOFT); txt(c, "Pure chance gives about 5 of 25", cx, H - 18, 15, "rgba(255,255,255,.6)"); tint(c, S); } };
  }

  // 6. INNER CLOCK: feel a stretch of time with no clock on screen. Five rounds, up to 100 points each.
  function clock(o) {
    const next = (S) => { S.goal = [3, 5, 8, 4, 10][S.i] * 1000; S.ph = "ready"; S.p = 0; };
    return { color: o.a,
      init(S) { S.i = 0; S.sum = 0; S.t = 0; S.fb = 0; S.fbc = GOOD; S.took = 0; S.pts = 0; next(S); },
      tap(S, el) { if (S.ph === "ready") { if (S.p < 250) return; S.ph = "run"; S.p = 0; S.at = performance.now(); } else if (S.ph === "run") { if (S.p < 250) return; S.took = performance.now() - S.at; S.pts = Math.max(0, Math.round(100 * (1 - Math.abs(S.took - S.goal) / S.goal / 0.4))); S.sum += S.pts; sc(el, S.sum); mark(S, S.pts >= 60); S.ph = "show"; S.p = 0; S.i++; } },
      key(S, el, k) { if (k === " " || k === "Enter") this.tap(S, el); },
      ptr(S, el, x, y, type) { if (type === "down") this.tap(S, el); },
      bot(S, el) { if (S.ph === "ready" && S.p > 800) this.tap(S, el); if (S.ph === "run" && performance.now() - S.at > S.goal * 0.96) this.tap(S, el); },
      update(S, el, dt) { S.t += dt; S.p += dt; S.fb = Math.max(0, S.fb - dt); if (S.ph === "run" && performance.now() - S.at > 30000) this.tap(S, el); if (S.ph === "show" && S.p > 1900) { if (S.i >= 5) return el.over(); next(S); } },
      draw(c, S, el) { bg(c, o.t, o.b, S.t); const run = S.ph === "run", y = cy - 14; c.strokeStyle = o.a; c.globalAlpha = run ? 0.16 : 0.5; c.lineWidth = 2; for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(cx, y, 64 + k * 26, 0, TAU); c.stroke(); } c.globalAlpha = 1;
        if (S.ph === "show") { const d = (S.took - S.goal) / 1000; txt(c, (S.took / 1000).toFixed(2) + " s", cx, y - 8, 46, "#fff"); txt(c, `${Math.abs(d).toFixed(2)} s ${d < 0 ? "early" : "late"} · +${S.pts}`, cx, y + 34, 18, o.a); }
        else if (run) { halo(c, cx, y, 120, o.a, 0.35 + 0.1 * Math.sin(S.t / 1370)); txt(c, "Count inside", cx, y, 26, "rgba(255,255,255,0.8)"); } else { txt(c, S.goal / 1000 + " s", cx, y - 10, 72, "#fff"); txt(c, "Tap to begin", cx, y + 42, 20, o.a); }
        txt(c, run ? `Tap when you feel ${S.goal / 1000} seconds have passed` : `Round ${Math.min(5, S.i + (S.ph === "show" ? 0 : 1))} of 5`, cx, H - 16, 16, SOFT); tint(c, S); if (!run) hud(c, el); } };
  }

  ABG.reg("wide_gaze", "Wide Gaze", "", "Focus", "Hold your eyes on the centre. Then say what was there and where the light flashed.", wide({ a: "#b58cff", t: "#0a0616", b: "#160b2c" }), 2);
  ABG.reg("hidden_current", "Hidden Current", "", "Focus", "Tap the side, or press the arrow key, for the direction most dots share.", current({ a: "#20f6d3", t: "#03100f", b: "#07221f" }), 2);
  ABG.reg("star_keeper", "Star Keeper", "", "Focus", "Remember the glowing stars, follow them, then tap them.", keeper({ a: "#ffd24a", t: "#0c0a05", b: "#1b1508" }), 2);
  ABG.reg("flame_gaze", "Flame Gaze", "", "Focus", "Watch the flame. Tap, or press Space, only when it changes.", flame({ a: "#ffb14a" }), 2);
  ABG.reg("symbol_sense", "Symbol Sense", "", "Intuition", "Sense the hidden card, then tap a symbol or press 1 to 5.", zener({ a: "#d3f82b", t: "#0a0614", b: "#150c2a" }), 2);
  ABG.reg("inner_clock", "Inner Clock", "", "Intuition", "Tap to begin, feel the seconds pass, tap to stop.", clock({ a: "#7ec8e3", t: "#050b12", b: "#0a1a28" }), 40);
}
