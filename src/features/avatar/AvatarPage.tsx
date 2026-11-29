"use client";
import { useState } from "react";
import { AvatarStudio, AvatarTabBar, PhotoPortraitUnavailable } from "./AvatarStudio";

/** /avatar — the design's two-option bar: photo transform (needs an AI backend) and the illustrated studio. */
export function AvatarPage() {
  const [tab, setTab] = useState<"photo" | "illustrated">("illustrated");
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <AvatarTabBar tab={tab} onTab={setTab} />
      {tab === "photo" ? <PhotoPortraitUnavailable onIllustrated={() => setTab("illustrated")} /> : <AvatarStudio />}
    </main>
  );
}
