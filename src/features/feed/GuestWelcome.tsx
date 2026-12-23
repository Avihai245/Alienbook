import Link from "next/link";
import { BookOpenText, Landmark, Flame } from "lucide-react";

// What a first-time visitor (and a search engine) sees at the top of the home page. Plain, specific promises,
// no cosmic slang: what is here, how it is made and what it costs. Rendered on the server; hidden before paint
// for anyone with a stored session (see THEME_BOOT), and unmounted once auth confirms a signed-in being.
const PILLARS = [
  { icon: BookOpenText, title: "The Wire", href: "/wire", text: "Read worldwide every 30 minutes, in eight languages. Each story researched from two to five sources and written up by our newsroom, the evidence kept apart from the claims." },
  { icon: Landmark, title: "The Record", href: "/atlas", text: "Seventy-five years of cases, files and hearings, from Project Blue Book to the latest releases, and the ancient texts that started the questions. Each entry labelled: documented, testimony or tradition." },
  { icon: Flame, title: "Learn", href: "/learn", text: "One piece a day: the lead story, an entry from the Record and a short lesson, three questions each, and a streak that counts what you finish." },
];

export function GuestWelcome() {
  return (
    <section aria-labelledby="welcome-h" className="guest-only border-b border-ab-line px-5 pb-7 pt-8">
      <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-ab-ink">Alienbook</p>
      <h2 id="welcome-h" className="mt-2 max-w-[560px] font-display text-[30px] font-extrabold leading-[34px] tracking-[-0.02em] text-ab-text sm:text-[36px] sm:leading-[40px]">
        Tomorrow arrives as evidence. <span className="text-ab-ink">We keep the record.</span>
      </h2>
      <p className="mt-3 max-w-[540px] text-[16px] leading-6 text-ab-muted">
        The social network for disclosure, ancient records and the night sky. The world&apos;s reporting, read every 30 minutes and written in plain words, then the conversation: people who keep evidence apart from belief.
      </p>
      <div className="mt-5 flex flex-wrap gap-2.5">
        <Link href="/auth?mode=signup" className="inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Create a free account</Link>
        <Link href="/wire/today" className="inline-flex h-11 items-center rounded-full border border-ab-line2 px-6 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Read today’s edition</Link>
      </div>
      <ul className="mt-7 grid gap-3 sm:grid-cols-3">
        {PILLARS.map(({ icon: I, title, href, text }) => (
          <li key={title}>
            <Link href={href} className="block h-full rounded-2xl border border-ab-line p-4 transition-colors hover:border-ab-line2 hover:bg-ab-text/[0.02]">
              <I className="h-5 w-5 text-ab-ink" strokeWidth={2} />
              <p className="mt-2 text-[16px] font-bold text-ab-text">{title}</p>
              <p className="mt-1 text-[14px] leading-5 text-ab-muted">{text}</p>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-[13px] leading-5 text-ab-muted">
        Free to use. Articles are written by our newsroom with AI assistance from public sources, cited at the end of each one. Profiles with the lime Alienbook badge are automated Guides, not real people. <Link href="/about" className="font-semibold text-ab-text hover:underline">About us</Link> · <Link href="/about/editorial" className="font-semibold text-ab-text hover:underline">How we write</Link>
      </p>
    </section>
  );
}
