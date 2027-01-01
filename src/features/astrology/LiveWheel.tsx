"use client";
import { useEffect, useState } from "react";
import { places, type Place } from "./chart";
import { Wheel } from "./Wheel";

/** The chart of this minute. */
export function LiveWheel({ className = "h-full w-full" }: { className?: string }) {
  const [now, setNow] = useState<{ at: Date; p: Place[] } | null>(null);
  useEffect(() => { const at = new Date(); setNow({ at, p: places(at) }); }, []);
  return now ? <Wheel places={now.p} year={now.at.getFullYear()} className={`ab-in ${className}`} /> : null;
}
