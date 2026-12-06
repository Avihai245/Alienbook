import { AlienbookLogo } from "./AlienbookLogo";

/** Logo + "Alienbook" wordmark, with an optional breathing glow. Used on sign-in, onboarding and splash surfaces. */
export function AlienbookWordmark({ size = 56, glow = true, className = "" }: { size?: number; glow?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <span className="relative inline-flex">
        {glow ? <span aria-hidden className="absolute inset-[-30%] rounded-full motion-safe:animate-[ab-glow_3.4s_ease-in-out_infinite]" style={{ background: "radial-gradient(circle, rgba(211,248,43,0.35), transparent 65%)" }} /> : null}
        <AlienbookLogo size={size} className="relative" />
      </span>
      <span className="font-extrabold tracking-[-0.04em] text-ab-text" style={{ fontSize: size * 0.62 }}>
        <span className="text-ab-ink">A</span>lienbook
      </span>
    </span>
  );
}
