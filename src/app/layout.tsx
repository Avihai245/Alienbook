import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "./providers";
import { THEME_BOOT } from "@/features/auth/theme";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  metadataBase: new URL(env.siteUrl),
  title: { default: "Alienbook — Disclosure, ancient records and inner practice, with sources", template: "%s | Alienbook" },
  description: "A community and reading room for UAP disclosure, the ancient record and the inner work of breath and attention. Daily briefs, short courses and open discussion, every article with its sources.",
  applicationName: "Alienbook",
  // Installed web app (manifest: src/app/manifest.ts). No service worker: nothing signed-in is cached offline.
  appleWebApp: { capable: true, title: "Alienbook", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml" }, { url: "/favicon.png", type: "image/png" }], apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }] },
  openGraph: { type: "website", siteName: "Alienbook", title: "Alienbook — the open questions, with the sources on the table", description: "Daily disclosure briefs, the documented record and short courses on breath and attention. Free to join.", images: [{ url: "/og.png", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title: "Alienbook — the open questions, with the sources on the table", description: "Daily disclosure briefs, the documented record and short courses on breath and attention. Free to join." },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: "#000000", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Root App Router layout: this stylesheet loads on every page (the rule targets pages/_document). */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=Saira:wght@300;400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap" />
      </head>
      <body>
        <div aria-hidden className="pointer-events-none fixed inset-0 z-0 bg-ab-bg" />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
