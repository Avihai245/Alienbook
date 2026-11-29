import type { SVGProps } from "react";

/**
 * Ali's mark — the friendly Alienbook alien-head glyph (same shape as the
 * wordmark logo), used in place of the old "eye" icon everywhere Ali appears.
 * Accepts the same className/style/size props as a lucide icon so it can be
 * dropped into nav item lists interchangeably.
 */
export function AliMark({
  size = 20,
  className,
  style,
}: {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
} & Omit<SVGProps<SVGSVGElement>, "width" | "height" | "style">) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden
    >
      <path
        d="M16 2C9 2 4 7 4 15c0 6 4 11 8 13 1.2.6 2.5 1 4 1s2.8-.4 4-1c4-2 8-7 8-13C28 7 23 2 16 2Z"
        fill="currentColor"
      />
      <ellipse cx="11" cy="15" rx="3" ry="4.2" fill="#04110e" />
      <ellipse cx="21" cy="15" rx="3" ry="4.2" fill="#04110e" />
      <ellipse cx="11.9" cy="13.6" rx="1" ry="1.4" fill="#eafffb" />
      <ellipse cx="21.9" cy="13.6" rx="1" ry="1.4" fill="#eafffb" />
      <path
        d="M13 22c1 1.2 5 1.2 6 0"
        stroke="#04110e"
        strokeWidth="1.4"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
