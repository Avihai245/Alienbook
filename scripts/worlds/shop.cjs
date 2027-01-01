// Takes the pictures of everything in the shop, from the game's own shop floor. Needs the dev server on :3000 (window.__world).
//   node scripts/worlds/shop.cjs            → public/games/worlds/shop/<key>.webp
const fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const OUT = path.join(__dirname, "../../public/games/worlds/shop"), keys = [...fs.readFileSync(path.join(__dirname, "../../src/features/worlds/shop.ts"), "utf8").matchAll(/it\("(\w+)", "(\w+)"/g)].map((m) => `${m[1]}_${m[2]}`);
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: 480, height: 480 } }), p = await c.newPage();
  await p.addInitScript(() => Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 2 })); await p.goto("http://localhost:3000/every-world"); await p.getByRole("button", { name: /^(Keep playing|Play)$/ }).click({ timeout: 60000 }); await p.waitForFunction("window.__world", null, { timeout: 60000 }); await p.evaluate("__world.setPaused(true)");
  for (const key of keys) {
    const url = await p.evaluate(async (key) => {
      const g = window.__world, kind = key.split("_")[0], body = { suit: "nordic", head: "reptilian", back: "blue_avian" }[kind] ?? "grey"; g.being = { ...g.being, key: body }; g.shop({ key, kind }, {}, { right: 0, bottom: 0 }); const s = g.studio; await new Promise((f) => setTimeout(f, 900)); if (s.fig) await s.fig.ready;
      const wing = key === "back_wings"; s.t = 2.2; s.turn = s.to = kind === "back" ? 2.5 : kind === "suit" || kind === "head" ? -0.42 : -0.75; s.far = s.aim.far *= kind === "suit" ? 0.86 : kind === "back" ? (wing ? 1.05 : 0.72) : kind === "car" ? 0.74 : kind === "head" ? 0.8 : 0.78; if (kind === "back") s.aim.high *= 1.22; if (kind === "head") s.aim.high *= 1.05; s.high = s.aim.high; s.idle = -9; s.jump = wing ? 1 : 0; for (let i = 0; i < 16; i++) s.fig?.pose(0.05, { speed: 0, air: wing });
      s.draw(0.001, 480, 480, { right: 0, bottom: 0 }); const c = document.createElement("canvas"); c.width = c.height = 240; const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(g.canvas, 0, 0, 240, 240); return c.toDataURL("image/webp", 0.86);
    }, key); fs.writeFileSync(path.join(OUT, `${key}.webp`), Buffer.from(url.split(",")[1], "base64"));
  }
  console.log(`${keys.length} pictures`); await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
