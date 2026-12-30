/* eslint-disable */
// @ts-nocheck
// Vendored unchanged from the design handoff (ab-arcade.js). Pure canvas code: no network, no storage.
// Wrapped in installArcade() so it only runs in the browser, once. Do not edit by hand; regenerate instead.
let done = false;
export function installArcade(): void {
  if (done || typeof window === "undefined") return;
  done = true;
  // Alienbook arcade: 44 compact canvas games on 17 mechanics. Plugged into <ab-game> via window.ABG.
  (function () {
    if (window.ABG) return;
    var W = 480, H = 480, R = Math.random, TAU = Math.PI * 2;
    var REG = {}, CAT = [];
    var cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    var ri = function (a, b) { return a + Math.floor(R() * (b - a + 1)); };
    window.ABG = { has: function (k) { return !!REG[k]; }, get: function (k) { return REG[k]; }, CATALOG: CAT, div: function (k) { return REG[k] ? REG[k].div : 0; } };
    function reg(key, name, desc, cat, help, eng, div) { eng.div = div || 10; REG[key] = eng; CAT.push({ key: key, name: name, desc: desc, cat: cat, help: help, color: eng.color }); }
    window.ABG.reg = reg; window.ABG.h = { W: W, H: H, R: R, TAU: TAU, cl: cl, ri: ri, sc: sc, bg: bg, gl: gl, ng: ng, txt: txt, hud: hud, rr: rr, bar: bar, star: star, poly: poly };
    function sc(el, n) { if (n !== el.score) { el.score = n; el.fire("score", n); } }
    function bg(c, top, bot, t) { var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bot); c.fillStyle = g; c.fillRect(0, 0, W, H); c.fillStyle = "#fff"; for (var i = 0; i < 34; i++) { c.globalAlpha = 0.12 + 0.3 * ((i * 7) % 5) / 5; c.fillRect((i * 97.3) % W, (i * 53.7 + (t || 0) * 0.012 * (1 + i % 3)) % H, 1.6, 1.6); } c.globalAlpha = 1; }
    function gl(c, col, b) { c.shadowColor = col; c.shadowBlur = b == null ? 14 : b; }
    function ng(c) { c.shadowBlur = 0; }
    function txt(c, s, x, y, size, col, al) { c.fillStyle = col || "#fff"; c.font = "700 " + size + "px Saira, system-ui, sans-serif"; c.textAlign = al || "center"; c.textBaseline = "middle"; c.fillText(s, x, y); }
    function hud(c, el) { if (!el.demo) txt(c, String(el.score), W / 2, 34, 40, "rgba(255,255,255,0.22)"); }
    function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    function star(c, x, y, r, n) { c.beginPath(); for (var i = 0; i < n * 2; i++) { var a = (i / (n * 2)) * TAU - Math.PI / 2, rad = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); } c.closePath(); }
    function poly(c, x, y, r, n, rot) { c.beginPath(); for (var i = 0; i < n; i++) { var a = (i / n) * TAU + (rot || 0) - Math.PI / 2; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }
    function bar(c, x, y, w, h, p, col) { c.fillStyle = "rgba(255,255,255,0.12)"; rr(c, x, y, w, h, h / 2); c.fill(); c.fillStyle = col; rr(c, x, y, Math.max(h, w * cl(p, 0, 1)), h, h / 2); c.fill(); }
    function steer(S, el, x) { S.tx = cl(x, 24, W - 24); }

    // 1. DODGE
    function eDodge(o) { return { color: o.a,
      init: function (S) { S.x = W / 2; S.tx = W / 2; S.o = []; S.sp = 0; S.t = 0; },
      key: function (S, el, k) { var m = { ArrowLeft: -60, ArrowRight: 60, a: -60, d: 60 }[k]; if (m) S.tx = cl(S.tx + m, 24, W - 24); },
      ptr: function (S, el, x) { steer(S, el, x); },
      bot: function (S) { var best = S.tx, bs = 1e9; for (var x = 30; x <= W - 30; x += 15) { var r = 0; S.o.forEach(function (k) { var dy = (H - 60) - k.y; if (dy > -30 && dy < 260 && Math.abs(k.x - x) < k.r + 34) r += 1000 / (Math.abs(dy) + 20); }); r += Math.abs(x - S.x) * 0.03; if (r < bs) { bs = r; best = x; } } S.tx = best; },
      update: function (S, el, dt) { S.t += dt; S.x += (S.tx - S.x) * 0.25; S.sp += dt; var gap = Math.max(o.min, o.rate - S.t / o.ramp); if (S.sp > gap) { S.sp = 0; S.o.push({ x: ri(20, W - 20), y: -30, v: o.speed * (0.8 + R() * 0.5) * (1 + S.t / 70000), r: o.sz * (0.7 + R() * 0.8), ph: R() * 6 }); }
        var py = H - 60, dead = false; S.o.forEach(function (k) { k.y += k.v * dt / 16; if (o.shape === "dot") k.x += Math.sin(S.t / 260 + k.ph) * 1.6; if (o.shape === "bar") { if (Math.abs(k.x - S.x) < k.r * 0.25 + 10 && Math.abs(k.y - py) < k.r * 1.5 + 10) dead = true; } else if (Math.hypot(k.x - S.x, k.y - py) < k.r + 10) dead = true; });
        S.o = S.o.filter(function (k) { return k.y < H + 60; }); sc(el, Math.floor(S.t / 100)); if (dead) el.over(); },
      draw: function (c, S, el) { bg(c, o.t, o.b, S.t); S.o.forEach(function (k) { gl(c, o.b2, 14); c.fillStyle = o.b2; c.beginPath(); if (o.shape === "bar") c.fillRect(k.x - k.r * 0.12, k.y - k.r * 1.5, k.r * 0.24, k.r * 3); else if (o.shape === "spike") { c.moveTo(k.x, k.y + k.r); c.lineTo(k.x - k.r, k.y - k.r); c.lineTo(k.x + k.r, k.y - k.r); c.closePath(); c.fill(); } else { c.arc(k.x, k.y, k.r, 0, TAU); c.fill(); } }); ng(c);
        gl(c, o.a, 18); c.fillStyle = o.a; c.beginPath(); c.moveTo(S.x, H - 78); c.lineTo(S.x - 15, H - 44); c.lineTo(S.x, H - 54); c.lineTo(S.x + 15, H - 44); c.closePath(); c.fill(); ng(c); hud(c, el); } }; }

    // 2. CATCH
    function eCatch(o) { return { color: o.a,
      init: function (S) { S.x = W / 2; S.tx = W / 2; S.it = []; S.sp = 0; S.t = 0; S.lives = 3; S.n = 0; },
      key: function (S, el, k) { var m = { ArrowLeft: -60, ArrowRight: 60, a: -60, d: 60 }[k]; if (m) S.tx = cl(S.tx + m, 24, W - 24); },
      ptr: function (S, el, x) { steer(S, el, x); },
      bot: function (S) { var tgt = null; S.it.forEach(function (k) { if (k.good && (!tgt || k.y > tgt.y)) tgt = k; }); S.tx = tgt ? tgt.x : W / 2; },
      update: function (S, el, dt) { S.t += dt; S.x += (S.tx - S.x) * 0.3; S.sp += dt; if (S.sp > Math.max(260, 760 - S.t / 40)) { S.sp = 0; S.it.push({ x: ri(30, W - 30), y: -20, v: (2.2 + S.t / 20000) * (0.8 + R() * 0.5), good: R() > o.bad, ph: R() * 6 }); }
        S.it.forEach(function (k) { k.y += k.v * dt / 16; if (k.y > H - 60 && k.y < H - 30 && Math.abs(k.x - S.x) < 50) { k.dead = true; if (k.good) { S.n++; sc(el, S.n); } else S.lives--; } }); S.it = S.it.filter(function (k) { return !k.dead && k.y < H + 30; }); if (S.lives <= 0) el.over(); },
      draw: function (c, S, el) { bg(c, o.t, o.b, S.t); S.it.forEach(function (k) { var col = k.good ? o.a : "#ff4d5e"; gl(c, col, 14); c.fillStyle = k.good ? o.a : "#1a0a10"; c.strokeStyle = col; c.lineWidth = 2;
          if (!k.good) { star(c, k.x, k.y, 15, 7); c.fill(); c.stroke(); } else if (o.shape === "star") { star(c, k.x, k.y, 16, 5); c.fill(); } else if (o.shape === "gem") { poly(c, k.x, k.y, 15, 4, 0); c.fill(); } else if (o.shape === "heart") { c.beginPath(); c.moveTo(k.x, k.y + 12); c.bezierCurveTo(k.x - 22, k.y - 2, k.x - 10, k.y - 18, k.x, k.y - 6); c.bezierCurveTo(k.x + 10, k.y - 18, k.x + 22, k.y - 2, k.x, k.y + 12); c.fill(); } else { c.beginPath(); c.arc(k.x, k.y, 12, 0, TAU); c.fill(); } }); ng(c);
        gl(c, o.a, 14); c.strokeStyle = o.a; c.lineWidth = 5; c.beginPath(); c.moveTo(S.x - 46, H - 60); c.quadraticCurveTo(S.x, H - 14, S.x + 46, H - 60); c.stroke(); ng(c);
        for (var i = 0; i < 3; i++) { c.globalAlpha = i < S.lives ? 1 : 0.2; c.fillStyle = o.a; c.beginPath(); c.arc(18 + i * 18, 18, 6, 0, TAU); c.fill(); } c.globalAlpha = 1; hud(c, el); } }; }

    // 3. FLAP
    function eFlap(o) { return { color: o.a,
      init: function (S) { S.y = H / 2; S.v = 0; S.p = []; S.sp = 1100; S.t = 0; S.n = 0; S.gap = o.gap; },
      key: function (S, el, k) { if (k === " " || k === "ArrowUp" || k === "w") S.v = -o.jump; },
      ptr: function (S, el, x, y, type) { if (type === "down") S.v = -o.jump; },
      bot: function (S) { var nx = null; S.p.forEach(function (p) { if (p.x + 30 > 100 && (!nx || p.x < nx.x)) nx = p; }); var ty = nx ? nx.gy + 10 : H / 2; if (S.y > ty && S.v > -0.05) S.v = -o.jump; },
      update: function (S, el, dt) { S.t += dt; S.v = Math.min(S.v + o.g * dt, 0.55); S.y += S.v * dt; S.sp += dt; if (S.sp > 1500) { S.sp = 0; S.p.push({ x: W + 30, gy: ri(130, H - 130), n: false }); }
        var spd = o.sp * (1 + S.t / 90000); S.gap = Math.max(o.gapMin, o.gap - S.t / 400); var dead = false;
        S.p.forEach(function (p) { p.x -= spd * dt / 16; if (!p.n && p.x < 86) { p.n = true; S.n++; sc(el, S.n); } if (Math.abs(p.x - 110) < 36 && Math.abs(S.y - p.gy) > S.gap / 2 - 12) dead = true; }); S.p = S.p.filter(function (p) { return p.x > -60; }); if (S.y < 6 || S.y > H - 6) dead = true; if (dead) el.over(); },
      draw: function (c, S, el) { bg(c, o.t, o.b, S.t); S.p.forEach(function (p) { gl(c, o.b2, 12); c.fillStyle = o.b2; c.globalAlpha = 0.9; c.fillRect(p.x - 24, 0, 48, p.gy - S.gap / 2); c.fillRect(p.x - 24, p.gy + S.gap / 2, 48, H); c.globalAlpha = 1; ng(c); });
        c.save(); c.translate(110, S.y); c.rotate(cl(S.v * 1.6, -0.5, 0.7)); gl(c, o.a, 18); c.fillStyle = o.a; c.beginPath(); c.moveTo(16, 0); c.lineTo(-12, -11); c.lineTo(-6, 0); c.lineTo(-12, 11); c.closePath(); c.fill(); c.restore(); ng(c); hud(c, el); } }; }

    // 4. STACK
    function eStack(o) { return { color: o.a, div: 3,
      init: function (S) { S.b = [{ x: W / 2 - 100, w: 200 }]; S.cur = { x: 0, w: 200 }; S.dir = 1; S.sp = o.sp; S.n = 0; S.t = 0; S.fall = []; S.cd = 0; },
      drop: function (S, el) { var prev = S.b[S.b.length - 1], cur = S.cur, l = Math.max(prev.x, cur.x), r = Math.min(prev.x + prev.w, cur.x + cur.w), w = r - l; if (w <= 2) { S.fall.push({ x: cur.x, w: cur.w, y: 0, v: 0 }); S.over = true; return el.over(); }
        if (Math.abs(cur.x - prev.x) < 5) { l = prev.x; w = prev.w; } else { if (cur.x < l) S.fall.push({ x: cur.x, w: l - cur.x, y: 0, v: 0 }); if (cur.x + cur.w > r) S.fall.push({ x: r, w: cur.x + cur.w - r, y: 0, v: 0 }); }
        S.b.push({ x: l, w: w }); S.n++; sc(el, S.n); S.cur = { x: S.dir > 0 ? 0 : W - w, w: w }; S.sp = o.sp + S.n * 0.14; },
      key: function (S, el, k) { if (k === " " || k === "Enter" || k === "ArrowDown") this.drop(S, el); },
      ptr: function (S, el, x, y, type) { if (type === "down") this.drop(S, el); },
      bot: function (S, el, dt) { S.cd -= dt; var prev = S.b[S.b.length - 1]; if (S.cd <= 0 && Math.abs(S.cur.x - prev.x) < 2 + S.sp) { S.cd = 400; this.drop(S, el); } },
      update: function (S, el, dt) { S.t += dt; S.cur.x += S.dir * S.sp * dt / 16; if (S.cur.x < 0) { S.cur.x = 0; S.dir = 1; } if (S.cur.x + S.cur.w > W) { S.cur.x = W - S.cur.w; S.dir = -1; } S.fall.forEach(function (f) { f.v += 0.0012 * dt; f.y += f.v * dt; }); S.fall = S.fall.filter(function (f) { return f.y < 400; }); },
      draw: function (c, S, el) { bg(c, o.t, o.b, S.t); var cam = Math.max(0, (S.b.length - 9) * 24); var self = this; S.b.forEach(function (b, i) { var y = H - 40 - i * 24 + cam; c.fillStyle = "hsl(" + ((o.h0 + i * o.dh) % 360) + " 80% 58%)"; gl(c, c.fillStyle, 8); rr(c, b.x, y, b.w, 20, 4); c.fill(); }); ng(c);
        var cy = H - 40 - S.b.length * 24 + cam; if (!S.over) { c.fillStyle = "hsl(" + ((o.h0 + S.b.length * o.dh) % 360) + " 90% 66%)"; gl(c, c.fillStyle, 14); rr(c, S.cur.x, cy, S.cur.w, 20, 4); c.fill(); ng(c); }
        c.fillStyle = "rgba(255,255,255,0.35)"; S.fall.forEach(function (f) { c.fillRect(f.x, cy + f.y, f.w, 20); }); hud(c, el); } }; }

    // 5. WHACK
    function eWhack(o) { return { color: o.a,
      init: function (S) { S.tg = []; S.sp = 0; S.t = 0; S.lives = 3; S.n = 0; S.fx = []; S.bt = 0; },
      hit: function (S, el, t) { if (t.bomb) { S.lives--; S.fx.push({ x: t.x, y: t.y, a: 1, c: "#ff4d5e" }); } else { S.n++; sc(el, S.n); S.fx.push({ x: t.x, y: t.y, a: 1, c: o.a }); } t.dead = true; },
      ptr: function (S, el, x, y, type) { if (type !== "down") return; for (var i = S.tg.length - 1; i >= 0; i--) { var t = S.tg[i]; if (!t.dead && Math.hypot(t.x - x, t.y - y) < t.r + 8) { this.hit(S, el, t); break; } } if (S.lives <= 0) el.over(); },
      bot: function (S, el, dt) { S.bt += dt; if (S.bt > 520) { S.bt = 0; var t = S.tg.filter(function (q) { return !q.bomb && !q.dead; })[0]; if (t) this.hit(S, el, t); } },
      update: function (S, el, dt) { S.t += dt; S.sp += dt; if (S.sp > Math.max(380, 900 - S.t / 50)) { S.sp = 0; S.tg.push({ x: ri(60, W - 60), y: ri(90, H - 70), r: 32, life: 0, max: Math.max(900, 1700 - S.t / 40), bomb: !!o.bomb && R() < 0.22 }); }
        S.tg.forEach(function (t) { t.life += dt; if (t.life > t.max && !t.bomb && !t.dead) { S.lives--; t.dead = true; } if (t.life > t.max) t.dead = true; }); S.tg = S.tg.filter(function (t) { return !t.dead; }); S.fx.forEach(function (f) { f.a -= dt / 400; }); S.fx = S.fx.filter(function (f) { return f.a > 0; }); if (S.lives <= 0) el.over(); },
      draw: function (c, S, el) { bg(c, o.t, o.b, S.t); S.tg.forEach(function (t) { var p = t.life / t.max, col = t.bomb ? "#ff4d5e" : o.a, r = t.r * (0.6 + 0.4 * Math.min(1, t.life / 160)); gl(c, col, 16);
          if (o.shape === "eye") { c.fillStyle = t.bomb ? "#2a0a10" : "#f5f5f5"; c.beginPath(); c.ellipse(t.x, t.y, r, t.bomb ? r * 0.2 : r * 0.6, 0, 0, TAU); c.fill(); if (!t.bomb) { c.fillStyle = o.a; c.beginPath(); c.arc(t.x, t.y, r * 0.4, 0, TAU); c.fill(); c.fillStyle = "#000"; c.beginPath(); c.arc(t.x, t.y, r * 0.18, 0, TAU); c.fill(); } else { c.strokeStyle = col; c.lineWidth = 3; c.stroke(); } }
          else if (o.shape === "fly") { c.fillStyle = col; c.globalAlpha = 0.55 + 0.45 * Math.sin(S.t / 80 + t.x); c.beginPath(); c.arc(t.x, t.y, r * 0.4, 0, TAU); c.fill(); c.globalAlpha = 0.5; c.beginPath(); c.ellipse(t.x - r * 0.4, t.y - r * 0.3, r * 0.4, r * 0.18, -0.5, 0, TAU); c.ellipse(t.x + r * 0.4, t.y - r * 0.3, r * 0.4, r * 0.18, 0.5, 0, TAU); c.fill(); c.globalAlpha = 1; }
          else if (o.shape === "bubble") { c.strokeStyle = col; c.lineWidth = 3; c.fillStyle = "rgba(255,255,255,0.08)"; c.beginPath(); c.arc(t.x, t.y, r, 0, TAU); c.fill(); c.stroke(); c.fillStyle = "rgba(255,255,255,0.6)"; c.beginPath(); c.arc(t.x - r * 0.35, t.y - r * 0.35, r * 0.18, 0, TAU); c.fill(); }
          else { var g = c.createRadialGradient(t.x - r * 0.3, t.y - r * 0.3, 2, t.x, t.y, r); g.addColorStop(0, "#fff"); g.addColorStop(0.4, col); g.addColorStop(1, "rgba(0,0,0,0.5)"); c.fillStyle = g; c.beginPath(); c.arc(t.x, t.y, r, 0, TAU); c.fill(); }
          ng(c); c.strokeStyle = "rgba(255,255,255,0.7)"; c.lineWidth = 3; c.beginPath(); c.arc(t.x, t.y, t.r + 7, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - p)); c.stroke(); });
        S.fx.forEach(function (f) { c.globalAlpha = f.a; c.strokeStyle = f.c; c.lineWidth = 3; c.beginPath(); c.arc(f.x, f.y, 20 + (1 - f.a) * 40, 0, TAU); c.stroke(); }); c.globalAlpha = 1;
        for (var i = 0; i < 3; i++) { c.globalAlpha = i < S.lives ? 1 : 0.2; c.fillStyle = o.a; c.beginPath(); c.arc(18 + i * 18, 18, 6, 0, TAU); c.fill(); } c.globalAlpha = 1; hud(c, el); } }; }

    // 6. SHOOT
    function eShoot(o) { return { color: o.a,
      init: function (S) { S.x = W / 2; S.tx = W / 2; S.b = []; S.e = []; S.sp = 0; S.fire = 0; S.t = 0; S.lives = 3; S.n = 0; S.fx = []; },
      key: function (S, el, k) { var m = { ArrowLeft: -60, ArrowRight: 60, a: -60, d: 60 }[k]; if (m) S.tx = cl(S.tx + m, 24, W - 24); },
      ptr: function (S, el, x) { steer(S, el, x); },
      bot: function (S) { var t = null; S.e.forEach(function (e) { if (!t || e.y > t.y) t = e; }); S.tx = t ? t.x : W / 2; },
      update: function (S, el, dt) { S.t += dt; S.x += (S.tx - S.x) * 0.3; S.fire += dt; if (S.fire > o.rof) { S.fire = 0; S.b.push({ x: S.x, y: H - 70 }); } S.sp += dt; if (S.sp > Math.max(320, 950 - S.t / 45)) { S.sp = 0; S.e.push({ x: ri(30, W - 30), y: -20, v: 0.06 + S.t / 900000, hp: R() < o.tough ? 2 : 1, ph: R() * 6 }); }
        S.b.forEach(function (b) { b.y -= 0.55 * dt; }); S.b = S.b.filter(function (b) { return b.y > -10; });
        S.e.forEach(function (e) { e.y += e.v * dt * 3; e.x += Math.sin(S.t / 400 + e.ph) * o.sway; S.b.forEach(function (b) { if (!b.d && Math.hypot(b.x - e.x, b.y - e.y) < 20) { b.d = true; e.hp--; if (e.hp <= 0) { e.dead = true; S.n++; sc(el, S.n); S.fx.push({ x: e.x, y: e.y, a: 1 }); } } }); if (!e.dead && e.y > H - 40) { e.dead = true; S.lives--; } if (!e.dead && Math.hypot(e.x - S.x, e.y - (H - 55)) < 26) { e.dead = true; S.lives--; } });
        S.b = S.b.filter(function (b) { return !b.d; }); S.e = S.e.filter(function (e) { return !e.dead; }); S.fx.forEach(function (f) { f.a -= dt / 350; }); S.fx = S.fx.filter(function (f) { return f.a > 0; }); if (S.lives <= 0) el.over(); },
      draw: function (c, S, el) { bg(c, o.t, o.b, S.t); gl(c, o.bc, 10); c.fillStyle = o.bc; S.b.forEach(function (b) { c.fillRect(b.x - 2, b.y - 8, 4, 14); }); ng(c);
        S.e.forEach(function (e) { gl(c, o.b2, 14); c.fillStyle = e.hp > 1 ? "#fff" : o.b2; if (o.es === "tri") { c.beginPath(); c.moveTo(e.x, e.y + 16); c.lineTo(e.x - 16, e.y - 12); c.lineTo(e.x + 16, e.y - 12); c.closePath(); c.fill(); } else if (o.es === "crab") { c.beginPath(); c.ellipse(e.x, e.y, 18, 11, 0, 0, TAU); c.fill(); c.fillRect(e.x - 22, e.y - 3, 8, 3); c.fillRect(e.x + 14, e.y - 3, 8, 3); } else { c.beginPath(); c.arc(e.x, e.y, 15, 0, TAU); c.fill(); } }); ng(c);
        S.fx.forEach(function (f) { c.globalAlpha = f.a; c.strokeStyle = o.b2; c.lineWidth = 3; c.beginPath(); c.arc(f.x, f.y, 10 + (1 - f.a) * 30, 0, TAU); c.stroke(); }); c.globalAlpha = 1;
        gl(c, o.a, 18); c.fillStyle = o.a; c.beginPath(); c.moveTo(S.x, H - 80); c.lineTo(S.x - 17, H - 40); c.lineTo(S.x, H - 50); c.lineTo(S.x + 17, H - 40); c.closePath(); c.fill(); ng(c);
        for (var i = 0; i < 3; i++) { c.globalAlpha = i < S.lives ? 1 : 0.2; c.fillStyle = o.a; c.beginPath(); c.arc(18 + i * 18, 18, 6, 0, TAU); c.fill(); } c.globalAlpha = 1; hud(c, el); } }; }

    // 7. HOP
    function eHop(o) { return { color: o.a,
      init: function (S) { S.fy = H - 90; S.cy = 90; S.y = S.fy - 28; S.vy = 0; S.g = 1; S.ob = []; S.sp = 0; S.t = 0; S.dist = 0; S.nx = 900; },
      act: function (S) { if (o.flip) { S.g = -S.g; S.vy = 0; } else if (S.y >= S.fy - 28 - 1) S.vy = -o.jump; },
      key: function (S, el, k) { if (k === " " || k === "ArrowUp" || k === "w") this.act(S); },
      ptr: function (S, el, x, y, type) { if (type === "down") this.act(S); },
      bot: function (S) { var spd = 0.28 * (1 + S.t / 60000), n = null; S.ob.forEach(function (b) { if (b.x + b.w > 90 && (!n || b.x < n.x)) n = b; }); if (!n) return; var d = n.x - 118; if (o.flip) { var mine = (S.g > 0) === !n.top; if (mine && d < 150 * spd / 0.28 && d > 0) this.act(S); } else if (d < 150 * spd / 0.28 && d > 0 && S.y >= S.fy - 29) this.act(S); },
      update: function (S, el, dt) { S.t += dt; var spd = 0.28 * (1 + S.t / 60000); S.dist += spd * dt; S.vy += o.grav * S.g * dt; S.y += S.vy * dt; var lo = S.cy, hi = S.fy - 28; if (!o.flip) { if (S.y > hi) { S.y = hi; S.vy = 0; } if (S.y < -40) S.y = -40; } else { if (S.y > hi) { S.y = hi; S.vy = 0; } if (S.y < lo) { S.y = lo; S.vy = 0; } }
        S.sp += dt; if (S.sp > S.nx) { S.sp = 0; S.nx = ri(850, 1500) / (1 + S.t / 90000); var top = o.flip && R() < 0.5; S.ob.push({ x: W + 20, w: ri(22, 34), h: ri(30, o.flip ? 52 : 58), top: top }); }
        var dead = false; S.ob.forEach(function (b) { b.x -= spd * dt; var oy = b.top ? S.cy : S.fy - b.h; if (90 + 26 > b.x + 4 && 90 + 2 < b.x + b.w - 4 && S.y + 26 > oy + 4 && S.y + 2 < oy + b.h - 4) dead = true; }); S.ob = S.ob.filter(function (b) { return b.x > -60; }); sc(el, Math.floor(S.dist / 30)); if (dead) el.over(); },
      draw: function (c, S, el) { bg(c, o.t, o.b, S.t * 2); c.fillStyle = "rgba(255,255,255,0.12)"; c.fillRect(0, S.fy, W, H - S.fy); if (o.flip) c.fillRect(0, 0, W, S.cy); c.fillStyle = o.a; c.fillRect(0, S.fy - 2, W, 2); if (o.flip) c.fillRect(0, S.cy, W, 2);
        c.fillStyle = "rgba(255,255,255,0.2)"; for (var i = 0; i < 12; i++) c.fillRect(((i * 60 - S.dist * 0.9) % W + W) % W, S.fy + 14, 22, 3);
        gl(c, o.b2, 12); c.fillStyle = o.b2; S.ob.forEach(function (b) { var oy = b.top ? S.cy : S.fy - b.h; c.beginPath(); if (o.sp === "block") { rr(c, b.x, oy, b.w, b.h, 4); c.fill(); } else if (b.top) { c.moveTo(b.x, oy); c.lineTo(b.x + b.w, oy); c.lineTo(b.x + b.w / 2, oy + b.h); c.closePath(); c.fill(); } else { c.moveTo(b.x, oy + b.h); c.lineTo(b.x + b.w, oy + b.h); c.lineTo(b.x + b.w / 2, oy); c.closePath(); c.fill(); } }); ng(c);
        c.save(); c.translate(90 + 13, S.y + 13); c.rotate(o.flip ? 0 : S.vy * 1.2); gl(c, o.a, 16); c.fillStyle = o.a; rr(c, -13, -13, 26, 26, 6); c.fill(); c.fillStyle = "#000"; c.fillRect(2, -6, 4, 8); c.restore(); ng(c); hud(c, el); } }; }

    // 8. MERGE (2048)
    function eMerge() { var COLS = ["#2a2f36", "#2f6a4a", "#3f8a3f", "#7fb317", "#d3f82b", "#ffd24a", "#ffa14a", "#ff6b6b", "#ff6bd6", "#b58cff", "#7ec8e3", "#ffffff"];
      function add(S) { var e = []; for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) if (!S.g[y][x]) e.push([x, y]); if (!e.length) return; var p = e[ri(0, e.length - 1)]; S.g[p[1]][p[0]] = R() < 0.88 ? 2 : 4; }
      function slide(line, S) { var a = line.filter(function (v) { return v; }), out = []; for (var i = 0; i < a.length; i++) { if (a[i] === a[i + 1]) { out.push(a[i] * 2); S.pts += a[i] * 2; i++; } else out.push(a[i]); } while (out.length < 4) out.push(0); return out; }
      function move(S, el, dir) { if (S.over) return false; var before = JSON.stringify(S.g), g = S.g; for (var i = 0; i < 4; i++) { var line = dir === 0 ? g[i].slice() : dir === 1 ? g[i].slice().reverse() : dir === 2 ? g.map(function (r) { return r[i]; }) : g.map(function (r) { return r[i]; }).reverse(); var o = slide(line, S); if (dir === 1) o.reverse(); if (dir === 3) o.reverse(); if (dir < 2) g[i] = o; else for (var y = 0; y < 4; y++) g[y][i] = o[y]; }
        if (JSON.stringify(g) === before) return false; add(S); sc(el, S.pts); var can = false; for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) { if (!g[y][x] || (x < 3 && g[y][x] === g[y][x + 1]) || (y < 3 && g[y][x] === g[y + 1][x])) can = true; } if (!can) { S.over = true; el.over(); } return true; }
      return { color: "#d3f82b", div: 300,
        init: function (S) { S.g = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; S.pts = 0; S.bt = 0; S.bi = 0; add(S); add(S); },
        key: function (S, el, k) { var m = { ArrowLeft: 0, ArrowRight: 1, ArrowUp: 2, ArrowDown: 3, a: 0, d: 1, w: 2, s: 3 }[k]; if (m != null) move(S, el, m); },
        ptr: function (S, el, x, y, type) { if (type === "down") { S.px = x; S.py = y; } else if (type === "up" && S.px != null) { var dx = x - S.px, dy = y - S.py; if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) move(S, el, Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 0 : 1) : (dy < 0 ? 2 : 3)); S.px = null; } },
        bot: function (S, el, dt) { S.bt += dt; if (S.bt > 230) { S.bt = 0; var order = [3, 0, 3, 1, 2]; for (var k = 0; k < 5; k++) { if (move(S, el, order[(S.bi + k) % 5])) { S.bi = (S.bi + k + 1) % 5; return; } } } },
        update: function () {},
        draw: function (c, S, el) { bg(c, "#0a0d12", "#06080a", 0); var s = 98, gap = 8, ox = (W - (4 * s + 3 * gap)) / 2, oy = 60; for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) { var v = S.g[y][x], i = v ? Math.min(11, Math.log2(v)) : 0; c.fillStyle = COLS[i]; if (v) gl(c, COLS[i], i > 3 ? 14 : 0); rr(c, ox + x * (s + gap), oy + y * (s + gap), s, s, 12); c.fill(); ng(c); if (v) txt(c, String(v), ox + x * (s + gap) + s / 2, oy + y * (s + gap) + s / 2, v > 999 ? 28 : 36, i > 3 && i < 11 ? "#0a0a0a" : "#fff"); } txt(c, "Score " + S.pts, W / 2, 30, 20, "rgba(255,255,255,0.6)"); } }; }

    // 9. LANES (rhythm)
    function eLanes(o) { var n = o.lanes, ZY = H - 80; return { color: o.cols[0],
      init: function (S) { S.nt = []; S.sp = 0; S.t = 0; S.combo = 0; S.miss = 0; S.pts = 0; S.fl = []; for (var i = 0; i < n; i++) S.fl.push(0); },
      hit: function (S, el, l) { var best = null; S.nt.forEach(function (q) { if (q.l === l && !q.d && Math.abs(q.y - ZY) < 44 && (!best || Math.abs(q.y - ZY) < Math.abs(best.y - ZY))) best = q; }); S.fl[l] = 1; if (best) { var d = Math.abs(best.y - ZY); best.d = true; S.combo++; S.pts += (d < 16 ? 3 : d < 30 ? 2 : 1) * (1 + Math.floor(S.combo / 8)); sc(el, S.pts); } else S.combo = 0; },
      key: function (S, el, k) { var i = o.keys.indexOf(String(k).toLowerCase()); if (i < 0) i = ["ArrowLeft", "ArrowDown", "ArrowUp", "ArrowRight"].slice(0, n).indexOf(k); if (i >= 0) this.hit(S, el, i); },
      ptr: function (S, el, x, y, type) { if (type === "down") this.hit(S, el, cl(Math.floor(x / (W / n)), 0, n - 1)); },
      bot: function (S, el) { var self = this; S.nt.forEach(function (q) { if (!q.d && Math.abs(q.y - ZY) < 9) self.hit(S, el, q.l); }); },
      update: function (S, el, dt) { S.t += dt; var beat = 60000 / o.bpm; S.sp += dt; if (S.sp >= beat) { S.sp -= beat; if (R() < 0.85) { S.nt.push({ l: ri(0, n - 1), y: -20 }); if (R() < 0.15) S.nt.push({ l: ri(0, n - 1), y: -20 }); } } var v = o.v * (1 + S.t / 140000);
        S.nt.forEach(function (q) { q.y += v * dt / 16; if (!q.d && q.y > ZY + 48) { q.d = true; S.miss++; S.combo = 0; } }); S.nt = S.nt.filter(function (q) { return !q.d || q.y < ZY; }); S.nt = S.nt.filter(function (q) { return q.y < H + 30 && !(q.d && q.y > ZY - 2 && false); }); for (var i = 0; i < n; i++) S.fl[i] = Math.max(0, S.fl[i] - dt / 220); if (S.miss >= 8) el.over(); },
      draw: function (c, S, el) { bg(c, o.t, o.b, S.t); var w = W / n; for (var i = 0; i < n; i++) { c.fillStyle = "rgba(255,255,255," + (0.03 + S.fl[i] * 0.18) + ")"; c.fillRect(i * w, 0, w, H); c.fillStyle = "rgba(255,255,255,0.08)"; c.fillRect(i * w, 0, 1, H); } gl(c, o.cols[0], 14); c.fillStyle = o.cols[0]; c.fillRect(0, ZY - 1, W, 3); ng(c);
        S.nt.forEach(function (q) { if (q.d) return; var col = o.cols[q.l % o.cols.length]; gl(c, col, 12); c.fillStyle = col; rr(c, q.l * w + 10, q.y - 11, w - 20, 22, 8); c.fill(); }); ng(c);
        for (var j = 0; j < n; j++) { c.strokeStyle = o.cols[j % o.cols.length]; c.globalAlpha = 0.5 + S.fl[j] * 0.5; c.lineWidth = 3; rr(c, j * w + 10, ZY + 10, w - 20, 34, 10); c.stroke(); txt(c, o.keys[j].toUpperCase(), j * w + w / 2, ZY + 28, 16, o.cols[j % o.cols.length]); c.globalAlpha = 1; }
        if (S.combo > 3) txt(c, S.combo + " combo", W / 2, 70, 22, o.cols[0]); for (var m = 0; m < 8; m++) { c.fillStyle = m < S.miss ? "#ff4d5e" : "rgba(255,255,255,0.15)"; c.fillRect(14 + m * 12, 14, 8, 4); } hud(c, el); } }; }

    // 10. PONG
    function ePong(o) { return { color: o.a,
      init: function (S) { S.px = W / 2; S.tx = W / 2; S.ax = W / 2; S.n = 0; S.t = 0; S.bl = []; for (var i = 0; i < o.balls; i++) S.bl.push({ x: W / 2 + i * 30, y: H / 2, vx: (i ? -1 : 1) * 1.6, vy: 2.6 }); },
      key: function (S, el, k) { var m = { ArrowLeft: -60, ArrowRight: 60, a: -60, d: 60 }[k]; if (m) S.tx = cl(S.tx + m, 50, W - 50); },
      ptr: function (S, el, x) { S.tx = cl(x, 50, W - 50); },
      bot: function (S) { var t = null; S.bl.forEach(function (b) { if (b.vy > 0 && (!t || b.y > t.y)) t = b; }); S.tx = cl(t ? t.x : W / 2, 50, W - 50); },
      update: function (S, el, dt) { S.t += dt; var k = dt / 16; S.px += (S.tx - S.px) * 0.35; var near = null; S.bl.forEach(function (b) { if (b.vy < 0 && (!near || b.y < near.y)) near = b; }); if (near) { var sp = 2.3 + S.n * 0.025; S.ax += cl(near.x - S.ax, -sp * k, sp * k); }
        S.bl.forEach(function (b) { b.x += b.vx * k; b.y += b.vy * k; if (b.x < 8) { b.x = 8; b.vx = Math.abs(b.vx); } if (b.x > W - 8) { b.x = W - 8; b.vx = -Math.abs(b.vx); }
          if (b.y < 44 && b.vy < 0) { if (Math.abs(b.x - S.ax) < 54) { b.vy = Math.abs(b.vy); b.vx += (b.x - S.ax) * 0.05; } else if (b.y < 0) { S.n += 5; sc(el, S.n); b.x = W / 2; b.y = H / 2; b.vy = 2.6; b.vx = (R() - 0.5) * 3; } }
          if (b.y > H - 40 && b.vy > 0 && b.y < H - 20) { if (Math.abs(b.x - S.px) < 58) { b.vy = -Math.abs(b.vy) * 1.04; b.vx += (b.x - S.px) * 0.07; b.vx = cl(b.vx, -6, 6); S.n++; sc(el, S.n); } } if (b.y > H + 10) S.dead = true; }); if (S.dead) el.over(); },
      draw: function (c, S, el) { bg(c, o.t, o.b, S.t); c.strokeStyle = "rgba(255,255,255,0.1)"; c.setLineDash([8, 10]); c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke(); c.setLineDash([]); gl(c, o.b2, 12); c.fillStyle = o.b2; rr(c, S.ax - 52, 28, 104, 10, 5); c.fill(); gl(c, o.a, 14); c.fillStyle = o.a; rr(c, S.px - 58, H - 38, 116, 10, 5); c.fill(); S.bl.forEach(function (b, i) { c.fillStyle = i ? o.b2 : "#fff"; c.beginPath(); c.arc(b.x, b.y, 8, 0, TAU); c.fill(); }); ng(c); hud(c, el); } }; }

    // 11. STROOP
    function eStroop() { var C = [["RED", "#ff4d6d"], ["BLUE", "#4a9eff"], ["GREEN", "#3fd07d"], ["GOLD", "#ffd24a"]];
      function q(S) { S.w = ri(0, 3); S.ink = R() < 0.65 ? (S.w + ri(1, 3)) % 4 : S.w; S.qt = 0; }
      return { color: "#4a9eff",
        init: function (S) { S.time = 30000; S.n = 0; S.wr = 0; S.t = 0; q(S); },
        pick: function (S, el, i) { if (i === S.ink) { S.n++; sc(el, S.n); S.time += 600; } else { S.wr++; S.time -= 2000; } if (S.wr >= 3) return el.over(); q(S); },
        key: function (S, el, k) { var i = "1234".indexOf(k); if (i >= 0) this.pick(S, el, i); },
        ptr: function (S, el, x, y, type) { if (type === "down" && y > H - 170) this.pick(S, el, cl(Math.floor(x / (W / 4)), 0, 3)); },
        bot: function (S, el, dt) { if (S.qt > 650) { if (R() < 0.9) this.pick(S, el, S.ink); else this.pick(S, el, (S.ink + 1) % 4); } },
        update: function (S, el, dt) { S.t += dt; S.qt += dt; S.time -= dt; if (S.time <= 0) el.over(); },
        draw: function (c, S, el) { bg(c, "#0a0d16", "#05060a", S.t); bar(c, 40, 26, W - 80, 8, S.time / 30000, "#4a9eff"); txt(c, "Pick the INK color", W / 2, 70, 18, "rgba(255,255,255,0.55)"); gl(c, C[S.ink][1], 24); txt(c, C[S.w][0], W / 2, 200, 96, C[S.ink][1]); ng(c);
          for (var i = 0; i < 4; i++) { var cx = W * (i + 0.5) / 4, cy = H - 100; gl(c, C[i][1], 14); c.fillStyle = C[i][1]; c.beginPath(); c.arc(cx, cy, 40, 0, TAU); c.fill(); ng(c); txt(c, String(i + 1), cx, cy, 22, "#0a0a0a"); } for (var m = 0; m < 3; m++) { c.fillStyle = m < S.wr ? "#ff4d5e" : "rgba(255,255,255,0.15)"; c.fillRect(14 + m * 14, 14, 10, 4); } hud(c, el); } }; }

    // 12. N-BACK
    function eNback() { function sym(c, i, x, y, r, col) { c.fillStyle = col; c.beginPath(); if (i === 0) c.arc(x, y, r, 0, TAU); else if (i === 1) c.rect(x - r, y - r, r * 2, r * 2); else if (i === 2) poly(c, x, y, r * 1.2, 3, 0); else if (i === 3) poly(c, x, y, r * 1.3, 4, Math.PI / 4); else if (i === 4) star(c, x, y, r * 1.3, 5); else poly(c, x, y, r * 1.2, 6, 0); c.fill(); }
      return { color: "#b58cff",
        init: function (S) { S.prev = -1; S.cur = -1; S.t = 0; S.tk = 1400; S.n = 0; S.wr = 0; S.pressed = false; S.isM = false; S.st = 1000; S.hist = []; },
        press: function (S, el) { if (S.pressed || S.cur < 0) return; S.pressed = true; if (S.isM) { S.n++; sc(el, S.n); S.ok = 1; } else { S.wr++; S.ok = -1; if (S.wr >= 3) el.over(); } },
        key: function (S, el, k) { if (k === " " || k === "Enter") this.press(S, el); },
        ptr: function (S, el, x, y, type) { if (type === "down") this.press(S, el); },
        bot: function (S, el) { if (S.isM && !S.pressed && S.st > 420) this.press(S, el); },
        update: function (S, el, dt) { S.t += dt; S.st += dt; if (S.st >= S.tk) { if (S.isM && !S.pressed && S.cur >= 0) { S.wr++; S.ok = -1; if (S.wr >= 3) return el.over(); } S.st = 0; S.prev = S.cur; S.cur = (S.prev >= 0 && R() < 0.35) ? S.prev : ri(0, 5); S.isM = S.cur === S.prev; S.pressed = false; S.ok = 0; S.tk = Math.max(900, 1400 - S.n * 20); } },
        draw: function (c, S, el) { bg(c, "#100a1c", "#07050c", S.t); txt(c, "Same as the one before?", W / 2, 70, 20, "rgba(255,255,255,0.6)"); if (S.cur >= 0) { gl(c, "#b58cff", 24); sym(c, S.cur, W / 2, 230, 56, "#b58cff"); ng(c); } bar(c, 80, 330, W - 160, 6, 1 - S.st / S.tk, "rgba(255,255,255,0.4)"); var col = S.ok > 0 ? "#3fd07d" : S.ok < 0 ? "#ff4d5e" : "#b58cff"; gl(c, col, 16); c.fillStyle = col; rr(c, W / 2 - 110, H - 100, 220, 60, 30); c.fill(); ng(c); txt(c, "MATCH  (space)", W / 2, H - 70, 20, "#0a0a0a"); for (var m = 0; m < 3; m++) { c.fillStyle = m < S.wr ? "#ff4d5e" : "rgba(255,255,255,0.15)"; c.fillRect(14 + m * 14, 14, 10, 4); } hud(c, el); } }; }

    // 13. ODD ONE OUT
    function eOdd(o) { function round(S) { S.nn = Math.min(7, 2 + Math.floor((S.lv + 1) / 2)); S.odd = ri(0, S.nn * S.nn - 1); S.h = ri(0, 360); S.tl = Math.max(2600, 7000 - S.lv * 170); S.left = S.tl; S.qt = 0; }
      return { color: o.a,
        init: function (S) { S.lv = 1; S.t = 0; round(S); },
        tap: function (S, el, i) { if (i === S.odd) { S.lv++; sc(el, S.lv - 1); round(S); } else el.over(); },
        ptr: function (S, el, x, y, type) { if (type !== "down") return; var s = 380 / S.nn, ox = 50, oy = 80, cx = Math.floor((x - ox) / s), cy = Math.floor((y - oy) / s); if (cx >= 0 && cy >= 0 && cx < S.nn && cy < S.nn) this.tap(S, el, cy * S.nn + cx); },
        bot: function (S, el) { if (S.qt > 700) this.tap(S, el, S.odd); },
        update: function (S, el, dt) { S.t += dt; S.qt += dt; S.left -= dt; if (S.left <= 0) el.over(); },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); bar(c, 50, 28, W - 100, 8, S.left / S.tl, o.a); txt(c, "Tap the odd one out", W / 2, 58, 16, "rgba(255,255,255,0.55)"); var s = 380 / S.nn, g = 6;
          for (var i = 0; i < S.nn * S.nn; i++) { var x = 50 + (i % S.nn) * s, y = 80 + Math.floor(i / S.nn) * s, odd = i === S.odd;
            if (o.mode === "shape") { c.fillStyle = "hsl(" + S.h + " 70% 62%)"; poly(c, x + s / 2, y + s / 2, (s - g) * 0.42, odd ? 6 : 5, 0); c.fill(); } else { var hh = S.h, ll = 58; if (odd) { if (o.mode === "fine") ll += Math.max(2.5, 13 - S.lv * 0.6); else hh += Math.max(7, 42 - S.lv * 2.4); } c.fillStyle = "hsl(" + hh + " 70% " + ll + "%)"; rr(c, x + g / 2, y + g / 2, s - g, s - g, 10); c.fill(); } } hud(c, el); } }; }

    // 14. MATH
    function eMath(o) { function q(S) { var r = 6 + S.lv * 2, a, b, ans, s; var op = o.ops[ri(0, o.ops.length - 1)]; if (op === "x") { a = ri(2, Math.min(12, 4 + Math.floor(S.lv / 2))); b = ri(2, 9); ans = a * b; s = a + " × " + b; } else if (op === "-") { a = ri(5, r + 10); b = ri(1, a); ans = a - b; s = a + " − " + b; } else { a = ri(2, r + 8); b = ri(2, r + 8); ans = a + b; s = a + " + " + b; } var opts = [ans]; while (opts.length < 3) { var w = ans + ri(-4, 4); if (w !== ans && w >= 0 && opts.indexOf(w) < 0) opts.push(w); } opts.sort(function () { return R() - 0.5; }); S.q = s; S.ans = ans; S.opts = opts; S.tl = Math.max(1800, 5200 - S.lv * 130); S.left = S.tl; S.qt = 0; }
      return { color: o.a,
        init: function (S) { S.lv = 0; S.t = 0; q(S); },
        pick: function (S, el, i) { if (S.opts[i] === S.ans) { S.lv++; sc(el, S.lv); q(S); } else el.over(); },
        key: function (S, el, k) { var i = "123".indexOf(k); if (i < 0) i = ["ArrowLeft", "ArrowDown", "ArrowRight"].indexOf(k); if (i >= 0) this.pick(S, el, i); },
        ptr: function (S, el, x, y, type) { if (type === "down" && y > H - 170) this.pick(S, el, cl(Math.floor(x / (W / 3)), 0, 2)); },
        bot: function (S, el) { if (S.qt > 650) this.pick(S, el, S.opts.indexOf(S.ans)); },
        update: function (S, el, dt) { S.t += dt; S.qt += dt; S.left -= dt; if (S.left <= 0) el.over(); },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); bar(c, 50, 28, W - 100, 8, S.left / S.tl, o.a); gl(c, o.a, 20); txt(c, S.q + " = ?", W / 2, 200, 76, "#fff"); ng(c); for (var i = 0; i < 3; i++) { var cx = W * (i + 0.5) / 3; gl(c, o.a, 12); c.strokeStyle = o.a; c.lineWidth = 3; rr(c, cx - 66, H - 130, 132, 80, 18); c.stroke(); ng(c); txt(c, String(S.opts[i]), cx, H - 90, 40, "#fff"); } hud(c, el); } }; }

    // 15. ORBIT
    function eOrbit(o) { var CX = W / 2, CY = 200, CR = 54, LEN = 62, SP = 0.85, TRAVEL = (H - 40 - (CY + CR + LEN)) / SP;
      return { color: o.a,
        init: function (S) { S.rot = 0; S.pins = []; S.shot = null; S.n = 0; S.t = 0; S.dir = 1; S.cd = 0; for (var i = 0; i < o.pre; i++) S.pins.push((i / o.pre) * TAU + R() * 0.25); },
        fire: function (S) { if (!S.shot) S.shot = { y: H - 40 }; },
        key: function (S, el, k) { if (k === " " || k === "ArrowUp") this.fire(S); },
        ptr: function (S, el, x, y, type) { if (type === "down") this.fire(S); },
        w: function (S) { return 0.0016 * (1 + S.n * 0.05) * S.dir * o.spd; },
        bot: function (S, el, dt) { S.cd -= dt; if (S.shot || S.cd > 0) return; var ang = Math.PI / 2 - (S.rot + this.w(S) * TRAVEL), ok = true; S.pins.forEach(function (p) { var d = Math.abs(((p - ang) % TAU + TAU + Math.PI) % TAU - Math.PI); if (d < 0.34) ok = false; }); if (ok) { S.cd = 160; this.fire(S); } },
        update: function (S, el, dt) { S.t += dt; S.rot += this.w(S) * dt; if (o.rev && S.t % 6000 < dt) S.dir = -S.dir; if (S.shot) { S.shot.y -= SP * dt; if (S.shot.y <= CY + CR + LEN) { var a = Math.PI / 2 - S.rot; var hit = S.pins.some(function (p) { return Math.abs(((p - a) % TAU + TAU + Math.PI) % TAU - Math.PI) < 0.24; }); S.shot = null; if (hit) return el.over(); S.pins.push(a); S.n++; sc(el, S.n); } } },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); c.save(); c.translate(CX, CY); c.rotate(S.rot); S.pins.forEach(function (p) { c.save(); c.rotate(p); gl(c, o.a, 8); c.strokeStyle = o.a; c.lineWidth = 3; c.beginPath(); c.moveTo(CR, 0); c.lineTo(CR + LEN - 8, 0); c.stroke(); c.fillStyle = o.a; c.beginPath(); c.arc(CR + LEN, 0, 9, 0, TAU); c.fill(); c.restore(); }); ng(c); c.restore();
          var g = c.createRadialGradient(CX - 14, CY - 14, 4, CX, CY, CR); g.addColorStop(0, "#fff"); g.addColorStop(1, o.b2); gl(c, o.b2, 24); c.fillStyle = g; c.beginPath(); c.arc(CX, CY, CR, 0, TAU); c.fill(); ng(c); txt(c, String(S.n), CX, CY, 34, "#0a0a0a");
          if (S.shot) { c.strokeStyle = o.a; c.lineWidth = 3; c.beginPath(); c.moveTo(CX, S.shot.y); c.lineTo(CX, S.shot.y - LEN + 8); c.stroke(); c.fillStyle = o.a; c.beginPath(); c.arc(CX, S.shot.y - LEN, 9, 0, TAU); c.fill(); } else { c.globalAlpha = 0.5; c.fillStyle = o.a; c.beginPath(); c.arc(CX, H - 40 - LEN, 9, 0, TAU); c.fill(); c.globalAlpha = 1; } hud(c, el); } }; }

    // 16. RECALL
    function eRecall(o) { function lvl(S) { S.g = S.lv < 3 ? 3 : S.lv < 7 ? 4 : 5; S.k = Math.min(S.g * S.g - 2, 2 + S.lv); var all = []; for (var i = 0; i < S.g * S.g; i++) all.push(i); all.sort(function () { return R() - 0.5; }); S.set = all.slice(0, S.k); S.pick = []; S.ph = "show"; S.pt = 0; S.jit = all.map(function () { return [R() - 0.5, R() - 0.5]; }); S.bt = 0;
        S.need = S.set.map(function (i) { return o.mirror ? (Math.floor(i / S.g) * S.g + (S.g - 1 - (i % S.g))) : i; }); }
      function pos(S, i) { var s = 360 / S.g; var x = 60 + (i % S.g) * s + s / 2, y = 90 + Math.floor(i / S.g) * s + s / 2; if (o.stars) { x += S.jit[i][0] * s * 0.5; y += S.jit[i][1] * s * 0.5; } return [x, y, s]; }
      return { color: o.a,
        init: function (S) { S.lv = 1; S.t = 0; lvl(S); },
        tap: function (S, el, i) { if (S.ph !== "input" || S.pick.indexOf(i) >= 0) return; if (S.need.indexOf(i) >= 0) { S.pick.push(i); if (S.pick.length === S.k) { S.lv++; sc(el, S.lv - 1); S.ph = "pause"; S.pt = 0; } } else el.over(); },
        ptr: function (S, el, x, y, type) { if (type !== "down" || S.ph !== "input") return; var best = -1, bd = 1e9; for (var i = 0; i < S.g * S.g; i++) { var p = pos(S, i), d = Math.hypot(p[0] - x, p[1] - y); if (d < p[2] * 0.5 && d < bd) { bd = d; best = i; } } if (best >= 0) this.tap(S, el, best); },
        bot: function (S, el, dt) { if (S.ph === "input") { S.bt += dt; if (S.bt > 420) { S.bt = 0; var n = S.need.filter(function (i) { return S.pick.indexOf(i) < 0; })[0]; if (n != null) this.tap(S, el, n); } } },
        update: function (S, el, dt) { S.t += dt; S.pt += dt; if (S.ph === "show" && S.pt > 700 + S.k * 450) { S.ph = "input"; S.pt = 0; } if (S.ph === "pause" && S.pt > 600) lvl(S); },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); txt(c, S.ph === "show" ? "Watch" : S.ph === "input" ? (o.mirror ? "Tap the mirrored spots" : "Your turn") : "Nice", W / 2, 50, 20, "rgba(255,255,255,0.65)"); if (o.mirror) { c.strokeStyle = "rgba(255,255,255,0.15)"; c.beginPath(); c.moveTo(W / 2, 80); c.lineTo(W / 2, 460); c.stroke(); }
          for (var i = 0; i < S.g * S.g; i++) { var p = pos(S, i), lit = (S.ph === "show" && S.set.indexOf(i) >= 0) || S.pick.indexOf(i) >= 0; if (lit) gl(c, o.a, 20); c.fillStyle = lit ? o.a : "rgba(255,255,255,0.1)"; if (o.stars) { star(c, p[0], p[1], p[2] * 0.3, 5); c.fill(); } else { rr(c, p[0] - p[2] * 0.44, p[1] - p[2] * 0.44, p[2] * 0.88, p[2] * 0.88, 12); c.fill(); } ng(c); } hud(c, el); } }; }

    // 17. CHASE
    function eChase(o) { function orb(S) { S.orb = { x: ri(40, W - 40), y: ri(70, H - 40) }; }
      return { color: o.a,
        init: function (S) { S.p = { x: W / 2, y: H / 2 }; S.tg = { x: W / 2, y: H / 2 }; S.en = [{ x: 40, y: 80, vx: 0.08, vy: 0.06 }]; S.n = 0; S.t = 0; orb(S); },
        key: function (S, el, k) { var m = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60], a: [-60, 0], d: [60, 0], w: [0, -60], s: [0, 60] }[k]; if (m) S.tg = { x: cl(S.tg.x + m[0], 14, W - 14), y: cl(S.tg.y + m[1], 14, H - 14) }; },
        ptr: function (S, el, x, y) { S.tg = { x: cl(x, 14, W - 14), y: cl(y, 14, H - 14) }; },
        bot: function (S) { var best = null, bs = 1e9; for (var a = 0; a < 16; a++) { var ang = (a / 16) * TAU, x = cl(S.p.x + Math.cos(ang) * 70, 14, W - 14), y = cl(S.p.y + Math.sin(ang) * 70, 14, H - 14), sc2 = Math.hypot(x - S.orb.x, y - S.orb.y); S.en.forEach(function (e) { var d = Math.hypot(x - e.x, y - e.y); if (d < 120) sc2 += (120 - d) * 4; }); if (sc2 < bs) { bs = sc2; best = { x: x, y: y }; } } S.tg = best; },
        update: function (S, el, dt) { S.t += dt; var dx = S.tg.x - S.p.x, dy = S.tg.y - S.p.y, d = Math.hypot(dx, dy), st = Math.min(d, 0.3 * dt); if (d > 1) { S.p.x += dx / d * st; S.p.y += dy / d * st; } var sp = (o.seek ? 0.07 : 0.1) + S.n * 0.003; var dead = false;
          S.en.forEach(function (e) { if (o.seek) { var ex = S.p.x - e.x, ey = S.p.y - e.y, ed = Math.hypot(ex, ey) || 1; e.x += ex / ed * Math.min(sp, 0.2) * dt; e.y += ey / ed * Math.min(sp, 0.2) * dt; } else { e.x += e.vx * dt * (1 + S.n * 0.03); e.y += e.vy * dt * (1 + S.n * 0.03); if (e.x < 12 || e.x > W - 12) e.vx = -e.vx; if (e.y < 12 || e.y > H - 12) e.vy = -e.vy; } if (Math.hypot(e.x - S.p.x, e.y - S.p.y) < 22) dead = true; });
          if (Math.hypot(S.orb.x - S.p.x, S.orb.y - S.p.y) < 22) { S.n++; sc(el, S.n); orb(S); if (S.n % 3 === 0 && S.en.length < 6) S.en.push({ x: R() < 0.5 ? 20 : W - 20, y: R() < 0.5 ? 60 : H - 20, vx: (R() < 0.5 ? -1 : 1) * 0.09, vy: (R() < 0.5 ? -1 : 1) * 0.07 }); } if (dead) el.over(); },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); gl(c, "#ffd24a", 20); c.fillStyle = "#ffd24a"; c.beginPath(); c.arc(S.orb.x, S.orb.y, 9 + Math.sin(S.t / 150) * 2, 0, TAU); c.fill(); ng(c); S.en.forEach(function (e) { gl(c, o.b2, 16); c.fillStyle = "#16060a"; c.strokeStyle = o.b2; c.lineWidth = 3; star(c, e.x, e.y, 16, 7); c.fill(); c.stroke(); }); ng(c); gl(c, o.a, 20); c.fillStyle = o.a; c.beginPath(); c.arc(S.p.x, S.p.y, 11, 0, TAU); c.fill(); ng(c); hud(c, el); } }; }

    // ---------- catalog (44 games)
    var D = { t: "#07080e", b: "#0b0f1a" };
    reg("dodge_meteor", "Meteor Storm", "Slip between falling meteors. They get faster the longer you live.", "Reflex", "Drag, arrow keys or A / D to steer.", eDodge({ a: "#d3f82b", b2: "#8b98a5", t: D.t, b: D.b, shape: "rock", rate: 640, min: 260, ramp: 35, speed: 3, sz: 16 }), 25);
    reg("dodge_laser", "Laser Rain", "Thin lasers fall from above. Read the gaps and stay alive.", "Reflex", "Drag, arrow keys or A / D to steer.", eDodge({ a: "#7ec8e3", b2: "#ff4d6d", t: "#05080f", b: "#0a1020", shape: "bar", rate: 480, min: 200, ramp: 40, speed: 5.2, sz: 22 }), 25);
    reg("dodge_swarm", "Hive Swarm", "A wavering swarm descends. Find the open lane.", "Reflex", "Drag, arrow keys or A / D to steer.", eDodge({ a: "#ffd24a", b2: "#3fd07d", t: "#07100a", b: "#0a1a0e", shape: "dot", rate: 420, min: 180, ramp: 45, speed: 2.6, sz: 9 }), 25);
    reg("dodge_spike", "Crystal Fall", "Dodge falling shards of crystal.", "Reflex", "Drag, arrow keys or A / D to steer.", eDodge({ a: "#ff6bd6", b2: "#b58cff", t: "#0d0716", b: "#150a24", shape: "spike", rate: 600, min: 250, ramp: 36, speed: 3.2, sz: 15 }), 25);
    reg("catch_stardust", "Stardust Catcher", "Catch falling stars in your basket. Avoid the dark matter.", "Reflex", "Drag, arrow keys or A / D to move the basket.", eCatch({ a: "#ffd24a", t: "#080814", b: "#0e0e24", shape: "star", bad: 0.3 }), 4);
    reg("catch_crystal", "Crystal Harvest", "Collect gems as they fall. Three hits from void shards ends the run.", "Reflex", "Drag, arrow keys or A / D to move the basket.", eCatch({ a: "#7ec8e3", t: "#050c12", b: "#0a1824", shape: "gem", bad: 0.35 }), 4);
    reg("catch_orb", "Orb Collector", "Gather glowing orbs and dodge the black ones.", "Reflex", "Drag, arrow keys or A / D to move the basket.", eCatch({ a: "#3fd07d", t: "#060d09", b: "#0a1a10", shape: "orb", bad: 0.3 }), 4);
    reg("catch_heart", "Heart Rain", "Catch the hearts. Let the broken ones pass.", "Reflex", "Drag, arrow keys or A / D to move the basket.", eCatch({ a: "#ff6bd6", t: "#12060e", b: "#1c0a18", shape: "heart", bad: 0.3 }), 4);
    reg("flap_drift", "Drift Ship", "Tap to climb through gaps in the energy columns.", "Reflex", "Tap, click or press Space.", eFlap({ a: "#d3f82b", b2: "#4a9eff", t: D.t, b: D.b, g: 0.0014, jump: 0.4, sp: 3, gap: 180, gapMin: 130 }), 3);
    reg("flap_pulse", "Pulse Glide", "Softer gravity and tighter gaps. Smooth taps win.", "Reflex", "Tap, click or press Space.", eFlap({ a: "#ff6bd6", b2: "#b58cff", t: "#0d0716", b: "#150a24", g: 0.001, jump: 0.34, sp: 2.6, gap: 160, gapMin: 120 }), 3);
    reg("flap_dart", "Light Dart", "Fast and unforgiving. Thread the needle.", "Reflex", "Tap, click or press Space.", eFlap({ a: "#ffd24a", b2: "#ff6b6b", t: "#120a06", b: "#1e100a", g: 0.0018, jump: 0.44, sp: 3.8, gap: 170, gapMin: 125 }), 3);
    reg("stack_light", "Tower of Light", "Drop each slab in time. Perfect drops keep the tower wide.", "Focus", "Tap, click or press Space to drop.", eStack({ a: "#d3f82b", t: D.t, b: D.b, sp: 3, h0: 70, dh: 14 }), 3);
    reg("stack_sacred", "Sacred Stack", "Faster oscillation on a golden palette.", "Focus", "Tap, click or press Space to drop.", eStack({ a: "#ffd24a", t: "#120e06", b: "#1e1608", sp: 3.8, h0: 20, dh: 9 }), 3);
    reg("whack_orb", "Orb Pop", "Tap the orbs before they fade. Don't touch the red ones.", "Focus", "Tap or click the targets.", eWhack({ a: "#4a9eff", t: D.t, b: D.b, shape: "orb", bomb: true }), 4);
    reg("whack_fly", "Firefly Tap", "Fireflies flash and vanish. Catch them all.", "Focus", "Tap or click the fireflies.", eWhack({ a: "#d3f82b", t: "#050a06", b: "#0a1a0c", shape: "fly", bomb: false }), 4);
    reg("whack_eye", "Third Eye", "Tap open eyes. Closed red eyes are traps.", "Focus", "Tap or click open eyes only.", eWhack({ a: "#b58cff", t: "#0d0716", b: "#150a24", shape: "eye", bomb: true }), 4);
    reg("whack_bubble", "Bubble Burst", "Pop the bubbles as they appear.", "Focus", "Tap or click the bubbles.", eWhack({ a: "#7ec8e3", t: "#041018", b: "#08202c", shape: "bubble", bomb: false }), 4);
    reg("shoot_defender", "Star Defender", "Your ship fires on its own. Steer and protect the base.", "Speed", "Drag or use arrow keys to steer.", eShoot({ a: "#d3f82b", b2: "#ff4d6d", bc: "#d3f82b", t: D.t, b: D.b, rof: 240, tough: 0.15, sway: 0.6, es: "tri" }), 8);
    reg("shoot_nova", "Nova Blaster", "Faster fire and tougher enemies.", "Speed", "Drag or use arrow keys to steer.", eShoot({ a: "#ff6bd6", b2: "#ffd24a", bc: "#ff6bd6", t: "#0d0716", b: "#150a24", rof: 170, tough: 0.3, sway: 0.4, es: "orb" }), 8);
    reg("shoot_orbital", "Orbital Guard", "Swaying invaders descend. Clean shots only.", "Speed", "Drag or use arrow keys to steer.", eShoot({ a: "#7ec8e3", b2: "#3fd07d", bc: "#7ec8e3", t: "#050c12", b: "#0a1824", rof: 260, tough: 0.1, sway: 1.4, es: "crab" }), 8);
    reg("shoot_comet", "Comet Hunter", "Hunt the falling comets before they reach the ground.", "Speed", "Drag or use arrow keys to steer.", eShoot({ a: "#ffd24a", b2: "#ff6b6b", bc: "#ffd24a", t: "#120a06", b: "#1e100a", rof: 200, tough: 0.25, sway: 0.2, es: "tri" }), 8);
    reg("hop_light", "Light Hopper", "Tap to jump the spikes. The speed keeps rising.", "Speed", "Tap, click or press Space to jump.", eHop({ a: "#d3f82b", b2: "#ff4d6d", t: D.t, b: D.b, jump: 0.72, grav: 0.0021, flip: false, sp: "spike" }), 25);
    reg("hop_flip", "Gravity Flip", "Tap to flip gravity between floor and ceiling.", "Speed", "Tap, click or press Space to flip gravity.", eHop({ a: "#b58cff", b2: "#ffd24a", t: "#0d0716", b: "#150a24", jump: 0, grav: 0.0026, flip: true, sp: "spike" }), 25);
    reg("hop_neon", "Neon Dash", "Short, fast jumps over tight blocks.", "Speed", "Tap, click or press Space to jump.", eHop({ a: "#7ec8e3", b2: "#ff6bd6", t: "#050c12", b: "#0a1824", jump: 0.62, grav: 0.0026, flip: false, sp: "block" }), 25);
    reg("merge", "Frequency Merge", "Swipe to merge matching tiles and climb to higher frequencies.", "Logic", "Swipe or use arrow keys.", eMerge(), 300);
    reg("lanes_beats", "Frequency Beats", "Hit the notes as they cross the line. Keep the combo alive.", "Rhythm", "Tap a lane, or press D F J K.", eLanes({ lanes: 4, bpm: 120, v: 4.2, keys: ["d", "f", "j", "k"], cols: ["#d3f82b", "#7ec8e3", "#ff6bd6", "#ffd24a"], t: D.t, b: D.b }), 40);
    reg("lanes_bowl", "Singing Bowls", "Three lanes, a slower tempo and long streaks.", "Rhythm", "Tap a lane, or press F G H.", eLanes({ lanes: 3, bpm: 90, v: 3.4, keys: ["f", "g", "h"], cols: ["#ffd24a", "#ff9bd6", "#b58cff"], t: "#120e06", b: "#1e1608" }), 40);
    reg("lanes_pulse", "Heartbeat", "Four lanes at a racing tempo.", "Rhythm", "Tap a lane, or press D F J K.", eLanes({ lanes: 4, bpm: 150, v: 5.2, keys: ["d", "f", "j", "k"], cols: ["#ff4d6d", "#ff6bd6", "#ffa14a", "#ffd24a"], t: "#12060e", b: "#1c0a18" }), 40);
    reg("pong_cosmic", "Cosmic Pong", "Return the ball and outlast the AI paddle.", "Reflex", "Drag, arrow keys or A / D.", ePong({ a: "#d3f82b", b2: "#4a9eff", t: D.t, b: D.b, balls: 1 }), 5);
    reg("pong_twin", "Twin Rally", "Two balls at once. Stay sharp.", "Reflex", "Drag, arrow keys or A / D.", ePong({ a: "#ff6bd6", b2: "#7ec8e3", t: "#0d0716", b: "#150a24", balls: 2 }), 5);
    reg("stroop", "Color Clash", "Pick the ink color, not the word. Thirty seconds.", "Focus", "Tap a color or press 1 to 4.", eStroop(), 3);
    reg("nback", "Recall One", "Is the symbol the same as the one before? Keep the last one in mind.", "Memory", "Press Space or tap when it matches.", eNback(), 3);
    reg("odd_hue", "Spot the Shift", "Find the tile with a different hue.", "Focus", "Tap the odd tile.", eOdd({ a: "#d3f82b", t: D.t, b: D.b, mode: "hue" }), 2);
    reg("odd_shape", "Odd Glyph", "Find the shape with an extra side.", "Focus", "Tap the odd shape.", eOdd({ a: "#ff6bd6", t: "#0d0716", b: "#150a24", mode: "shape" }), 2);
    reg("odd_fine", "Fine Eye", "The difference gets smaller every round.", "Focus", "Tap the odd tile.", eOdd({ a: "#7ec8e3", t: "#050c12", b: "#0a1824", mode: "fine" }), 2);
    reg("math_surge", "Number Surge", "Add and subtract fast. Pick the right answer.", "Logic", "Tap an answer or press 1 to 3.", eMath({ a: "#d3f82b", t: D.t, b: D.b, ops: ["+", "-"] }), 3);
    reg("math_mind", "Mind Math", "Multiplication at speed.", "Logic", "Tap an answer or press 1 to 3.", eMath({ a: "#ffd24a", t: "#120e06", b: "#1e1608", ops: ["x", "x", "+"] }), 3);
    reg("orbit_pins", "Orbit Pins", "Fire pins into the spinning core without touching another.", "Focus", "Tap, click or press Space to fire.", eOrbit({ a: "#d3f82b", b2: "#4a9eff", t: D.t, b: D.b, pre: 3, spd: 1, rev: false }), 3);
    reg("orbit_core", "Core Lock", "More starting pins and a faster, reversing spin.", "Focus", "Tap, click or press Space to fire.", eOrbit({ a: "#ff6bd6", b2: "#b58cff", t: "#0d0716", b: "#150a24", pre: 6, spd: 1.3, rev: true }), 3);
    reg("recall_grid", "Grid Recall", "Watch the squares light up, then repeat them.", "Memory", "Tap the squares that lit up.", eRecall({ a: "#d3f82b", t: D.t, b: D.b }), 1);
    reg("recall_stars", "Constellation Recall", "Remember the stars that flash.", "Memory", "Tap the stars that lit up.", eRecall({ a: "#ffd24a", t: "#080814", b: "#0e0e24", stars: true }), 1);
    reg("recall_mirror", "Mirror Recall", "Tap the mirrored positions.", "Memory", "Tap where the pattern would appear in a mirror.", eRecall({ a: "#7ec8e3", t: "#050c12", b: "#0a1824", mirror: true }), 1);
    reg("chase_orb", "Orb Chaser", "Collect orbs while hunters close in.", "Speed", "Move your pointer, or use arrow keys.", eChase({ a: "#d3f82b", b2: "#ff4d6d", t: D.t, b: D.b, seek: true }), 3);
    reg("chase_void", "Void Feast", "Wandering voids bounce across the arena.", "Speed", "Move your pointer, or use arrow keys.", eChase({ a: "#b58cff", b2: "#ff6bd6", t: "#0d0716", b: "#150a24", seek: false }), 3);
  })();

}
