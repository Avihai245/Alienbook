// Turning the 3D graphics on. A browser can refuse for a moment (just after another page used the graphics card, or
// after it recovered from a problem), so this asks more than once, and for less each time.
const ASKS: { attrs: WebGLContextAttributes; full: boolean }[] = [
  { attrs: { antialias: true, powerPreference: "high-performance" }, full: true },
  { attrs: { antialias: false, powerPreference: "default" }, full: false },
  { attrs: { antialias: false, powerPreference: "low-power" }, full: false },
];
const WAITS = [0, 500, 1200, 2200];

export type Opened = { gl: WebGL2RenderingContext; full: boolean } | { gl: null; why: string };

/** Asks for WebGL 2. `full` is false when only a lighter setting was given: play with the lighter graphics then. */
export async function openGraphics(canvas: HTMLCanvasElement, stop: () => boolean = () => false, waits = WAITS): Promise<Opened> {
  let why = typeof WebGL2RenderingContext === "undefined" ? "no WebGL 2 in this browser" : "WebGL 2 refused";
  const note = (e: Event) => { const m = (e as WebGLContextEvent).statusMessage; if (m) why = m; };
  canvas.addEventListener("webglcontextcreationerror", note);
  try {
    for (const ms of waits) {
      if (ms) await new Promise((f) => setTimeout(f, ms));
      if (stop()) break;
      for (const a of ASKS) {
        const gl = canvas.getContext("webgl2", { alpha: true, depth: true, stencil: false, premultipliedAlpha: true, ...a.attrs });
        if (gl && !gl.isContextLost()) return { gl, full: a.full };
      }
    }
  } finally { canvas.removeEventListener("webglcontextcreationerror", note); }
  return { gl: null, why };
}

/** Gives the graphics card back at once, instead of whenever the browser gets to it. */
export function closeGraphics(gl: WebGL2RenderingContext) { try { if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext(); } catch { /* already gone */ } }
