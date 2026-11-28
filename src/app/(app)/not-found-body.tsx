import Link from "next/link";

/** The design's 404 block (M:2460-2468), rendered in the shell's center column. */
export function NotFoundBody() {
  return (
    <main className="relative z-10 min-h-screen border-ab-line md:border-x">
      <div className="mx-auto max-w-[380px] px-6 py-20">
        <h1 className="text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-[15px] leading-5 text-ab-muted">Try searching for something else.</p>
        <Link href="/explore" className="mt-7 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">Search</Link>
      </div>
    </main>
  );
}
