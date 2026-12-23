import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "./providers";
import { THEME_BOOT } from "@/features/auth/theme";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  metadataBase: new URL(env.siteUrl),
  title: { default: "Alienbook — Tomorrow arrives as evidence", template: "%s | Alienbook" },
  description: "The social network for UAP disclosure, ancient records and the night sky. The world's reporting read every 30 minutes in eight languages, written in plain words with its sources, and the conversation around it.",
  applicationName: "Alienbook",
  // Installed web app (manifest: src/app/manifest.ts). No service worker: nothing signed-in is cached offline.
  appleWebApp: { capable: true, title: "Alienbook", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml" }, { url: "/favicon.png", type: "image/png" }], apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }] },
  openGraph: { type: "website", siteName: "Alienbook", title: "Alienbook — Tomorrow arrives as evidence", description: "Disclosure, ancient records and the night sky, read worldwide every 30 minutes and written in plain words. Every source open. Free to join.", images: [{ url: "/og.png", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title: "Alienbook — Tomorrow arrives as evidence", description: "Disclosure, ancient records and the night sky, read worldwide every 30 minutes and written in plain words. Every source open. Free to join." },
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
