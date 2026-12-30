// Puts the face-tracking runtime where the browser can fetch it from our own origin (public/vision, not committed).
// Runs before `next dev` and `next build`. The wasm is stored gzipped: it is 14 MB, more than the CDN compresses by itself.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const from = new URL("../node_modules/@mediapipe/tasks-vision/", import.meta.url);
const { version } = JSON.parse(readFileSync(new URL("package.json", from), "utf8"));
const to = new URL(`../public/vision/${version}/`, import.meta.url);
if (!existsSync(new URL("vision.wasm.bin", to))) {
  mkdirSync(to, { recursive: true });
  copyFileSync(new URL("wasm/vision_wasm_internal.js", from), new URL("vision.js", to));
  writeFileSync(new URL("vision.wasm.bin", to), gzipSync(readFileSync(new URL("wasm/vision_wasm_internal.wasm", from)), { level: 9 }));
}
