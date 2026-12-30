import type { Metadata } from "next";
import { LazyLensCamera } from "@/features/lens/LazyLensCamera";

export const metadata: Metadata = { title: "Camera", description: "Become a Reptilian, a Grey or a piece of the universe. Live lenses on your own face, on Alienbook." };
export default function Page() { return <LazyLensCamera />; }
