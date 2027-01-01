// Pictures painted by code: textures, neon and the words on the walls.
import * as THREE from "three";

export const canvasTex = (w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, repeat = false) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
};
export function neon(text: string, color: string, o: { font?: string; box?: boolean; h?: number } = {}) {
  const probe = document.createElement("canvas").getContext("2d")!, f = `800 120px ${o.font ?? "Figtree, Arial, sans-serif"}`; probe.font = f;
  const w = Math.ceil(probe.measureText(text).width) + 90;
  const tex = canvasTex(w, 200, (x) => {
    x.font = f; x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    for (const [b, a, l] of [[34, 0.9, 10], [14, 1, 6]] as const) { x.shadowColor = color; x.shadowBlur = b; x.globalAlpha = a; x.strokeStyle = color; x.lineWidth = l; x.strokeText(text, w / 2, 106); }
    x.shadowBlur = 0; x.strokeStyle = "#fff"; x.globalAlpha = 0.95; x.lineWidth = 2.5; x.strokeText(text, w / 2, 106); x.fillStyle = color; x.globalAlpha = 0.5; x.fillText(text, w / 2, 106);
    if (o.box) { x.globalAlpha = 1; x.shadowColor = color; x.shadowBlur = 16; x.strokeStyle = color; x.lineWidth = 5; x.beginPath(); x.roundRect(16, 16, w - 32, 168, 26); x.stroke(); }
  });
  const h = o.h ?? 4, m = new THREE.Mesh(new THREE.PlaneGeometry((h * w) / 200, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: new THREE.Color(1.15, 1.15, 1.15) }));
  return m;
}
