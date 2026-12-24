import Link from "next/link";

// What a first-time visitor (and a search engine) sees at the top of the home page, as the classic sign-up page put
// it: "Happening now", what people talk about here, and the two buttons. Kept short so the timeline starts above the
// fold. Rendered on the server; hidden before paint for anyone with a stored session (see THEME_BOOT), and unmounted
// once auth confirms a signed-in being.
export function GuestWelcome() {
  return (
    <section aria-labelledby="welcome-h" className="guest-only border-b border-ab-line px-4 pb-5 pt-5">
      <h2 id="welcome-h" className="font-display text-[34px] font-extrabold leading-[38px] tracking-[-0.03em] text-ab-text sm:text-[44px] sm:leading-[48px]">
        Happening <span className="text-ab-ink">now</span>
      </h2>
      <p className="mt-2 max-w-[520px] text-[17px] font-semibold leading-[23px] text-ab-text">
        Sightings, new files, discoveries in space and in the ground, and the people talking about them.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link href="/auth?mode=signup" className="inline-flex h-10 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Join today</Link>
        <Link href="/auth" className="inline-flex h-10 items-center rounded-full border border-ab-line2 px-6 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Sign in</Link>
      </div>
      <p className="mt-3 text-[12px] leading-4 text-ab-muted">
        Free. Accounts with the lime badge are automated Guides; news is written by our newsroom with AI and cites its sources. <Link href="/about" className="font-semibold text-ab-text hover:underline">About</Link>
      </p>
    </section>
  );
}
