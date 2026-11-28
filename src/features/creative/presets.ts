// Lineage filter presets (CSS filter chains, strength k in 0..1) and the MediaRecorder MIME pick,
// shared by Beam Studio (reel-engine.ts) and Being Studio. No canvas or template data here.
export type PresetKey = "none" | "pleiadian" | "sirian" | "lyran" | "reptilian" | "aurora" | "solar" | "dream" | "void";
export const PRESETS: Record<PresetKey, { name: string; f: (k: number) => string; tint: string | null }> = {
  none: { name: "Original", f: () => "", tint: null },
  pleiadian: { name: "Pleiadian", f: (k) => `saturate(${1 + 0.35 * k}) hue-rotate(${-18 * k}deg) brightness(${1 + 0.08 * k}) contrast(${1 + 0.06 * k})`, tint: "#7ec8e3" },
  sirian: { name: "Sirian", f: (k) => `hue-rotate(${14 * k}deg) saturate(${1 + 0.3 * k}) contrast(${1 + 0.15 * k})`, tint: "#3a5bff" },
  lyran: { name: "Lyran", f: (k) => `sepia(${0.4 * k}) saturate(${1 + 0.5 * k}) brightness(${1 + 0.07 * k})`, tint: "#ffb14a" },
  reptilian: { name: "Reptilian", f: (k) => `hue-rotate(${55 * k}deg) saturate(${1 + 0.6 * k}) contrast(${1 + 0.25 * k})`, tint: "#3fd07d" },
  aurora: { name: "Aurora", f: (k) => `hue-rotate(${110 * k}deg) saturate(${1 + 0.8 * k}) brightness(${1 + 0.05 * k})`, tint: "#b58cff" },
  solar: { name: "Solar", f: (k) => `sepia(${0.55 * k}) saturate(${1 + 0.6 * k}) brightness(${1 + 0.1 * k})`, tint: "#ffd24a" },
  dream: { name: "Dream", f: (k) => `blur(${1.2 * k}px) brightness(${1 + 0.1 * k}) saturate(${1 + 0.2 * k})`, tint: "#ff9ad5" },
  void: { name: "Void", f: (k) => `grayscale(${k}) contrast(${1 + 0.3 * k}) brightness(${1 - 0.15 * k})`, tint: null },
};

export function pickRecorderMime() {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
}
