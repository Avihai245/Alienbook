/* eslint-disable */
// @ts-nocheck
// Rules from the design handoff (ab-brain.js), drawn with the 3D kit in ./kit. Scoring is unchanged. No network, no storage.
// Wrapped in installBrain() so it only runs in the browser, once.
import * as sfx from "./sfx";
let done = false;
export function installBrain(): void {
  if (done || typeof window === "undefined") return;
  done = true;
  // Brain games: nine new arcade games for memory, focus, logic and speed. Registered into window.ABG (see ab-arcade.js).
  (function () {
    if (!window.ABG || !ABG.reg || ABG.has("sequence")) return;
    var h = ABG.h, W = h.W, H = h.H, R = h.R, TAU = h.TAU, cl = h.cl, ri = h.ri, sc = h.sc, bg = h.bg, gl = h.gl, ng = h.ng, txt = h.txt, hud = h.hud, rr = h.rr, bar = h.bar, tile = h.tile, halo = h.halo, spr = h.spr;
    var ASK = "rgba(255,255,255,0.85)", NOTE = "rgba(255,255,255,0.6)", OFF = "#2b3350";
    var T = "#07090d", B = "#101620";
    var shuffle = function (a) { return a.slice().sort(function () { return R() - 0.5; }); };
    function lives(c, n) { h.hearts(c, n); }
    function flash(c, S, W2, H2) { if (S.fb > 0 && S.fbc === "#3fd07d") { c.fillStyle = S.fbc; c.globalAlpha = Math.min(0.14, S.fb / 900); c.fillRect(0, 0, W2, H2); c.globalAlpha = 1; } }

    // 1. N-BACK — working memory
    function eNBack(o) {
      function next(S) { var n = S.n, L = S.hist.length, m = L >= n && R() < 0.33, s = m ? S.hist[L - n] : ri(0, 8); if (!m && L >= n && s === S.hist[L - n]) s = (s + 1 + ri(0, 7)) % 9; S.hist.push(s); S.cur = s; S.match = S.hist.length > n && s === S.hist[S.hist.length - 1 - n]; S.ans = false; S.st = 0; }
      function judge(S, el, yes) { var ok = yes === S.match; if (ok) { if (!S.match) return; S.good++; sc(el, S.good); S.fb = 500; S.fbc = "#3fd07d"; if (S.good % 8 === 0 && S.n < 4) { S.n++; S.hist = S.hist.slice(-1); } } else { S.lives--; S.fb = 500; S.fbc = "#ff4d6d"; if (S.lives <= 0) el.over(); } }
      return { color: o.a,
        init: function (S) { S.n = o.n; S.hist = []; S.good = 0; S.lives = 3; S.t = 0; S.fb = 0; S.fbc = ""; next(S); },
        press: function (S, el) { if (S.ans || S.lives <= 0 || S.hist.length <= S.n) return; S.ans = true; judge(S, el, true); },
        key: function (S, el, k) { if (k === " " || k === "m" || k === "Enter" || k === "ArrowUp") this.press(S, el); },
        ptr: function (S, el, x, y, type) { if (type === "down") this.press(S, el); },
        bot: function (S, el) { if (S.match && !S.ans && S.st > 500) this.press(S, el); },
        update: function (S, el, dt) { S.t += dt; S.st += dt; S.fb = Math.max(0, S.fb - dt); if (S.st >= 2300 && S.lives > 0) { if (!S.ans) judge(S, el, false); if (S.lives > 0) next(S); } },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); txt(c, "Same square as " + S.n + " step" + (S.n > 1 ? "s" : "") + " ago?", W / 2, 58, 21, ASK); txt(c, "Match: tap. No match: wait.", W / 2, 86, 15, NOTE);
          for (var i = 0; i < 9; i++) { var x = 120 + (i % 3) * 82, y = 108 + Math.floor(i / 3) * 82, on = i === S.cur && S.st < 1900; if (on) halo(c, x + 36, y + 36, 80, o.a, 0.6); tile(c, x, y, 74, 74, 16, on ? o.a : OFF, 0); }
          tile(c, 110, 388, 260, 70, 35, S.ans ? OFF : "#d3f82b", S.ans ? 1 : 0); txt(c, "MATCH", W / 2, 420, 25, S.ans ? "rgba(255,255,255,0.5)" : "#0b0e0a"); lives(c, S.lives, 40, 440, o.a); bar(c, 120, 366, 240, 6, S.st / 2300, "rgba(255,255,255,0.4)"); flash(c, S, W, H); hud(c, el); } };
    }
    // 2. STROOP — cognitive control
    var COLS = [["RED", "#ff4d6d"], ["BLUE", "#4a9eff"], ["GREEN", "#3fd07d"], ["YELLOW", "#ffd24a"]];
    function eStroop(o) {
      function q(S) { var w = ri(0, 3), c = R() < 0.78 ? (w + ri(1, 3)) % 4 : w; S.w = w; S.c = c; S.tl = Math.max(1500, 4200 - S.lv * 110); S.left = S.tl; S.qt = 0; }
      return { color: o.a,
        init: function (S) { S.lv = 0; S.t = 0; q(S); },
        pick: function (S, el, i) { if (i === S.c) { S.lv++; sc(el, S.lv); q(S); } else el.over(); },
        key: function (S, el, k) { var i = "1234".indexOf(k); if (i >= 0) this.pick(S, el, i); },
        ptr: function (S, el, x, y, type) { if (type === "down" && y > 280) { var i = (x < W / 2 ? 0 : 1) + (y > 380 ? 2 : 0); this.pick(S, el, i); } },
        bot: function (S, el) { if (S.qt > 520) this.pick(S, el, S.c); },
        update: function (S, el, dt) { S.t += dt; S.qt += dt; S.left -= dt; if (S.left <= 0) el.over(); },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); bar(c, 50, 28, W - 100, 8, S.left / S.tl, o.a); txt(c, "Tap the COLOR of the ink", W / 2, 66, 17, "rgba(255,255,255,0.6)"); gl(c, COLS[S.c][1], 26); txt(c, COLS[S.w][0], W / 2, 180, 92, COLS[S.c][1]); ng(c);
          for (var i = 0; i < 4; i++) { var x = 40 + (i % 2) * 210, y = 296 + Math.floor(i / 2) * 90; c.fillStyle = COLS[i][1]; rr(c, x, y, 190, 74, 16); c.fill(); txt(c, String(i + 1), x + 24, y + 37, 20, "rgba(0,0,0,0.5)"); } hud(c, el); } };
    }
    // 3. SEQUENCE — pattern logic
    function mkSeq(lv) { var t = ri(0, 5), n = 4 + (lv > 8 ? 1 : 0), a = ri(-3, 9), d = ri(2, 4 + Math.floor(lv / 3)), v = [], i;
      if (t === 0) { for (i = 0; i < n + 1; i++) v.push(a + d * i); }
      else if (t === 1) { var r = ri(2, 3); a = ri(1, 4); for (i = 0; i < n + 1; i++) v.push(a * Math.pow(r, i)); }
      else if (t === 2) { var off = ri(0, 6); for (i = 1; i <= n + 1; i++) v.push(i * i + off); }
      else if (t === 3) { var p = ri(1, 4), q2 = ri(2, 5); v = [p, q2]; while (v.length < n + 1) v.push(v[v.length - 1] + v[v.length - 2]); }
      else if (t === 4) { var x = ri(2, 5), y = ri(1, 3); v = [a]; for (i = 1; i < n + 1; i++) v.push(v[i - 1] + (i % 2 ? x : -y)); }
      else { var s2 = ri(1, 3); v = [a]; for (i = 1; i < n + 1; i++) v.push(v[i - 1] + s2 * i); }
      var ans = v.pop(), opts = [ans], dd = [1, 2, 3, -1, -2, -3, d, -d, 5, 10]; shuffle(dd).forEach(function (z) { if (opts.length < 3 && opts.indexOf(ans + z) < 0) opts.push(ans + z); }); return { shown: v, ans: ans, opts: shuffle(opts) }; }
    function eSeq(o) {
      function q(S) { var g = mkSeq(S.lv); S.shown = g.shown; S.ans = g.ans; S.opts = g.opts; S.tl = Math.max(4500, 10000 - S.lv * 220); S.left = S.tl; S.qt = 0; }
      return { color: o.a,
        init: function (S) { S.lv = 0; S.t = 0; q(S); },
        pick: function (S, el, i) { if (S.opts[i] === S.ans) { S.lv++; sc(el, S.lv); q(S); } else el.over(); },
        key: function (S, el, k) { var i = "123".indexOf(k); if (i >= 0) this.pick(S, el, i); },
        ptr: function (S, el, x, y, type) { if (type === "down" && y > H - 170) this.pick(S, el, cl(Math.floor(x / (W / 3)), 0, 2)); },
        bot: function (S, el) { if (S.qt > 800) this.pick(S, el, S.opts.indexOf(S.ans)); },
        update: function (S, el, dt) { S.t += dt; S.qt += dt; S.left -= dt; if (S.left <= 0) el.over(); },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); bar(c, 50, 28, W - 100, 8, S.left / S.tl, o.a); txt(c, "Which number comes next?", W / 2, 74, 22, ASK); var L = S.shown.length + 1, cw = Math.min(84, 420 / L), gx = W / 2 - (L * cw) / 2; for (var z = 0; z < L; z++) { var last = z === L - 1, v = last ? "?" : String(S.shown[z]), u = cl((S.qt - z * 90) / 200, 0, 1); c.save(); c.globalAlpha = u; c.translate(0, (1 - u) * 18); if (last) halo(c, gx + z * cw + cw / 2, 190, 70, o.a, 0.5); tile(c, gx + z * cw + 4, 146, cw - 8, 92, 16, last ? o.a : OFF, 0); txt(c, v, gx + z * cw + cw / 2, 189, v.length > 3 ? 21 : v.length > 2 ? 26 : 33, last ? "#0b0e0a" : "#fff"); c.restore(); }
          for (var i = 0; i < 3; i++) { var cx = W * (i + 0.5) / 3; tile(c, cx - 70, H - 144, 140, 104, 22, o.a, 0); txt(c, String(S.opts[i]), cx, H - 96, 42, "#0b0e0a"); } hud(c, el); } };
    }
    // 4. PULSE — timing and focus
    function ePulse(o) { var TR = 62;
      function ring(S) { S.r = 200; S.v = 0.075 + Math.min(0.1, S.n * 0.004); S.tol = Math.max(8, 16 - S.n * 0.3); S.done = false; }
      return { color: o.a,
        init: function (S) { S.n = 0; S.lives = 3; S.t = 0; S.fb = 0; S.fbc = ""; S.msg = ""; ring(S); },
        tap: function (S, el) { if (S.done) return; var d = Math.abs(S.r - TR); if (d <= S.tol) { el.mark(240, 170, o.a, d <= S.tol * 0.4 ? "Perfect" : "Good"); S.n += d <= S.tol * 0.4 ? 2 : 1; S.msg = d <= S.tol * 0.4 ? "Perfect" : "Good"; S.fb = 400; S.fbc = "#3fd07d"; sc(el, S.n); ring(S); } else { this.miss(S, el); } },
        miss: function (S, el) { S.lives--; S.msg = "Off beat"; S.fb = 400; S.fbc = "#ff4d6d"; if (S.lives <= 0) return el.over(); ring(S); },
        key: function (S, el, k) { if (k === " " || k === "Enter" || k === "ArrowUp") this.tap(S, el); },
        ptr: function (S, el, x, y, type) { if (type === "down") this.tap(S, el); },
        bot: function (S, el) { if (Math.abs(S.r - TR) < 3) this.tap(S, el); },
        update: function (S, el, dt) { S.t += dt; S.fb = Math.max(0, S.fb - dt); S.r -= S.v * dt; if (S.r < TR - S.tol - 2) this.miss(S, el); },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); var cx = W / 2, cy = 250; c.strokeStyle = "rgba(255,255,255,0.35)"; c.lineWidth = 4; c.beginPath(); c.arc(cx, cy, TR, 0, TAU); c.stroke(); c.strokeStyle = "rgba(255,255,255,0.1)"; c.lineWidth = S.tol * 2; c.beginPath(); c.arc(cx, cy, TR, 0, TAU); c.stroke();
          gl(c, o.a, 22); c.strokeStyle = o.a; c.lineWidth = 6; c.beginPath(); c.arc(cx, cy, Math.max(2, S.r), 0, TAU); c.stroke(); ng(c); txt(c, S.fb > 0 ? S.msg : "", cx, 62, 28, S.fbc || o.a); txt(c, "Tap when the ring meets the circle", cx, 462, 18, ASK); halo(c, cx, cy, 90, o.a, 0.45); spr(c, "orbgreen", cx, cy, (TR - 14) * 2.4 * 0.95); lives(c, S.lives, 40, 40, o.a); flash(c, S, W, H); hud(c, el); } };
    }
    // 5. GO / NO-GO — impulse control and speed
    function eGo(o) {
      function nxt(S) { S.ph = "wait"; S.wt = ri(450, 1200); S.p = 0; S.kind = R() < 0.68 ? "go" : "no"; S.win = Math.max(520, 1150 - S.n * 22); }
      return { color: o.a,
        init: function (S) { S.n = 0; S.t = 0; S.fb = 0; S.fbc = ""; S.rt = 0; nxt(S); },
        tap: function (S, el) { if (S.ph === "wait") { S.n = S.n; return el.over(); } if (S.ph !== "show") return; if (S.kind === "go") { S.rt = Math.round(S.p); S.n++; sc(el, S.n); S.fb = 300; S.fbc = "#3fd07d"; nxt(S); } else el.over(); },
        key: function (S, el, k) { if (k === " " || k === "Enter") this.tap(S, el); },
        ptr: function (S, el, x, y, type) { if (type === "down") this.tap(S, el); },
        bot: function (S, el) { if (S.ph === "show" && S.kind === "go" && S.p > 260) this.tap(S, el); },
        update: function (S, el, dt) { S.t += dt; S.fb = Math.max(0, S.fb - dt); S.p += dt; if (S.ph === "wait" && S.p >= S.wt) { S.ph = "show"; S.p = 0; } else if (S.ph === "show" && S.p >= S.win) { if (S.kind === "go") return el.over(); S.n++; sc(el, S.n); nxt(S); } },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); txt(c, "Star: tap fast. Red: do not touch.", W / 2, 56, 21, ASK); var cx = W / 2, cy = 240;
          if (S.ph === "show") { if (S.kind === "go") { var zz = 1 + 0.3 * Math.sin(Math.min(1, S.p / 160) * Math.PI); halo(c, cx, cy, 170, o.a, 0.55); spr(c, "star3", cx, cy, 200 * zz); } else { halo(c, cx, cy, 170, "#ff2e4e", 0.55); spr(c, "trap", cx, cy, 200, Math.sin(S.t / 160) * 0.15); } bar(c, 140, 372, 200, 8, 1 - S.p / S.win, "rgba(255,255,255,0.4)"); }
          else { c.strokeStyle = "rgba(255,255,255,0.18)"; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, 60, 0, TAU); c.stroke(); txt(c, "Wait", cx, cy, 26, "rgba(255,255,255,0.7)"); }
          if (S.rt) txt(c, S.rt + " ms", W / 2, 430, 20, o.a); flash(c, S, W, H); hud(c, el); } };
    }
    // 6. ODD ONE OUT — visual attention
    function eOdd(o) {
      function lvl(S) { S.g = Math.min(6, 3 + Math.floor(S.lv / 3)); S.odd = ri(0, S.g * S.g - 1); S.base = ri(0, 359); S.delta = Math.max(5, 34 - S.lv * 2.2); S.tl = Math.max(3200, 8000 - S.lv * 140); S.left = S.tl; S.qt = 0; }
      function pos(S, i) { var s = 360 / S.g; return [60 + (i % S.g) * s, 96 + Math.floor(i / S.g) * s, s]; }
      return { color: o.a,
        init: function (S) { S.lv = 0; S.t = 0; lvl(S); },
        pick: function (S, el, i) { if (i === S.odd) { S.lv++; sc(el, S.lv); lvl(S); } else el.over(); },
        ptr: function (S, el, x, y, type) { if (type !== "down") return; var i = -1; for (var k = 0; k < S.g * S.g; k++) { var p = pos(S, k); if (x >= p[0] && x < p[0] + p[2] && y >= p[1] && y < p[1] + p[2]) i = k; } if (i >= 0) this.pick(S, el, i); },
        bot: function (S, el) { if (S.qt > 450) this.pick(S, el, S.odd); },
        update: function (S, el, dt) { S.t += dt; S.qt += dt; S.left -= dt; if (S.left <= 0) el.over(); },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); bar(c, 50, 28, W - 100, 8, S.left / S.tl, o.a); txt(c, "Find the different one", W / 2, 66, 18, "rgba(255,255,255,0.6)"); for (var i = 0; i < S.g * S.g; i++) { var p = pos(S, i), pad = Math.max(3, p[2] * 0.06); c.fillStyle = "hsl(" + S.base + ", 70%, " + (i === S.odd ? 55 + S.delta * 0.5 : 55) + "%)"; if (i === S.odd) c.fillStyle = "hsl(" + (S.base + S.delta) % 360 + ", 70%, 55%)"; rr(c, p[0] + pad, p[1] + pad, p[2] - pad * 2, p[2] - pad * 2, 10); c.fill(); } hud(c, el); } };
    }
    // 7 & 8. DIGIT SPAN — forward and reverse
    function eSpan(o) {
      function lvl(S) { S.L = 3 + Math.floor(S.lv / 2) ; S.seq = []; for (var i = 0; i < S.L; i++) S.seq.push(ri(0, 9)); S.need = o.rev ? S.seq.slice().reverse() : S.seq.slice(); S.ph = "show"; S.pt = 0; S.i = 0; S.inp = []; S.bt = 0; }
      var PAD = [[1, 2, 3], [4, 5, 6], [7, 8, 9], [-1, 0, -2]];
      function box(r, c2) { return [90 + c2 * 110, 250 + r * 54, 100, 48]; }
      return { color: o.a,
        init: function (S) { S.lv = 0; S.t = 0; S.fb = 0; S.fbc = ""; lvl(S); },
        enter: function (S, el, d) { if (S.ph !== "input") return; if (d === S.need[S.inp.length]) { S.inp.push(d); if (!el.demo) sfx.bell(S.inp.length); if (S.inp.length === S.need.length) { S.lv++; sc(el, S.lv); S.ph = "ok"; S.pt = 0; S.fb = 500; S.fbc = "#3fd07d"; } } else el.over(); },
        key: function (S, el, k) { if (/^[0-9]$/.test(k)) this.enter(S, el, +k); },
        ptr: function (S, el, x, y, type) { if (type !== "down") return; for (var r = 0; r < 4; r++) for (var c2 = 0; c2 < 3; c2++) { var b = box(r, c2), d = PAD[r][c2]; if (d >= 0 && x >= b[0] && x < b[0] + b[2] && y >= b[1] && y < b[1] + b[3]) this.enter(S, el, d); } },
        bot: function (S, el, dt) { if (S.ph === "input") { S.bt += dt; if (S.bt > 320) { S.bt = 0; this.enter(S, el, S.need[S.inp.length]); } } },
        update: function (S, el, dt) { S.t += dt; S.pt += dt; S.fb = Math.max(0, S.fb - dt); if (S.ph === "show") { var k = Math.floor(S.pt / 850); if (k >= S.L) { S.ph = "input"; S.pt = 0; } S.i = k; } else if (S.ph === "ok" && S.pt > 700) lvl(S); },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); txt(c, S.ph === "show" ? "Remember the digits" : o.rev ? "Now type them BACKWARDS" : "Now type them in order", W / 2, 50, 21, ASK); var shown = S.ph === "show" && (S.pt % 850) < 650 && S.i < S.L;
          gl(c, o.a, 24); txt(c, shown ? String(S.seq[S.i]) : S.ph === "input" || S.ph === "ok" ? S.inp.map(function () { return "•"; }).join(" ") : "", W / 2, 150, shown ? 100 : 48, o.a); ng(c); txt(c, S.L + " digits", W / 2, 215, 16, "rgba(255,255,255,0.45)");
          for (var r = 0; r < 4; r++) for (var c2 = 0; c2 < 3; c2++) { var d = PAD[r][c2]; if (d < 0) continue; var b = box(r, c2); c.globalAlpha = S.ph === "input" ? 1 : 0.35; tile(c, b[0], b[1], b[2], b[3], 13, OFF, 0); txt(c, String(d), b[0] + 50, b[1] + 22, 26, "#fff"); c.globalAlpha = 1; } flash(c, S, W, H); hud(c, el); } };
    }
    // 9. MENTAL ROTATION — spatial reasoning
    function rot(cells) { return cells.map(function (p) { return [p[1], -p[0]]; }); }
    function mir(cells) { return cells.map(function (p) { return [-p[0], p[1]]; }); }
    function norm(cells) { var mx = Math.min.apply(null, cells.map(function (p) { return p[0]; })), my = Math.min.apply(null, cells.map(function (p) { return p[1]; })); return cells.map(function (p) { return [p[0] - mx, p[1] - my]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); }
    function key2(cells) { return norm(cells).map(function (p) { return p.join(","); }).join(";"); }
    function allRot(cells) { var o = [], c = cells; for (var i = 0; i < 4; i++) { o.push(key2(c)); c = rot(c); } return o; }
    function mkShape(n) { for (var t = 0; t < 400; t++) { var cells = [[0, 0]], keys = { "0,0": 1 }; while (cells.length < n) { var b = cells[ri(0, cells.length - 1)], d = [[1, 0], [-1, 0], [0, 1], [0, -1]][ri(0, 3)], p = [b[0] + d[0], b[1] + d[1]]; if (!keys[p.join(",")]) { keys[p.join(",")] = 1; cells.push(p); } } var nn = norm(cells); var w = Math.max.apply(null, nn.map(function (p) { return p[0]; })), hh = Math.max.apply(null, nn.map(function (p) { return p[1]; })); if (w > 3 || hh > 3) continue; var rots = allRot(nn), mr = allRot(mir(nn)); if (!mr.some(function (k2) { return rots.indexOf(k2) >= 0; })) return nn; } return [[0, 0], [1, 0], [2, 0], [2, 1], [3, 1]]; }
    function eRotate(o) {
      function q(S) { var n = Math.min(8, 5 + Math.floor(S.lv / 4)); var base = mkShape(n); var r = ri(1, 3), good = base; for (var i = 0; i < r; i++) good = rot(good); var m = mir(base), w1 = m, w2 = rot(rot(m)); if (r === 2) w2 = rot(m); var opts = shuffle([{ c: norm(good), ok: true }, { c: norm(w1), ok: false }, { c: norm(w2), ok: false }]); S.base = base; S.opts = opts; S.tl = Math.max(4200, 10000 - S.lv * 240); S.left = S.tl; S.qt = 0; }
      function draw(c, cells, cx, cy, s, col) { var mx = Math.max.apply(null, cells.map(function (p) { return p[0]; })) + 1, my = Math.max.apply(null, cells.map(function (p) { return p[1]; })) + 1; cells.forEach(function (p) { tile(c, cx - (mx * s) / 2 + p[0] * s + 0.5, cy - (my * s) / 2 + p[1] * s + 0.5, s - 1, s - 1, 5, col, 0); }); }
      return { color: o.a,
        init: function (S) { S.lv = 0; S.t = 0; q(S); },
        pick: function (S, el, i) { if (S.opts[i].ok) { S.lv++; sc(el, S.lv); q(S); } else el.over(); },
        key: function (S, el, k) { var i = "123".indexOf(k); if (i >= 0) this.pick(S, el, i); },
        ptr: function (S, el, x, y, type) { if (type === "down" && y > H - 190) this.pick(S, el, cl(Math.floor(x / (W / 3)), 0, 2)); },
        bot: function (S, el) { if (S.qt > 900) this.pick(S, el, S.opts.findIndex(function (z) { return z.ok; })); },
        update: function (S, el, dt) { S.t += dt; S.qt += dt; S.left -= dt; if (S.left <= 0) el.over(); },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); bar(c, 50, 28, W - 100, 8, S.left / S.tl, o.a); txt(c, "Which one is this shape, only turned?", W / 2, 60, 20, ASK); gl(c, o.a, 18); draw(c, S.base, W / 2, 170, 34, o.a); ng(c);
          for (var i = 0; i < 3; i++) { var cx = W * (i + 0.5) / 3; tile(c, cx - 72, H - 178, 144, 148, 20, OFF, 0); draw(c, S.opts[i].c, cx, H - 108, 24, "#fff"); txt(c, String(i + 1), cx - 54, H - 158, 14, "rgba(255,255,255,0.6)"); } hud(c, el); } };
    }
    // 10. DUAL N-BACK — position and letter at once
    function eDual(o) { var L = "CGKMQRSTX";
      function next(S) { var n = S.n, k = S.hp.length, mp = k >= n && R() < 0.3, ml = k >= n && R() < 0.3, p = mp ? S.hp[k - n] : ri(0, 8), l = ml ? S.hl[k - n] : L.charAt(ri(0, L.length - 1)); S.hp.push(p); S.hl.push(l); S.cur = p; S.let = l; var m = S.hp.length - 1 - n; S.mp = m >= 0 && S.hp[m] === p; S.ml = m >= 0 && S.hl[m] === l; S.ap = false; S.al = false; S.st = 0; }
      function judge(S, el) { var ok = S.ap === S.mp && S.al === S.ml; if (S.hp.length <= S.n) return true; if (ok) { if (!S.mp && !S.ml) return true; S.good++; sc(el, S.good); S.fb = 500; S.fbc = "#3fd07d"; if (S.good % 10 === 0 && S.n < 4) { S.n++; S.hp = S.hp.slice(-1); S.hl = S.hl.slice(-1); } } else { S.lives--; S.fb = 500; S.fbc = "#ff4d6d"; if (S.lives <= 0) { el.over(); return false; } } return true; }
      return { color: o.a,
        init: function (S) { S.n = 2; S.hp = []; S.hl = []; S.good = 0; S.lives = 3; S.t = 0; S.fb = 0; S.fbc = ""; next(S); },
        key: function (S, el, k) { if (k === "a" || k === "ArrowLeft") S.ap = true; if (k === "l" || k === "ArrowRight") S.al = true; },
        ptr: function (S, el, x, y, type) { if (type === "down" && y > 380) { if (x < W / 2) S.ap = true; else S.al = true; } },
        bot: function (S) { if (S.st > 400) { S.ap = S.mp; S.al = S.ml; } },
        update: function (S, el, dt) { S.t += dt; S.st += dt; S.fb = Math.max(0, S.fb - dt); if (S.st >= 2600) { if (judge(S, el)) next(S); } },
        draw: function (c, S, el) { bg(c, o.t, o.b, S.t); txt(c, "Same as " + S.n + " step" + (S.n > 1 ? "s" : "") + " ago?", W / 2, 50, 22, ASK); txt(c, "Check the square and the letter", W / 2, 76, 15, NOTE);
          for (var i = 0; i < 9; i++) { var x = 126 + (i % 3) * 78, y = 96 + Math.floor(i / 3) * 78, on = i === S.cur; if (on) halo(c, x + 35, y + 35, 76, o.a, 0.6); tile(c, x, y, 71, 71, 15, on ? o.a : OFF, 0); if (on) txt(c, S.let, x + 35, y + 33, 40, "#0b0e0a"); }
          tile(c, 34, 384, 200, 70, 24, S.ap ? o.a : OFF, S.ap ? 1 : 0); txt(c, "SAME SQUARE", 134, 416, 20, S.ap ? "#0b0e0a" : "#fff"); tile(c, 246, 384, 200, 70, 24, S.al ? o.a : OFF, S.al ? 1 : 0); txt(c, "SAME LETTER", 346, 416, 20, S.al ? "#0b0e0a" : "#fff"); lives(c, S.lives, 40, 40, o.a); bar(c, 120, 352, 240, 6, S.st / 2600, "rgba(255,255,255,0.35)"); flash(c, S, W, H); hud(c, el); } };
    }
    ABG.reg("dualnback", "Dual N-Back", "Track a square and a letter at once. Demanding, and it adapts to you.", "Memory", "Press A or tap SQUARE if the square matches, L or tap LETTER if the letter matches. Both can match.", eDual({ a: "#20f6d3", t: "#04100e", b: "#082220" }), 3);
    ABG.reg("nback2", "Deep N-Back", "Start at 2-back. Harder to hold.", "Memory", "Tap MATCH (or press Space) when the lit square matches the one 2 steps back.", eNBack({ a: "#b58cff", t: "#0d0716", b: "#150a24", n: 2 }), 4);
    ABG.reg("sequence", "Sequence Sage", "Spot the rule and name the next number.", "Logic", "Tap an answer or press 1 to 3.", eSeq({ a: "#7ec8e3", t: "#050c12", b: "#0a1824" }), 1);
    ABG.reg("pulse", "Pulse Lock", "Sync your tap to a shrinking ring. Rhythm, focus and calm.", "Focus", "Tap, click or press Space when the ring meets the circle.", ePulse({ a: "#3fd07d", t: "#04100a", b: "#082014" }), 3);
    ABG.reg("gonogo", "Star or Void", "Tap the star. Hold back on the red shape. Pure impulse control.", "Speed", "Tap, click or press Space only when the star appears.", eGo({ a: "#ffd24a", t: "#120e06", b: "#1e1608" }), 4);
    ABG.reg("span", "Digit Span", "Watch the digits, then type them back.", "Memory", "Tap the number pad or use your keyboard.", eSpan({ a: "#d3f82b", t: T, b: B, rev: false }), 1);
    ABG.reg("span_rev", "Reverse Span", "Type the digits backwards. A classic working memory task.", "Memory", "Tap the number pad or use your keyboard. Enter them in reverse order.", eSpan({ a: "#4a9eff", t: "#050b14", b: "#0a1626", rev: true }), 1);
    ABG.reg("rotate", "Mind Rotation", "Find the shape that is only turned, never flipped.", "Logic", "Tap an answer or press 1 to 3.", eRotate({ a: "#ff6b6b", t: "#120606", b: "#1e0a0a" }), 1);
  })();

}
