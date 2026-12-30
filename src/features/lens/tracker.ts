"use client";
// Face tracking and person cut-out, on the device (MediaPipe, served from our own origin). No picture leaves the phone.
import type { FaceLandmarker, ImageSegmenter } from "@mediapipe/tasks-vision";

const VERSION = "1.5.0";   // keep equal to @mediapipe/tasks-vision in package.json (tests/unit/lens.test.ts checks it)
export type Tracker = { face: FaceLandmarker; person: ImageSegmenter };
let loading: Promise<Tracker> | null = null;

async function load(): Promise<Tracker> {
  const [vision, wasm] = await Promise.all([
    import("@mediapipe/tasks-vision"),
    fetch(`/vision/${VERSION}/vision.wasm.bin`).then(async (r) => {
      if (!r.ok || !r.body) throw new Error("vision_unavailable");
      return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    }),
  ]);
  const url = URL.createObjectURL(new Blob([wasm], { type: "application/wasm" }));
  const files = { wasmLoaderPath: `/vision/${VERSION}/vision.js`, wasmBinaryPath: url };
  const make = async (delegate: "GPU" | "CPU"): Promise<Tracker> => {
    const face = await vision.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: "/vision/face_landmarker.task", delegate }, runningMode: "VIDEO", numFaces: 1 });
    const person = await vision.ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: "/vision/selfie_segmenter.tflite", delegate }, runningMode: "VIDEO", outputConfidenceMasks: true, outputCategoryMask: false });
    return { face, person };
  };
  try { return await make("GPU").catch(() => make("CPU")); } finally { URL.revokeObjectURL(url); }
}
/** One tracker per page load: opening the camera again is instant. */
export function getTracker(): Promise<Tracker> {
  loading ??= load().catch((e) => { loading = null; throw e; });
  return loading;
}
