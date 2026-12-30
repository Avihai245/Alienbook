// "What the research says" on /sound: each line states a finding at the strength its source supports, and links to it.
import { ArrowUpRight } from "lucide-react";

const ITEMS: { strength: "Good evidence" | "Early" | "Mixed" | "Tradition"; title: string; body: string; source: string; href: string; also?: { source: string; href: string } }[] = [
  { strength: "Good evidence", title: "Music eases stress", body: "Across 104 controlled trials with 9,617 people, music lowered stress in both body and mind. The effects were small to medium.", source: "de Witte and others, 2020", href: "https://doi.org/10.1080/17437199.2019.1627897" },
  { strength: "Good evidence", title: "Music before bed helps sleep", body: "In a Cochrane review of adults with insomnia, listening for 25 to 60 minutes a day improved sleep quality. Certainty was moderate.", source: "Jespersen and others, 2022", href: "https://doi.org/10.1002/14651858.CD010459.pub3" },
  { strength: "Good evidence", title: "Slow breathing calms the heart", body: "A review of 223 studies found that slow breathing raises heart rate variability, a sign of the body's rest system at work. The lotus breathes six times a minute.", source: "Laborde and others, 2022", href: "https://pure.solent.ac.uk/en/publications/effects-of-voluntary-slow-breathing-on-heart-rate-and-heart-rate-/" },
  { strength: "Mixed", title: "Binaural beats", body: "A review of 22 studies found a medium effect on thinking, anxiety and pain. Whether they really tune brainwaves is open: in a later review, 5 of 14 studies agreed and 8 did not.", also: { source: "2019 meta-analysis", href: "https://doi.org/10.1007/s00426-018-1066-8" }, source: "Ingendoh and others, 2023", href: "https://doi.org/10.1371/journal.pone.0286023" },
  { strength: "Early", title: "Singing bowls", body: "62 people felt less tense after one session. There was no comparison group, so the bowls may not be the whole reason.", source: "Goldsby and others, 2017", href: "https://doi.org/10.1177/2156587216668109" },
  { strength: "Tradition", title: "528 Hz, 852 Hz and the chakras", body: "These come from spiritual tradition. The science is thin: one 528 Hz study found less tension, with nine people. Enjoy them for the sound and the meaning.", source: "Akimoto and others, 2018", href: "https://doi.org/10.4236/health.2018.109088" },
];

export function SoundResearch() {
  return (
    <section className="px-4 pt-12 sm:px-6" aria-labelledby="research-h">
      <h2 id="research-h" className="text-[21px] font-extrabold tracking-[-0.02em] text-ab-text">What the research says</h2>
      <p className="text-[13px] text-ab-muted">What is well supported, what is early, and what is tradition.</p>
      <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
        {ITEMS.map((i) => (
          <div key={i.title} className="border-t border-ab-line py-4">
            <dt className="flex items-center justify-between gap-3 text-[16px] font-bold text-ab-text">{i.title}<span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-bold ${i.strength === "Good evidence" ? "bg-ab-accent text-ab-onaccent" : "bg-ab-surf2 text-ab-text2"}`}>{i.strength}</span></dt>
            <dd className="mt-1 text-[14px] leading-5 text-ab-text2">{i.body} {[i.also, i].map((l) => l ? <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="mr-2 inline-flex items-center gap-0.5 font-semibold text-ab-ink hover:underline">{l.source}<ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} /></a> : null)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
