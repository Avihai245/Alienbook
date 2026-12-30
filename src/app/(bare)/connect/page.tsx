import type { Metadata } from "next";
import { Suspense } from "react";
import { ConnectPage } from "@/features/neuro/ConnectPage";
export const metadata: Metadata = {
  title: "Hands-free control",
  description: "Use Alienbook with a cursor you move by brain implant, eye gaze or head mouse: press by holding still, scroll without clicking, type on a large keyboard.",
  alternates: { canonical: "/connect" },
};
export default function Page() { return <Suspense><ConnectPage /></Suspense>; }
