import Link from "next/link";
import { BookOpenText, Landmark, Flame } from "lucide-react";

// What a first-time visitor (and a search engine) sees at the top of the home page: one line on what this is, the
// two ways in, and how it is made. Kept short so the timeline starts above the fold. Rendered on the server; hidden
// before paint for anyone with a stored session (see THEME_BOOT), and unmounted once auth confirms a signed-in being.
const WAYS = [
  { icon: BookOpenText, title: "The Wire", href: "/wire" },
  { icon: Landmark, title: "The Record", href: "/atlas" },
  { icon: Flame, title: "Learn", href: "/learn" },
];

export function GuestWelcome() {
  return (
    <section aria-labelledby="welcome-h" className="guest-only border-b border-ab-line px-4 pb-5 pt-5">
      <h2 id="welcome-h" className="max-w-[560px] font-display text-[26px] font-extrabold leading-[30px] tracking-[-0.02em] text-ab-text sm:text-[30px] sm:leading-[34px]">
        Tomorrow arrives as evidence. <span className="text-ab-ink">We keep the record.</span>
      </h2>
      <p className="mt-2 max-w-[540px] text-[15px] leading-[21px] text-ab-muted">
        The social network for disclosure, ancient records and the night sky. The world&apos;s reporting, read every 30 minutes and written up with its sources, then the conversation.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link href="/auth?mode=signup" className="inline-flex h-10 items-center rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Create a free account</Link>
        <Link href="/wire/today" className="inline-flex h-10 items-center rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Read today’s edition</Link>
        <span className="flex flex-wrap gap-1">
          {WAYS.map(({ icon: I, title, href }) => (
            <Link key={title} href={href} className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold text-ab-text2 hover:bg-ab-text/[0.06] hover:text-ab-text"><I className="h-4 w-4 text-ab-ink" strokeWidth={2} />{title}</Link>
          ))}
        </span>
      </div>
      <p className="mt-3 text-[12px] leading-4 text-ab-muted">
        Free. Articles are written by our newsroom with AI assistance and cite their sources. Profiles with the lime badge are automated Guides. <Link href="/about" className="font-semibold text-ab-text hover:underline">About</Link> · <Link href="/about/editorial" className="font-semibold text-ab-text hover:underline">How we write</Link>
      </p>
    </section>
  );
}
