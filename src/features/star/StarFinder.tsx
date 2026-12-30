"use client";
// "Find your star": pick what the day was, enter it, and the sky flies to the star whose light set out around then.
// Worked out in the browser and sent nowhere. Only sharing puts the date in a link.
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { ImageDown } from "lucide-react";
import { DateFields, readParts } from "@/features/arrival/DateFields";
import { ShareButton } from "@/features/share/ShareButton";
import { brand, saveStory, text } from "@/features/share/story";
import { JoinLink } from "@/features/landing/chrome";
import { siteUrl } from "@/lib/site";
import { drawSky } from "./draw";
import { StarSky } from "./StarSky";
import { KINDS, findStar, lightLine, lookFor, readStar, starShare, starSlug, starTitle, type Found, type Kind } from "./star";

const display = { fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" } as const;

const story = (f: Found) => saveStory(`my-star-${f.star.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, (c, w, h) => {
  const s = f.star;
  drawSky(c, w, h, { ra: s.ra, dec: s.dec, fov: 62, cx: 0.5, cy: 0.36 }, 1, { ra: s.ra, dec: s.dec, con: s.con, color: "#d3f82b", show: 1, t: 1.4 }, 2.3);
  const g = c.createLinearGradient(0, h * 0.5, 0, h); g.addColorStop(0, "rgba(1,2,2,0)"); g.addColorStop(0.35, "rgba(1,2,2,.88)"); g.addColorStop(1, "#010202"); c.fillStyle = g; c.fillRect(0, h * 0.5, w, h * 0.5);
  brand(c, 72, 120);
  let y = text(c, f.kind.card, 80, 1260, 920, 44, { weight: 700, color: "#d3f82b" });
  y = text(c, f.way === "in" ? s.name : `On its way to ${s.name}`, 80, y + 90, 920, s.name.length > 14 || f.way === "out" ? 104 : 140, { display: true, lh: 1 });
  y = text(c, f.way === "in" ? `Tonight's light from this star set out ${s.ly.toFixed(1)} years ago, around that day.` : `The light of that day is crossing space. It arrives around ${f.arrives}.`, 80, y + 6, 900, 46, { color: "#e2e5ea", lh: 1.32 });
  text(c, "Which star is yours?", 80, 1760, 900, 46, { weight: 800 }); text(c, "alienbook.io/star", 80, 1822, 900, 42, { weight: 700, color: "#d3f82b" });
}, { text: starShare(f), url: `${siteUrl()}/star/${starSlug(f)}` });

export function StarFinder({ slug, as: Title = "h1", className = "" }: { slug?: string; as?: "h1" | "h2"; className?: string }) {
  const given = useState(() => { const r = readStar(slug); return r ? findStar(r.kind, r.at) : null; })[0];
  const [found, setFound] = useState<Found | null>(given), [shown, setShown] = useState(false), [yours, setYours] = useState(!given);
  const [kind, setKind] = useState<Kind>(KINDS[0]), [on, setOn] = useState({ d: "", m: "", y: "" }), [error, setError] = useState("");
  const head = useRef<HTMLHeadingElement>(null), box = useRef<HTMLElement>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const at = readParts(on); if (!at) { setError("Enter a real date between 1900 and today."); return; }
    (document.activeElement as HTMLElement | null)?.blur?.();
    setError(""); setShown(false); setYours(true); setFound(findStar(kind, at)); box.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const again = () => { setFound(null); setShown(false); setYours(true); };
  const arrived = () => { setShown(true); requestAnimationFrame(() => { if (yours) head.current?.focus({ preventScroll: true }); }); };
  const quiet = "inline-flex h-11 items-center gap-2 rounded-full border border-white/40 px-5 text-[15px] font-bold text-white transition-colors hover:bg-white/10";
  return (
    <section ref={box} aria-label="Find your star" className={`relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-[#010202] text-white ${className}`}>
      <StarSky found={found} onArrive={arrived} className="absolute inset-0 -z-10" />
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/70 via-45% to-transparent to-75% lg:bg-gradient-to-r lg:via-black/60 lg:via-40% lg:to-70%" />
      <div className={`mx-auto mt-auto w-full max-w-[1240px] px-5 pb-10 ${found ? "pt-[46svh]" : "pt-[24svh]"} sm:px-8 lg:my-auto lg:py-28`}>
        {!found ? (
          <div className="ab-in max-w-[620px]">
            <Title className="text-balance text-[clamp(40px,5.6vw,80px)] leading-[.98] text-white" style={display}>One of these stars is yours.</Title>
            <p className="mt-4 max-w-[520px] text-[18px] leading-[27px] text-white/85 md:text-[20px] md:leading-[29px]">Starlight takes years to get here. Pick a day that matters, and find the star whose light set out around then and is reaching you tonight.</p>
            <form onSubmit={submit} noValidate className="mt-7">
              <fieldset><legend className="mb-2 text-[14px] font-semibold text-white/80">The day</legend>
                <div className="flex flex-wrap gap-2">{KINDS.map((k) => <button key={k.key} type="button" aria-pressed={k === kind} onClick={() => setKind(k)} className={`h-11 rounded-full px-4 text-[15px] font-bold transition-colors ${k === kind ? "bg-white text-black" : "border border-white/35 bg-black/40 text-white hover:bg-white/10"}`}>{k.chip}</button>)}</div>
              </fieldset>
              <div className="mt-5 flex flex-wrap items-end gap-2.5"><DateFields value={on} onChange={setOn} invalid={!!error} /><button type="submit" className="h-14 rounded-full bg-[#d3f82b] px-7 text-[17px] font-bold text-black transition-colors hover:bg-[#c2e620]">Find the star</button></div>
              <p role={error ? "alert" : undefined} className={`mt-3 text-[14px] ${error ? "font-semibold text-[#ff8d99]" : "text-white/70"}`}>{error || "Worked out on your device. We don't keep the date."}</p>
            </form>
          </div>
        ) : (
          <div className={`max-w-[600px] transition-[opacity,transform] duration-1000 ${shown ? "opacity-100" : "translate-y-4 opacity-0"}`} aria-live="polite">
            <p className="text-[16px] font-bold text-[#d3f82b]">{found.long}</p>
            <Title ref={head} tabIndex={-1} className="mt-2 text-balance text-[clamp(38px,5vw,72px)] leading-[1] text-white outline-none" style={display}>{starTitle(found, yours)}.</Title>
            <p className="mt-4 text-[18px] leading-[27px] text-white/90 md:text-[20px] md:leading-[30px]">{lightLine(found, yours)}</p>
            <p className="mt-3 text-[16px] leading-6 text-white/75">{lookFor(found.star)}</p>
            <div className={`mt-7 flex flex-wrap items-center gap-2.5 ${shown ? "" : "pointer-events-none"}`} inert={!shown}>
              {yours ? <>
                <button type="button" onClick={() => void story(found)} className="inline-flex h-12 items-center gap-2 rounded-full bg-[#d3f82b] px-6 text-[16px] font-bold text-black transition-colors hover:bg-[#c2e620]"><ImageDown className="h-5 w-5" strokeWidth={2} />Get the picture</button>
                <ShareButton up direct url={`${siteUrl()}/star/${starSlug(found)}`} text={starShare(found)} label="Send it" className="[&>button]:h-12 [&>button]:border-white/40 [&>button]:text-white" />
                <button type="button" onClick={again} className={`${quiet} h-12`}>Another day</button>
              </> : <><button type="button" onClick={again} className="inline-flex h-14 items-center rounded-full bg-[#d3f82b] px-7 text-[17px] font-bold text-black transition-colors hover:bg-[#c2e620]">Find your star</button><JoinLink className="h-14 !bg-black/40 px-6 text-[17px] !text-white ring-1 ring-white/40 hover:!bg-white/10">Join Alienbook</JoinLink></>}
            </div>
            {yours ? <p className="mt-3 text-[14px] text-white/65">The link shows the date you entered.</p> : null}
          </div>
        )}
        <p className="mt-8 text-[13px] leading-5 text-white/60">Real stars at their measured distances. <Link href="/star#about" className="text-white/75 underline underline-offset-2 hover:text-white">How it works</Link></p>
      </div>
    </section>
  );
}
