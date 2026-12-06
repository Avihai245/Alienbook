"use client";
import { useId } from "react";

// Ali's mark is the Alienbook logo come alive: the lime bubble with the alien face, eyes that glow and blink, and a
// spark orbiting it. Same shapes as AlienbookLogo so Ali always reads as "us". Motion stops with reduced motion.
export function AliGlyph({ size = 26, className, still }: { size?: number; className?: string; still?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="Ali" className={`ab-ali shrink-0 overflow-visible ${className ?? ""}`}>
      <defs>
        <radialGradient id={`g${id}`} cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#d3f82b" stopOpacity="var(--ab-ali-glow)" /><stop offset="1" stopColor="#d3f82b" stopOpacity="0" /></radialGradient>
        <radialGradient id={`e${id}`} cx="50%" cy="35%" r="70%"><stop offset="0" stopColor="#f4ffc2" /><stop offset=".55" stopColor="#d3f82b" /><stop offset="1" stopColor="#8fb300" /></radialGradient>
      </defs>
      <circle className={still ? "" : "ab-ali-pulse"} cx="32" cy="30" r="31" fill={`url(#g${id})`} />
      <circle cx="30" cy="28" r="25" fill="#d3f82b" />
      <path d="M45 43 L57 59 L38 50 Z" fill="#d3f82b" />
      <circle cx="30" cy="26.5" r="17.5" fill="#0a0a0a" />
      <g className={still ? "" : "ab-ali-blink"}>
        <ellipse cx="23" cy="29" rx="3.7" ry="6.1" fill={`url(#e${id})`} transform="rotate(-20 23 29)" />
        <ellipse cx="37" cy="29" rx="3.7" ry="6.1" fill={`url(#e${id})`} transform="rotate(20 37 29)" />
      </g>
      <circle cx="21.6" cy="26" r="1.1" fill="#fff" opacity=".9" />
      <circle cx="35.6" cy="26" r="1.1" fill="#fff" opacity=".9" />
      {!still ? <g className="ab-ali-orbit"><path d="M32 -1.5 L33.3 2.2 L37 3.5 L33.3 4.8 L32 8.5 L30.7 4.8 L27 3.5 L30.7 2.2 Z" fill="var(--ab-ali-spark)" /></g> : null}
    </svg>
  );
}
