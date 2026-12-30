/**
 * AlienbookLogo — the official brand mark: a lime-green chat/speech bubble
 * with a tail at the bottom-right, a black circular "face" inside, and two
 * glowing lime almond alien eyes. This is an exact recreation of the brand
 * logo so it reads identically on any background (cosmic, black & light mode).
 * The brand hexes are intentional fixed values here.
 */
export function AlienbookLogo({
  size = 32,
  className = "",
  title = "Alienbook",
}: {
  size?: number;
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label={title}
    >
      {/* Lime speech bubble body */}
      <circle cx="30" cy="28" r="25" fill="#d3f82b" />
      {/* Lime tail pointing to the bottom-right */}
      <path d="M45 43 L57 59 L38 50 Z" fill="#d3f82b" />
      {/* Black circular alien face */}
      <circle cx="30" cy="26.5" r="17.5" fill="#0a0a0a" />
      {/* Lime almond alien eyes. They blink now and again (globals.css), so the mark is alive wherever it is. */}
      <g transform="rotate(-20 23 29)"><ellipse cx="23" cy="29" rx="3.7" ry="6.1" fill="#d3f82b" className="ab-logo-eye" /></g>
      <g transform="rotate(20 37 29)"><ellipse cx="37" cy="29" rx="3.7" ry="6.1" fill="#d3f82b" className="ab-logo-eye" /></g>
    </svg>
  );
}
