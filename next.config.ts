import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseOrigin = (() => {
  try {
    return new URL(supabaseUrl).origin;
  } catch {
    return "";
  }
})();
const supabaseWs = supabaseOrigin.replace(/^http/, "ws");
const isDev = process.env.NODE_ENV !== "production";
// Media from a local (http) Supabase stack: dev server, and production builds tested against the local stack. A real
// deployment uses an https Supabase origin, which `https:` already covers, so this adds nothing there.
const localMedia = isDev ? " http://127.0.0.1:54321" : supabaseOrigin.startsWith("http://") ? ` ${supabaseOrigin}` : "";

// Content-Security-Policy. User content is rendered as text (never as HTML), and media is only
// loaded from https/blob. Next.js needs inline scripts for hydration, so script-src allows
// 'unsafe-inline'; 'unsafe-eval' is only allowed in development for React Refresh.
const csp = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' only allows compiling WebAssembly (the on-device face tracking of the lenses), never eval() of text.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "script-src-attr 'none'",   // no inline event handlers, ever
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:" + localMedia,
  "media-src 'self' blob: https:" + localMedia,
  `connect-src 'self' blob: ${supabaseOrigin} ${supabaseWs}`.trim(),
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Allows a verification build next to a running dev server (NEXT_DIST_DIR=.next-verify). Amplify uses .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  // Share cards (next/og) read their fonts from disk at request time.
  outputFileTracingIncludes: { "/**/*": ["./src/assets/og/*.ttf", "./src/assets/og/games/*.jpg"] },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The versioned face-tracking runtime never changes under its address.
      { source: "/vision/:version/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/vision/:file", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      // Private areas must never be cached by shared caches or indexed.
      {
        source: "/(admin|messages|settings|notifications|bookmarks)(.*)",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
  // The production branch is also served at Amplify's own address. Send people and crawlers to the real domain so
  // there is one canonical site (duplicate hosts split search ranking and confuse sign-in redirects).
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "main.d2llbawqgd2920.amplifyapp.com" }],
        destination: "https://alienbook.io/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
