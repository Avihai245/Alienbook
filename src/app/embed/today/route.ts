import { env } from "@/lib/env";
import { onThisDay } from "@/features/daily/daily";
import { eventDate } from "@/features/atlas/format";
import { timelineSlug } from "@/features/briefs/slug";
import { xml as esc } from "@/features/seo/xml";

// "Today in UFO history", a small card any website can show in a frame (next.config.ts allows framing for /embed only).
// Plain HTML with no scripts, no cookies and no visitor data.
export const revalidate = 3600;
export function GET() {
  const { event: e, days, years } = onThisDay(new Date());
  const when = days === 0 ? `Today, ${years} years ago` : eventDate(e.date);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Today in UFO history</title>
<style>*{box-sizing:border-box}body{margin:0;font:16px/1.45 system-ui,sans-serif;background:#000;color:#fff}a{color:inherit;text-decoration:none;display:flex;flex-direction:column;min-height:100vh;padding:20px;border:1px solid #2a2a2e;border-radius:18px}a:hover h1{text-decoration:underline}p{margin:0}.w{color:#d3f82b;font-weight:600;font-size:14px}h1{font-size:21px;line-height:1.2;margin:8px 0}.b{color:#b9b9c0;font-size:15px;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}.f{margin-top:auto;padding-top:14px;font-size:14px;color:#fff}</style></head>
<body><a href="${esc(`${env.siteUrl}/atlas/timeline/${timelineSlug(e)}`)}" target="_blank" rel="noopener"><p class="w">UFO history · ${esc(when)}</p><h1>${esc(e.title)}</h1><p class="b">${esc(e.body)}</p><p class="f">Read it on Alienbook</p></a></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
