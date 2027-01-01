import type { Metadata } from "next";
import { SignalScreen } from "@/features/signal/SignalScreen";

const title = "The Daily Signal", description = "Five true events. Put them in the order they happened. Three tries, a new one every day, no account needed.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/signal" }, openGraph: { title, description, url: "/signal" }, twitter: { card: "summary_large_image", title, description } };
export default function Page() { return <SignalScreen />; }
