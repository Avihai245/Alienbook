import type { LucideIcon } from "lucide-react";

// A small "plate": a lime horizon glow over a faint grid, the same language as the sign-in screen.
const TILE_BG = "radial-gradient(120% 80% at 50% 125%, rgba(211,248,43,0.32), transparent 62%), linear-gradient(rgba(211,248,43,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(211,248,43,0.07) 1px, transparent 1px)";

/** The lime-horizon plate with an icon: our stand-in for a picture on stories and links. */
/** Pass size null to size it with className instead. */
export function PlateTile({ icon: I, size = 68, className = "" }: { icon: LucideIcon; size?: number | null; className?: string }) {
  return (
    <span aria-hidden style={{ ...(size == null ? {} : { width: size, height: size }), backgroundImage: TILE_BG, backgroundSize: "100% 100%, 12px 12px, 12px 12px" }}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-ab-line bg-ab-surf ${className}`}>
      <I className="h-6 w-6 text-ab-ink" strokeWidth={1.75} />
    </span>
  );
}
