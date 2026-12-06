"use client";
// Renders a Beam (540×960 WebM, ~10 s) in the browser from one AI image and a short script: slow cinematic zoom,
// drifting stars, a pulsing aura in the lineage colour, kinetic title and lines, a soft ambient pad and the
// Alienbook mark. Uses canvas.captureStream + MediaRecorder, the same approach as Beam Studio.
const W = 540, H = 960, FPS = 30;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
function mime() {
  for (const m of ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]) if (MediaRecorder.isTypeSupported(m)) return m;
  return "video/webm";
}
function wrap(x: CanvasRenderingContext2D, text: string, max: number) {
  const words = text.split(/\s+/); const lines: string[] = []; let cur = "";
  for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (x.measureText(t).width > max && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}

export async function renderBeam(opts: { imageUrl: string; title: string; lines: string[]; color: string; handle: string; seconds?: number }): Promise<Blob> {
  const dur = opts.seconds ?? 10;
  const img = await loadImage(opts.imageUrl);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d")!;
  const stars = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.6 + 0.3, v: Math.random() * 18 + 6, a: Math.random() }));

  // Ambient pad: two detuned sines with a slow swell, mixed into the recording.
  const ac = new AudioContext(); const dest = ac.createMediaStreamDestination(); const g = ac.createGain(); g.gain.value = 0; g.connect(dest);
  const freqs = [110, 164.81, 220.5];
  const oscs = freqs.map((f) => { const o = ac.createOscillator(); o.type = "sine"; o.frequency.value = f; const og = ac.createGain(); og.gain.value = 0.12; o.connect(og).connect(g); o.start(); return o; });
  g.gain.linearRampToValueAtTime(0.35, ac.currentTime + 2); g.gain.linearRampToValueAtTime(0.35, ac.currentTime + dur - 1.5); g.gain.linearRampToValueAtTime(0, ac.currentTime + dur);

  const stream = new MediaStream([...cv.captureStream(FPS).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: mime(), videoBitsPerSecond: 3_000_000 });
  const chunks: Blob[] = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<Blob>((res) => { rec.onstop = () => res(new Blob(chunks, { type: "video/webm" })); });

  const scale = Math.max(W / img.width, H / img.height);
  const start = performance.now();
  rec.start(250);
  await new Promise<void>((resolve) => {
    const frame = () => {
      const t = (performance.now() - start) / 1000;
      if (t >= dur) { resolve(); return; }
      const k = t / dur;
      // Ken Burns: slow zoom in with a gentle drift.
      const z = scale * (1.06 + 0.12 * k);
      const iw = img.width * z, ih = img.height * z;
      x.fillStyle = "#04060b"; x.fillRect(0, 0, W, H);
      x.drawImage(img, (W - iw) / 2 - 18 * k, (H - ih) / 2 - 30 * k, iw, ih);
      // Darken top and bottom for legible text.
      const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "rgba(0,0,0,0.55)"); gr.addColorStop(0.35, "rgba(0,0,0,0)"); gr.addColorStop(0.6, "rgba(0,0,0,0.05)"); gr.addColorStop(1, "rgba(0,0,0,0.82)");
      x.fillStyle = gr; x.fillRect(0, 0, W, H);
      // Aura pulse.
      const pulse = 0.18 + 0.1 * Math.sin(t * 2.2);
      const rg = x.createRadialGradient(W / 2, H * 0.42, 20, W / 2, H * 0.42, W * 0.75); rg.addColorStop(0, `${opts.color}${Math.round(pulse * 255).toString(16).padStart(2, "0")}`); rg.addColorStop(1, "rgba(0,0,0,0)");
      x.globalCompositeOperation = "screen"; x.fillStyle = rg; x.fillRect(0, 0, W, H); x.globalCompositeOperation = "source-over";
      // Drifting stars.
      for (const s of stars) { const y = (s.y - s.v * t + H) % H; x.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + s.a * 6)); x.fillStyle = "#fff"; x.beginPath(); x.arc(s.x, y, s.r, 0, Math.PI * 2); x.fill(); }
      x.globalAlpha = 1;
      // Title (0.4 s → stays), then lines one by one.
      x.textAlign = "center"; x.shadowColor = "rgba(0,0,0,0.6)"; x.shadowBlur = 12;
      const ti = Math.min(1, Math.max(0, (t - 0.4) / 0.8));
      if (opts.title && ti > 0) {
        x.globalAlpha = ti; x.fillStyle = opts.color; x.font = "800 15px system-ui, sans-serif"; x.fillText("✦ ALIENBOOK ✦", W / 2, 96 - 10 * (1 - ti));
        x.fillStyle = "#fff"; x.font = "800 40px system-ui, sans-serif";
        wrap(x, opts.title, W - 70).forEach((l, i) => x.fillText(l, W / 2, 150 + i * 46 - 14 * (1 - ti)));
      }
      opts.lines.forEach((line, i) => {
        const a = Math.min(1, Math.max(0, (t - (2.2 + i * 2.1)) / 0.7));
        if (a <= 0) return;
        x.globalAlpha = a; x.font = "700 27px system-ui, sans-serif";
        const ls = wrap(x, line, W - 90); const y0 = H - 300 + i * 82;
        ls.forEach((l, j) => {
          const w = x.measureText(l).width + 28; x.fillStyle = "rgba(4,6,11,0.55)"; x.fillRect(W / 2 - w / 2, y0 + j * 34 - 26 - 8 * (1 - a), w, 36);
          x.fillStyle = "#fff"; x.fillText(l, W / 2, y0 + j * 34 - 8 * (1 - a));
        });
      });
      x.globalAlpha = 0.85; x.shadowBlur = 0; x.font = "600 16px system-ui, sans-serif"; x.fillStyle = "#fff"; x.fillText(`@${opts.handle} · Demo`, W / 2, H - 40);
      x.globalAlpha = 1;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  rec.stop(); oscs.forEach((o) => o.stop()); void ac.close();
  return done;
}
