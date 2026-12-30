// The page for a wrong address and for an error: one of the species, on black in both themes, says so plainly.
import type { ReactNode } from "react";
import type { SpeciesKey } from "@/features/species/species";

export function Lost({ who, title, body, children, inShell = true }: { who: SpeciesKey; title: string; body: string; children: ReactNode; inShell?: boolean }) {
  // `relative z-10` keeps the content above the root layout's fixed background layer.
  return (
    <main className={`relative z-10 flex min-h-screen flex-col items-center bg-[#010202] px-6 pb-24 pt-8 text-center text-white ${inShell ? "border-ab-line md:border-x" : ""}`}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[520px]" style={{ background: "radial-gradient(closest-side at 50% 45%, rgba(211,248,43,.2), transparent)" }} />
      <img src={`/species/${who}.webp`} alt="" width={560} height={560} decoding="async" className="relative h-[300px] w-[300px] [mask-image:radial-gradient(closest-side,#000_60%,transparent)] sm:h-[380px] sm:w-[380px]" />
      <h1 className="relative max-w-[520px] text-balance text-[40px] leading-[1] sm:text-[52px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" }}>{title}</h1>
      <p className="relative mt-4 max-w-[400px] text-[18px] leading-[26px] text-white/80">{body}</p>
      <div className="relative mt-7 flex flex-wrap justify-center gap-3">{children}</div>
    </main>
  );
}
export const lostMain = "inline-flex h-12 items-center rounded-full bg-[#d3f82b] px-6 text-[16px] font-bold text-black transition-colors hover:bg-[#c2e620] hover:text-black";
