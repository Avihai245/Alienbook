"use client";
import dynamic from "next/dynamic";
import { Spinner } from "@/components/ui/Spinner";

/**
 * Beam Studio cannot draw anything without the reel engine (scene templates, canvas compositor, synth),
 * and the engine is browser-only (canvas, MediaRecorder, WebAudio). The whole screen is therefore fetched
 * on the client after the route shell, which keeps ~28 KB gzip out of the /beams/create route bundle.
 */
export const LazyBeamStudio = dynamic(() => import("./BeamStudio").then((m) => m.BeamStudio), {
  ssr: false,
  loading: () => (
    <main className="flex min-h-screen items-center justify-center border-ab-line md:border-x">
      <Spinner label="Loading Beam Studio" />
    </main>
  ),
});
