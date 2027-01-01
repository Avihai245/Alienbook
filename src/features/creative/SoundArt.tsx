"use client";
// The picture of a track, and in plain words what kind of sound it is.
import { useState } from "react";
import { AudioLines, Bell, CloudRain, Music, Waves, Wind, type LucideIcon } from "lucide-react";
import { trackArt, type Track } from "./sound-engine";

export const soundCover = (id: string) => `/sound/art/${id}.webp`;
/** The same picture, large enough to fill a screen. */
export const soundPlace = (id: string) => `/sound/full/${id}.webp`;

/** What someone will hear, in one or two words. */
export function kindOf(t: Track): { label: string; icon: LucideIcon } {
  if (t.breath) return { label: "Breathing", icon: Wind };
  if (t.song) return { label: "Song", icon: Music };
  if (t.melody) return { label: "Live melody", icon: Music };
  if (t.noise === "rain") return { label: "Rain", icon: CloudRain };
  if (t.noise === "waves") return { label: "Sea waves", icon: Waves };
  if (t.bowls) return { label: "Singing bowls", icon: Bell };
  return { label: "Soft tone", icon: AudioLines };
}

export function SoundArt({ track, eager, className = "" }: { track: Track; eager?: boolean; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span aria-hidden className={`block h-full w-full ${className}`} style={{ background: trackArt(track) }} />;
  return <img src={soundCover(track.id)} alt="" width={560} height={560} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} onError={() => setFailed(true)} style={{ background: trackArt(track) }} className={`h-full w-full object-cover ${className}`} />;
}
