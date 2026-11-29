"use client";
import { useId } from "react";

// <ab-ali> from freq-field.js: the v2 Ali nav glyph. Colors follow the theme through CSS variables.
export function AliGlyph({ size = 26, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="Ali" className={`ab-ali shrink-0 overflow-visible ${className ?? ""}`}>
      <defs><radialGradient id={`g${id}`} cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="var(--ab-ali-lime)" stopOpacity="var(--ab-ali-glow)" /><stop offset="1" stopColor="var(--ab-ali-lime)" stopOpacity="0" /></radialGradient></defs>
      <circle className="ab-ali-pulse" cx="32" cy="32" r="30" fill={`url(#g${id})`} />
      <circle cx="32" cy="32" r="21" fill="none" stroke="var(--ab-ali-lime)" strokeWidth="4.5" />
      <path d="M12 54 L52 10" stroke="var(--ab-ali-lime)" strokeWidth="5" strokeLinecap="round" />
      <g className="ab-ali-orbit"><circle cx="32" cy="2.5" r="3" fill="var(--ab-ali-spark)" /></g>
      <path d="M51 12 L52.4 16 L56.5 17.4 L52.4 18.8 L51 23 L49.6 18.8 L45.5 17.4 L49.6 16 Z" fill="var(--ab-ali-spark)" />
    </svg>
  );
}
