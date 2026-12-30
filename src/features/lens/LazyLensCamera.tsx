"use client";
import dynamic from "next/dynamic";
import { Suspense } from "react";
import type { LensId } from "./lenses";

const Loading = () => <main className="fixed inset-0 z-[80] flex items-center justify-center bg-black text-[16px] text-white/80"><p role="status">Opening the camera…</p></main>;
// Camera, WebGL and recording exist only in the browser; the shaders stay out of every other page.
const Camera = dynamic(() => import("./LensCamera").then((m) => m.LensCamera), { ssr: false, loading: Loading });
export function LazyLensCamera({ initial }: { initial?: LensId }) { return <Suspense fallback={<Loading />}><Camera initial={initial} /></Suspense>; }
