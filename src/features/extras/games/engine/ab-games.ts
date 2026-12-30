/* eslint-disable */
// @ts-nocheck
// From the design handoff (ab-games.js), with the 3D kit from ./kit. Scoring is unchanged. No network, no storage.
// Wrapped in installGameElements() so it only runs in the browser, once.
// Attributes: demo (a bot plays, silent), bare (no score or start and end text on the canvas: the page around it has them).
import { Fx, backdrop, halo, hearts, loadSprites, spr, tile } from "./kit";
import * as sfx from "./sfx";
let done = false;
export function installGameElements(): void {
  if (done || typeof window === "undefined") return;
  done = true;
  // <ab-game game="snake|breaker|runner|echo"> — four original arcade games on canvas.
  // Controls: keyboard, mouse, touch. Fires "gameover" {detail:{score}} and "score" {detail:{score}}.
  (function () {
    if (customElements.get("ab-game")) return;
    const css = (n, d) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d;
    const W = 480, H = 480;

    const NONSTOP = /^(dodge_|hop_|runner$)/;   // the score is time or distance here, so it must not pop on every step
    const ACC = { snake: "#b7e813", breaker: "#d3f82b", runner: "#ff7a1a", echo: "#7b45ff" };
    const SKY = { snake: ["#0d2413", "#050c07"], breaker: ["#14203f", "#060912"], runner: ["#2a1226", "#0a0610"], echo: ["#1d1240", "#07050f"] };
    class AbGame extends HTMLElement {
      connectedCallback() {
        this.style.display = "block"; loadSprites(); this.fx = new Fx();
        this.cv = document.createElement("canvas"); this.cv.width = W; this.cv.height = H;
        Object.assign(this.cv.style, { width: "100%", height: "auto", display: "block", touchAction: "none", outline: "none", aspectRatio: "1/1", background: "#000" });
        this.cv.tabIndex = 0; this.appendChild(this.cv); this.ctx = this.cv.getContext("2d"); this.demo = this.hasAttribute("demo"); this.bare = this.hasAttribute("bare"); if (this.demo) this.cv.style.pointerEvents = "none";
        this.fit = () => { const dpr = Math.min(3, window.devicePixelRatio || 1), k = Math.max(1, Math.min(this.demo ? 1.6 : 2.6, ((this.cv.clientWidth || W) * dpr) / W)); if (Math.abs(k - (this.k || 0)) > 0.02) { this.k = k; this.cv.width = Math.round(W * k); this.cv.height = Math.round(H * k); } };
        this.fit(); if ("ResizeObserver" in window) { this.ro = new ResizeObserver(this.fit); this.ro.observe(this.cv); }
        this.kd = (e) => { if (this.demo || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return; if (this.bare && this.state !== "play") return; if (this.alive) sfx.wake(); if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key) && this.alive) e.preventDefault(); this.key(e.key); };
        window.addEventListener("keydown", this.kd);
        this.cv.addEventListener("pointerdown", (e) => { if (!this.demo) { sfx.wake(); try { this.cv.setPointerCapture(e.pointerId); } catch {} } this.ptr(e, "down"); }); this.cv.addEventListener("pointermove", (e) => this.ptr(e, "move")); this.cv.addEventListener("pointerup", (e) => this.ptr(e, "up"));
        if (this.demo && "IntersectionObserver" in window) { this.io = new IntersectionObserver((en) => { this.hid = !en[0].isIntersecting; }, { threshold: 0.05 }); this.io.observe(this); }
        this.setup(); if (this.demo) this.start(); this.loop();
      }
      disconnectedCallback() { this.io && this.io.disconnect(); this.ro && this.ro.disconnect(); window.removeEventListener("keydown", this.kd); cancelAnimationFrame(this.raf); clearTimeout(this.tm); }
      static get observedAttributes() { return ["game"]; }
      attributeChangedCallback() { if (this.cv) { this.setup(); if (this.demo) this.start(); } }
      get game() { return this.getAttribute("game") || "snake"; }
      fire(n, score) { this.dispatchEvent(new CustomEvent(n, { detail: { score } })); }
      col() { return { acc: css("--ab-accent", "#d3f82b"), txt: "#f5f5f5", mut: "#8b98a5", line: "#262628" }; }

      /** Where the next point is won, so the burst and the number appear there. */
      mark(x, y, col, text) { this.mk = { x, y, col, text }; }
      /** Every point: a burst, a rising number and a note that climbs with the streak. */
      gain(d) {
        const m = this.mk; this.mk = null; if (d <= 0) return;
        if (NONSTOP.test(this.game)) { const q = Math.floor(this.score / 100); if (q > (this.hd || 0)) { this.hd = q; this.fx.pop(W / 2, 110, String(q * 100), "#fff"); if (!this.demo) sfx.perfect(); } return; }
        const now = performance.now(); this.st = now - (this.lg || 0) < 4000 ? (this.st || 0) + 1 : 0; this.lg = now;
        const p = m || (this.pt && now - this.pt.t < 500 ? this.pt : { x: W / 2, y: 120 }), col = (m && m.col) || this.accent();
        this.fx.burst(p.x, p.y, col, m && m.text === "Perfect" ? 22 : 13); this.fx.ring(p.x, p.y, col);
        this.fx.pop(p.x, p.y - 22, (m && m.text) || "+" + d, m && m.text === "Perfect" ? "#fff" : col);
        if (!this.demo && !/^lanes_/.test(this.game)) { if (m && m.text === "Perfect") sfx.perfect(); else sfx.good(this.st); }
      }
      accent() { const X = window.ABG && ABG.get(this.game); return (X && X.color) || ACC[this.game] || "#d3f82b"; }
      hits() { const S = this.S; return S.lives != null ? -S.lives : (S.wr || 0) + (S.miss || 0); }

      setup() {
        cancelAnimationFrame(this.raf); clearTimeout(this.tm); this.st = 0; this.hd = 0; this.mk = null; if (this.fx) { this.fx.p = []; this.fx.s = []; this.fx.r = []; } this.state = "idle"; this.score = 0; this.alive = false; this.t = 0;
        const g = this.game; const S = (this.S = {}); if (window.ABG && ABG.has(g)) { ABG.get(g).init(S, this); this.loop(); return; }
        if (g === "snake") { S.n = 20; S.cell = W / S.n; S.snake = [[10, 10], [9, 10], [8, 10]]; S.dir = [1, 0]; S.next = [1, 0]; S.food = this.food(S); S.step = 0; S.speed = 120; }
        if (g === "breaker") { S.px = W / 2; S.pw = 84; S.ball = { x: W / 2, y: H - 60, vx: 3, vy: -4 }; S.lives = 3; S.bricks = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) S.bricks.push({ x: 20 + c * 55, y: 50 + r * 24, w: 50, h: 18, a: true, r }); }
        if (g === "runner") { S.x = W / 2; S.rocks = []; S.spawn = 0; S.time = 0; S.speed = 3; S.tx = W / 2; }
        if (g === "echo") { S.seq = []; S.input = 0; S.lit = -1; S.phase = "wait"; S.pads = [[W / 2 - 120, H / 2 - 120], [W / 2 + 8, H / 2 - 120], [W / 2 - 120, H / 2 + 8], [W / 2 + 8, H / 2 + 8]]; }
        this.loop();
      }
      food(S) { let p; do { p = [Math.floor(Math.random() * S.n), Math.floor(Math.random() * S.n)]; } while (S.snake.some((s) => s[0] === p[0] && s[1] === p[1])); return p; }
      start() { if (this.state === "play") return; this.setup(); this.state = "play"; this.alive = !this.demo; if (!this.demo) this.cv.focus(); if (this.game === "echo") this.echoNext(); }
      over() { if (this.state === "over") return; this.state = "over"; this.alive = false; this.fx.hurt(); if (!this.demo) sfx.over(); if (this.demo) { this.tm = setTimeout(() => this.isConnected && this.start(), 900); return; } this.fire("gameover", this.score); }
      bot(dt) {
        const S = this.S, g = this.game; { const X = window.ABG && ABG.get(g); if (X) { X.bot && X.bot(S, this, dt); return; } }
        if (g === "snake") { const h = S.snake[0], D = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter((d) => d[0] !== -S.dir[0] || d[1] !== -S.dir[1]);
          const ok = D.filter((d) => { const x = h[0] + d[0], y = h[1] + d[1]; return x >= 0 && y >= 0 && x < S.n && y < S.n && !S.snake.some((s) => s[0] === x && s[1] === y); });
          const pool = ok.length ? ok : D; pool.sort((a, b) => Math.abs(h[0] + a[0] - S.food[0]) + Math.abs(h[1] + a[1] - S.food[1]) - (Math.abs(h[0] + b[0] - S.food[0]) + Math.abs(h[1] + b[1] - S.food[1]))); S.next = pool[0]; S.speed = 70; }
        if (g === "breaker") { S.px += (S.ball.x - S.px) * 0.16; S.px = Math.max(S.pw / 2, Math.min(W - S.pw / 2, S.px)); if (S.ball.y > H - 20) S.lives = 3; }
        if (g === "runner") { let best = S.tx, bs = 1e9; for (let x = 40; x <= W - 40; x += 20) { let r = 0; S.rocks.forEach((k) => { if (k.y > H - 300 && Math.abs(k.x - x) < k.r + 34) r += 1000 / (H - k.y + 1); }); r += Math.abs(x - S.x) * 0.02; if (r < bs) { bs = r; best = x; } } S.tx = best; }
        if (g === "echo" && S.phase === "input" && !S.botBusy) { S.botBusy = true; this.tm = setTimeout(() => { S.botBusy = false; if (this.state === "play" && S.phase === "input") this.echoPress(S.seq[S.input]); }, 520); }
      }
      addScore(n) { this.score += n; this.fire("score", this.score); }

      key(k) {
        const S = this.S, g = this.game; if (this.state === "idle" && (k === " " || k === "Enter")) return this.start();
        if (this.state !== "play") return; { const X = window.ABG && ABG.get(g); if (X) { X.key && X.key(S, this, k); return; } }
        if (g === "snake") { const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }[k]; if (m && (m[0] !== -S.dir[0] || m[1] !== -S.dir[1])) S.next = m; }
        if (g === "breaker") { if (k === "ArrowLeft" || k === "a") S.px = Math.max(S.pw / 2, S.px - 36); if (k === "ArrowRight" || k === "d") S.px = Math.min(W - S.pw / 2, S.px + 36); }
        if (g === "runner") { if (k === "ArrowLeft" || k === "a") S.tx = Math.max(20, S.tx - 70); if (k === "ArrowRight" || k === "d") S.tx = Math.min(W - 20, S.tx + 70); }
        if (g === "echo") { const m = { ArrowUp: 0, ArrowRight: 1, ArrowLeft: 2, ArrowDown: 3, "1": 0, "2": 1, "3": 2, "4": 3 }[k]; if (m != null) this.echoPress(m); }
      }
      ptr(e, type) {
        const r = this.cv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H, S = this.S, g = this.game; if (type === "down") this.pt = { x, y, t: performance.now() }; if (this.bare && this.state !== "play") return;
        if (this.state === "idle" && type === "down") return this.start();
        if (this.state === "over" && type === "down") return this.start(); { const X = window.ABG && ABG.get(g); if (X) { if (X.ptr) X.ptr(S, this, x, y, type); return; } }
        if (this.state !== "play") return;
        if (g === "breaker") S.px = Math.max(S.pw / 2, Math.min(W - S.pw / 2, x));
        if (g === "runner") S.tx = Math.max(20, Math.min(W - 20, x));
        if (g === "snake" && type === "down") S.an = [x, y]; if (g === "snake" && type === "move" && S.an && e.buttons) { const dx = x - S.an[0], dy = y - S.an[1]; if (Math.max(Math.abs(dx), Math.abs(dy)) > 26) { S.an = [x, y]; const m = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]; if (m[0] !== -S.dir[0] || m[1] !== -S.dir[1]) S.next = m; } }
        if (g === "snake" && type === "down") { const hd = S.snake[0], hx = (hd[0] + 0.5) * S.cell, hy = (hd[1] + 0.5) * S.cell; const dx = x - hx, dy = y - hy; const m = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]; if (m[0] !== -S.dir[0] || m[1] !== -S.dir[1]) S.next = m; }
        if (g === "echo" && type === "down") S.pads.forEach((p, i) => { if (x > p[0] && x < p[0] + 112 && y > p[1] && y < p[1] + 112) this.echoPress(i); });
      }
      echoNext() { const S = this.S; S.seq.push(Math.floor(Math.random() * 4)); S.input = 0; S.phase = "show"; let i = 0; const tick = () => { if (this.state !== "play") return; if (i >= S.seq.length) { S.lit = -1; S.phase = "input"; return; } S.lit = S.seq[i]; if (!this.demo) sfx.bell(S.lit); this.tm = setTimeout(() => { S.lit = -1; i++; this.tm = setTimeout(tick, 180); }, Math.max(260, 520 - S.seq.length * 18)); }; this.tm = setTimeout(tick, 600); }
      echoPress(i) { const S = this.S; if (S.phase !== "input") return; S.lit = i; if (!this.demo) sfx.bell(i); setTimeout(() => (S.lit = -1), 160); if (S.seq[S.input] !== i) return this.over(); S.input++; if (S.input === S.seq.length) { this.addScore(1); S.phase = "wait"; this.tm = setTimeout(() => this.echoNext(), 600); } }

      update(dt) {
        const S = this.S, g = this.game; if (this.demo) this.bot(dt); { const X = window.ABG && ABG.get(g); if (X) { X.update(S, this, dt); return; } }
        if (g === "snake") { S.step += dt; if (S.step < S.speed) return; S.step = 0; S.dir = S.next; const h = [S.snake[0][0] + S.dir[0], S.snake[0][1] + S.dir[1]];
          if (h[0] < 0 || h[1] < 0 || h[0] >= S.n || h[1] >= S.n || S.snake.some((s) => s[0] === h[0] && s[1] === h[1])) return this.over();
          S.snake.unshift(h); if (h[0] === S.food[0] && h[1] === S.food[1]) { this.mark((h[0] + 0.5) * S.cell, (h[1] + 0.5) * S.cell, "#ffd24a"); this.addScore(10); S.food = this.food(S); S.speed = Math.max(60, S.speed - 3); } else S.snake.pop(); }
        if (g === "breaker") { const b = S.ball, k = dt / 16; b.x += b.vx * k; b.y += b.vy * k; if (b.x < 8 || b.x > W - 8) b.vx *= -1; if (b.y < 8) b.vy *= -1;
          if (b.y > H - 30 && b.y < H - 14 && Math.abs(b.x - S.px) < S.pw / 2 + 6 && b.vy > 0) { b.vy = -Math.abs(b.vy); b.vx = ((b.x - S.px) / (S.pw / 2)) * 5; }
          for (const br of S.bricks) if (br.a && b.x > br.x && b.x < br.x + br.w && b.y > br.y && b.y < br.y + br.h) { br.a = false; b.vy *= -1; this.mark(br.x + br.w / 2, br.y + br.h / 2, `hsl(${68 - br.r * 22} 90% 60%)`); this.addScore(10 + (5 - br.r) * 2); break; }
          if (!S.bricks.some((x) => x.a)) { this.addScore(100); S.bricks.forEach((x) => (x.a = true)); b.vx *= 1.15; b.vy *= 1.15; }
          if (b.y > H) { S.lives--; if (S.lives <= 0) return this.over(); b.x = S.px; b.y = H - 60; b.vx = 3; b.vy = -4; } }
        if (g === "runner") { S.time += dt; S.x += (S.tx - S.x) * 0.2; S.speed = 3 + S.time / 9000; S.spawn += dt; if (S.spawn > Math.max(260, 700 - S.time / 60)) { S.spawn = 0; S.rocks.push({ x: 20 + Math.random() * (W - 40), y: -20, r: 10 + Math.random() * 14, v: S.speed * (0.8 + Math.random() * 0.6) }); }
          S.rocks.forEach((r) => (r.y += r.v * (dt / 16))); if (S.rocks.some((r) => Math.hypot(r.x - S.x, r.y - (H - 50)) < r.r + 12)) return this.over(); S.rocks = S.rocks.filter((r) => r.y < H + 30);
          const sc = Math.floor(S.time / 100); if (sc !== this.score) { this.score = sc; this.fire("score", sc); } }
      }
      draw() {
        const c = this.ctx, S = this.S, g = this.game, k = this.k || 1, X = window.ABG && ABG.get(g), fx = this.fx;
        c.setTransform(k, 0, 0, k, 0, 0); if (window.ABG) { ABG.k = k; ABG.acc = this.accent(); }
        c.save(); if (fx.k > 0) c.translate(Math.sin(fx.k * 41) * fx.k * 7, Math.cos(fx.k * 37) * fx.k * 6);
        if (X) X.draw(c, S, this); else this.own(c, S, g);
        fx.draw(c); c.restore();
        if (this.state !== "play" && !this.demo && !this.bare) {
          const over = this.state === "over", hp = (window.ABG && (ABG.CATALOG.find((q) => q.key === g) || {}).help) || "Arrows, A D or swipe";
          c.fillStyle = "rgba(0,0,0,0.62)"; c.fillRect(0, 0, W, H); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = "#fff"; c.font = "800 32px Figtree,sans-serif"; c.fillText(over ? "Game over" : "Tap to start", W / 2, H / 2 - 6);
          c.fillStyle = "#b9c3cf"; c.font = "600 16px Figtree,sans-serif"; c.fillText(over ? "Score " + this.score + " · tap to play again" : hp, W / 2, H / 2 + 24, W - 24);
        }
      }
      /** The four games that live in this file. */
      own(c, S, g) {
        const now = performance.now(), sky = SKY[g] || SKY.breaker; backdrop(c, sky[0], sky[1], now, this.accent());
        if (g === "snake") {
          for (let y = 0; y < S.n; y++) for (let x = 0; x < S.n; x++) if ((x + y) % 2) { c.fillStyle = "rgba(255,255,255,.028)"; c.fillRect(x * S.cell, y * S.cell, S.cell, S.cell); }
          const fx = (S.food[0] + 0.5) * S.cell, fy = (S.food[1] + 0.5) * S.cell; halo(c, fx, fy, 38, "#ffd24a", 0.5 + 0.12 * Math.sin(now / 160)); spr(c, "star3", fx, fy, 35 + Math.sin(now / 160) * 3, Math.sin(now / 500) * 0.3);
          for (let i = S.snake.length - 1; i > 0; i--) { const q = S.snake[i]; spr(c, "snakebody", (q[0] + 0.5) * S.cell, (q[1] + 0.5) * S.cell, S.cell * (1.42 - 0.35 * (i / S.snake.length))); }
          const h = S.snake[0]; spr(c, "snakehead", (h[0] + 0.5) * S.cell, (h[1] + 0.5) * S.cell, S.cell * 1.75, Math.atan2(S.dir[1], S.dir[0]));
        }
        if (g === "breaker") {
          S.bricks.forEach((b) => { if (b.a) tile(c, b.x, b.y, b.w, b.h + 3, 5, `hsl(${68 - b.r * 22} 88% 56%)`, 0); });
          halo(c, S.px, H - 24, 80, "#d3f82b", 0.32); tile(c, S.px - S.pw / 2, H - 32, S.pw, 18, 9, "#f4f6fa", 0);
          S.h = S.h || []; S.h.push([S.ball.x, S.ball.y]); if (S.h.length > 9) S.h.shift(); S.h.forEach((q, i) => { c.globalAlpha = i / 26; c.fillStyle = "#d3f82b"; c.beginPath(); c.arc(q[0], q[1], 2 + i * 0.6, 0, 7); c.fill(); }); c.globalAlpha = 1;
          halo(c, S.ball.x, S.ball.y, 28, "#d3f82b", 0.5); spr(c, "orblime", S.ball.x, S.ball.y, 22); hearts(c, S.lives);
        }
        if (g === "runner") {
          S.rocks.forEach((r, i) => { r.ph = r.ph == null ? Math.random() * 6 : r.ph; spr(c, r.ph > 3 ? "meteor" : "meteor2", r.x, r.y, r.r * 2.8, r.ph + now / 1100); });
          const tilt = Math.max(-0.5, Math.min(0.5, (S.tx - S.x) / 160)); halo(c, S.x, H - 26, 32, "#ff9a3d", 0.5 + 0.12 * Math.sin(now / 45)); spr(c, "ship_gold", S.x, H - 50, 76, tilt);
        }
        if (g === "echo") {
          const cols = ["#d3f82b", "#4a9eff", "#ff44a8", "#ffc21f"]; S.gl = S.gl || [0, 0, 0, 0];
          S.pads.forEach((p, i) => { S.gl[i] += ((S.lit === i ? 1 : 0) - S.gl[i]) * 0.35; const a = S.gl[i]; if (a > 0.04) halo(c, p[0] + 56, p[1] + 56, 130, cols[i], a * 0.75); c.globalAlpha = 0.42 + a * 0.58; tile(c, p[0] - 14 + (i % 2 ? 8 : -8) - a * 3, p[1] - 14 + (i > 1 ? 8 : -8) - a * 3, 140 + a * 6, 140 + a * 6, 26, cols[i], a); c.globalAlpha = 1; });
          c.fillStyle = "rgba(255,255,255,.88)"; c.font = "800 21px Figtree,sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(S.phase === "show" ? "Watch and listen" : S.phase === "input" ? `Your turn · ${S.input} of ${S.seq.length}` : "", W / 2, 46);
        }
        if (!this.demo && !this.bare) { c.fillStyle = "rgba(255,255,255,.9)"; c.font = "800 22px Figtree,sans-serif"; c.textAlign = "right"; c.textBaseline = "middle"; c.fillText(String(this.score), W - 14, 24); }
      }
      loop() { cancelAnimationFrame(this.raf); let last = performance.now(); const f = (t) => { const dt = Math.min(48, t - last); last = t; if (this.hid) { this.raf = requestAnimationFrame(f); return; } if (this.state === "play") { const b = this.hits(); this.update(dt); if (this.state === "play" && this.hits() > b) { this.fx.hurt(); if (!this.demo) sfx.bad(); } } this.fx.step(dt); this.draw(); this.raf = requestAnimationFrame(f); }; this.raf = requestAnimationFrame(f); }
    }
    customElements.define("ab-game", AbGame);
  })();

  // <ab-cover game="match|trivia|pulse"> — animated cover art that depicts the actual game.
  (function () {
    if (customElements.get("ab-cover")) return;
    customElements.define("ab-cover", class extends HTMLElement {
      connectedCallback() {
        this.style.cssText += ";display:block;position:absolute;inset:0"; const cv = document.createElement("canvas"); cv.style.cssText = "width:100%;height:100%;display:block"; this.appendChild(cv); const x = cv.getContext("2d");
        const COL = (window.NW && window.NW.ALL ? window.NW.ALL.map((s) => s.color) : ["#7ec8e3", "#d3f82b", "#b58cff", "#ff6b8b", "#4a9eff", "#ffb14a"]); let W = 0, H = 0, dpr = 1;
        const fit = () => { dpr = Math.min(2, devicePixelRatio || 1); W = cv.width = Math.round(cv.clientWidth * dpr) || 640; H = cv.height = Math.round(cv.clientHeight * dpr) || 400; }; fit(); this.ro = new ResizeObserver(fit); this.ro.observe(cv);
        const rr = (a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
        const game = () => this.getAttribute("game") || "match"; const t0 = performance.now();
        const draw = (now) => { this.raf = requestAnimationFrame(draw); const t = Math.max(0, (now - t0) / 1000); const u = Math.min(W, H);
          const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#0a0c10"); bg.addColorStop(1, "#050607"); x.fillStyle = bg; x.fillRect(0, 0, W, H);
          const g = game();
          if (g === "match") { const cols = 6, rows = 3, cw = u * 0.2, ch = cw * 1.3, gap = cw * 0.18, tw = cols * cw + (cols - 1) * gap, th = rows * ch + (rows - 1) * gap; const ox = (W - tw) / 2, oy = (H - th) / 2;
            for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c; const pair = i % 9; const phase = (t * 0.7 + pair * 0.9) % 6; const flip = phase < 1.4 ? Math.sin((phase / 1.4) * Math.PI) : 0; const open = flip > 0.1; const sx = Math.abs(Math.cos(flip * Math.PI * 0.5)); const px = ox + c * (cw + gap) + cw / 2, py = oy + r * (ch + gap); const col = COL[pair % COL.length];
              x.save(); x.translate(px, py); x.scale(Math.max(0.05, 1 - flip * 0.0 + 0) * (open ? 1 : 1), 1); x.scale(1 - flip * 0.25, 1);
              rr(-cw / 2, 0, cw, ch, cw * 0.1); if (open) { x.fillStyle = "#11151a"; x.fill(); x.strokeStyle = col; x.lineWidth = 2 * dpr; x.shadowColor = col; x.shadowBlur = 14 * dpr; x.stroke(); x.shadowBlur = 0; x.fillStyle = col; x.beginPath(); x.arc(0, ch * 0.4, cw * 0.18, 0, 6.283); x.fill(); x.fillStyle = "#fff"; x.font = "700 " + cw * 0.2 + "px 'IBM Plex Mono',monospace"; x.textAlign = "center"; x.fillText(["PLE","SIR","ARC","LYR","ORI","AND","REP","DRA","HUM"][pair], 0, ch * 0.78); }
              else { x.fillStyle = "#14181e"; x.fill(); x.strokeStyle = "rgba(255,255,255,.14)"; x.lineWidth = 1.5 * dpr; x.stroke(); x.strokeStyle = "rgba(211,248,43,.35)"; x.lineWidth = 1.2 * dpr; x.beginPath(); for (let k = 0; k < 8; k++) { const yy = ch * (0.18 + k * 0.095); const off = Math.sin(k * 0.9 + t) * cw * 0.12; x.moveTo(-cw * 0.2 + off, yy); x.lineTo(cw * 0.2 - off, yy + ch * 0.05); } x.stroke(); }
              x.restore(); } }
          else if (g === "trivia") { const cx = W / 2; const qw = W * 0.78, qh = H * 0.3, qx = cx - qw / 2, qy = H * 0.12; rr(qx, qy, qw, qh, 12 * dpr); x.fillStyle = "#11151a"; x.fill(); x.strokeStyle = "rgba(255,255,255,.16)"; x.lineWidth = 1.5 * dpr; x.stroke();
            x.fillStyle = "#d3f82b"; x.font = "700 " + u * 0.05 + "px 'IBM Plex Mono',monospace"; x.textAlign = "left"; x.fillText("QUESTION 0" + (1 + Math.floor((t / 5) % 8)) + " / 08", qx + qw * 0.05, qy + qh * 0.3);
            x.fillStyle = "rgba(255,255,255,.75)"; for (let k = 0; k < 2; k++) { rr(qx + qw * 0.05, qy + qh * (0.48 + k * 0.22), qw * (k ? 0.5 : 0.82), qh * 0.1, 4 * dpr); x.fill(); }
            const sel = Math.floor((t / 1.6) % 4); for (let k = 0; k < 4; k++) { const bw = qw * 0.485, bh = H * 0.15, bx = qx + (k % 2) * (bw + qw * 0.03), by = H * 0.52 + Math.floor(k / 2) * (bh + H * 0.04); const on = k === sel; const ok = on && ((t / 1.6) % 1) > 0.5; rr(bx, by, bw, bh, 8 * dpr); x.fillStyle = ok ? "rgba(211,248,43,.18)" : "#0e1217"; x.fill(); x.strokeStyle = ok ? "#d3f82b" : on ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.14)"; x.lineWidth = (ok ? 2.5 : 1.5) * dpr; x.stroke(); x.fillStyle = ok ? "#d3f82b" : "rgba(255,255,255,.55)"; rr(bx + bw * 0.08, by + bh * 0.4, bw * 0.5, bh * 0.2, 3 * dpr); x.fill(); x.font = "700 " + bh * 0.4 + "px sans-serif"; x.textAlign = "right"; x.fillText(ok ? "✓" : "", bx + bw * 0.92, by + bh * 0.66); } }
          else { const cx = W / 2, cy = H / 2, bw = W * 0.74, bh = H * 0.2; x.strokeStyle = "rgba(255,255,255,.1)"; x.lineWidth = 1.5 * dpr; for (let k = 1; k < 5; k++) { x.beginPath(); x.arc(cx, cy, u * 0.09 * k + ((t * 30) % 20) * 0, 0, 6.283); x.stroke(); }
            rr(cx - bw / 2, cy - bh / 2, bw, bh, bh / 2); x.fillStyle = "#0d1116"; x.fill(); x.strokeStyle = "rgba(255,255,255,.2)"; x.stroke(); const bandW = bw * 0.18; const g2 = x.createLinearGradient(cx - bandW / 2, 0, cx + bandW / 2, 0); g2.addColorStop(0, "rgba(211,248,43,0)"); g2.addColorStop(0.5, "rgba(211,248,43,.55)"); g2.addColorStop(1, "rgba(211,248,43,0)"); x.fillStyle = g2; x.fillRect(cx - bandW / 2, cy - bh / 2, bandW, bh);
            const mx = cx + Math.sin(t * 1.9) * (bw / 2 - bh * 0.4); const near = Math.abs(mx - cx) < bandW / 2; x.shadowColor = near ? "#d3f82b" : "#fff"; x.shadowBlur = 24 * dpr; x.fillStyle = near ? "#d3f82b" : "#fff"; x.beginPath(); x.arc(mx, cy, bh * 0.32, 0, 6.283); x.fill(); x.shadowBlur = 0;
            const ph = (t * 1.9) % 6.283; for (let k = 0; k < 3; k++) { const rp = ((t * 0.9 + k / 3) % 1); x.strokeStyle = "rgba(211,248,43," + (0.5 * (1 - rp)) + ")"; x.lineWidth = 2 * dpr; x.beginPath(); x.arc(cx, cy, bh * 0.6 + rp * u * 0.28, 0, 6.283); x.stroke(); }
            x.fillStyle = "rgba(255,255,255,.7)"; x.font = "700 " + u * 0.045 + "px 'IBM Plex Mono',monospace"; x.textAlign = "center"; x.fillText("SIGNAL LOCK  " + (near ? "PERFECT" : "TRACKING"), cx, H * 0.86); }
        }; this.raf = requestAnimationFrame(draw);
      }
      disconnectedCallback() { cancelAnimationFrame(this.raf); this.ro && this.ro.disconnect(); }
    });
  })();

}
