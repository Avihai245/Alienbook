"use client";
// The small pieces that mark an official page: its seal, the line under its name, and what it is on its profile.
import Link from "next/link";
import { toast } from "@/components/ui/toast";
import type { OfficialPage } from "./pages";

const LABEL = "Official Alienbook page";
const DETAIL = "Run by Alienbook. Posts are automated and written with AI from the sources they list.";

/** The seal: Alienbook's lime, and a tap says exactly what it means. */
export function PageSeal({ size = 16, className = "" }: { size?: number; className?: string }) {
  const tell = (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); toast(LABEL, DETAIL); };
  return (
    <span role="button" tabIndex={0} aria-label={`${LABEL}, automated`} title={`${LABEL}. ${DETAIL}`} onClick={tell} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") tell(e); }}
      className={`ml-0.5 inline-flex shrink-0 cursor-help items-center justify-center rounded-full outline-offset-2 ${className}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
        <path fill="#d3f82b" stroke="#04110e" strokeOpacity=".18" strokeWidth=".8" d="M12 1.2l2.7 2.1 3.4-.4 1.3 3.2 3.1 1.4-.5 3.4 2 2.8-2.2 2.6.3 3.4-3.2 1.2-1.6 3-3.4-.6L12 24l-2.9-1.7-3.4.6-1.6-3-3.2-1.2.3-3.4L-1 12.7l2-2.8-.5-3.4 3.1-1.4 1.3-3.2 3.4.4z" transform="translate(1.1 .55) scale(.91)" />
        <path fill="none" stroke="#04110e" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" d="M7.4 12.4l3.1 3.1 6.1-6.6" />
      </svg>
    </span>
  );
}

export function PageLine() {
  return <Link href="/pages" className="!min-h-0 block w-full text-[13px] leading-[18px] text-ab-muted hover:underline">Official page · Automated</Link>;
}

export function PageIntro({ page }: { page: OfficialPage }) {
  return (
    <div className="mt-3">
      <p className="text-[17px] leading-6 text-ab-text">{page.about}</p>
      <p className="mt-3 rounded-2xl bg-ab-surf2 px-3.5 py-3 text-[14px] leading-5 text-ab-text2">An official Alienbook page. Its posts are automated and written with AI, and every story lists its sources. <Link href="/about/editorial" className="font-bold text-ab-text! underline!">How we write</Link></p>
    </div>
  );
}
