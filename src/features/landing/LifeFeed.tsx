"use client";
// An ordinary minute on Alienbook, playing on its own: you post, someone answers, you support and answer others, a
// message arrives, and your karma rises with each of them by the amounts the site really gives (+4, +1, +2). An example,
// labelled as one. Without motion it stands at its last moment.
import { useEffect, useRef, useState } from "react";
import { Heart, Mail, MessageCircle, Repeat2 } from "lucide-react";
import { reducedMotion } from "@/features/brand/useCanvasLoop";
import type { SpeciesKey } from "@/features/species/species";
import { face, kind } from "./life";

const POST = "Cooked my grandmother's soup tonight. It finally tastes like hers.";
const ANSWER = "Come with us on Friday. There are eight of us, and one has feathers.";
/** Milliseconds each step lasts: you type, it is posted, a reply, your support, your answer, a message. */
const STEPS = [3400, 1700, 2300, 1900, 3600, 5200], LAST = STEPS.length - 1;
const KARMA = [0, 4, 4, 5, 7, 7], GAIN = ["", "+4", "", "+1", "+2", ""];

function Face({ who, small = false }: { who: SpeciesKey; small?: boolean }) {
  return <img src={face(who)} alt="" width={560} height={560} loading="lazy" decoding="async" className={`shrink-0 rounded-full object-cover ${small ? "h-8 w-8" : "h-11 w-11"}`} />;
}
function Typed({ text, ms }: { text: string; ms: number }) {
  const [n, setN] = useState(0);
  useEffect(() => { const id = setInterval(() => setN((v) => Math.min(text.length, v + 1)), ms / text.length); return () => clearInterval(id); }, [text, ms]);
  return <>{text.slice(0, n)}<span className="ml-px inline-block h-[1.05em] w-[2px] translate-y-[3px] bg-[#d3f82b]" /></>;
}
function Post({ who, name, text, liked = false, children }: { who: SpeciesKey; name: string; text: string; liked?: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-white/12 px-4 py-4 sm:px-5">
      <Face who={who} />
      <div className="min-w-0 flex-1">
        <p className="text-[16px] font-bold leading-5">{name}</p>
        <p className="mt-1 text-[16px] leading-[22px] text-white/90">{text}</p>
        <div className="mt-2.5 flex gap-6 text-[14px] font-semibold leading-[18px] text-white/60 [&_span]:flex [&_span]:items-center [&_span]:gap-1.5"><span className={liked ? "text-[#ff4d6d]" : ""}><Heart className={`h-[18px] w-[18px] transition-transform duration-300 ${liked ? "scale-125 fill-current" : ""}`} />Like</span><span><MessageCircle className="h-[18px] w-[18px]" />Comment</span><span><Repeat2 className="h-[18px] w-[18px]" />Share</span></div>
        {children}
      </div>
    </div>
  );
}
function Reply({ who, name, children }: { who: SpeciesKey; name: string; children: React.ReactNode }) {
  return <div className="ab-drop mt-3 flex gap-2.5"><Face who={who} small /><p className="min-w-0 flex-1 rounded-[18px] rounded-tl-[5px] bg-white/10 px-3.5 py-2 text-[15px] leading-[21px]"><b className="block">{name}</b>{children}</p></div>;
}

export function LifeFeed() {
  const box = useRef<HTMLDivElement>(null), [step, setStep] = useState(0), [seen, setSeen] = useState(false);
  useEffect(() => {
    if (reducedMotion()) { setStep(LAST); return; }
    const el = box.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.3 });
    io.observe(el); return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!seen) return;
    const id = setTimeout(() => setStep((s) => (s === LAST ? 0 : s + 1)), STEPS[step]);
    return () => clearTimeout(id);
  }, [seen, step]);
  return (
    <figure className="mx-auto w-full max-w-[560px]">
      <div ref={box} role="img" aria-label="Example of the Alienbook feed. You post about dinner and gain 4 karma. An Aquatic answers. You support a Felinoid's post for 1 karma and answer a newcomer for 2. Then a private message arrives." className="relative h-[660px] overflow-hidden rounded-[22px] border border-white/20 bg-[#070908] text-white shadow-[0_0_120px_rgba(211,248,43,.13)]">
        <div aria-hidden>
          <div className="flex h-[60px] items-center justify-between border-b border-white/12 px-4 sm:px-5">
            <span className="text-[19px] font-bold">Home</span>
            <span className="relative flex items-baseline gap-2 text-[15px] text-white/70">Your karma <b key={KARMA[step]} className="ab-say text-[24px] tabular-nums leading-none text-[#d3f82b]">{KARMA[step]}</b>
              {GAIN[step] ? <span key={step} className="ab-gain absolute -bottom-7 right-0 z-10 rounded-full bg-[#d3f82b] px-2.5 py-0.5 text-[15px] font-bold text-black">{GAIN[step]}</span> : null}</span>
          </div>
          <div className="flex items-start gap-3 border-b border-white/12 px-4 py-4 sm:px-5">
            <Face who="human" />
            <p className={`min-h-[44px] flex-1 pt-2.5 text-[17px] leading-6 ${step === 0 ? "" : "text-white/50"}`}>{step === 0 && seen ? <Typed text={POST} ms={2700} /> : "What's on your mind?"}</p>
            <span className={`mt-1 rounded-full bg-[#d3f82b] px-4 py-1.5 text-[15px] font-bold text-black transition-opacity duration-500 ${step === 0 ? "" : "opacity-45"}`}>Post</span>
          </div>
          {/* The list moves up under the composer as the answers arrive, so the last of them stays in view. */}
          <div className="h-[660px] overflow-hidden"><div className={`transition-transform duration-700 ${step >= 5 ? "-translate-y-[200px] sm:-translate-y-[110px]" : step === 4 ? "-translate-y-[130px] sm:-translate-y-[40px]" : ""}`}>
          {step >= 1 ? <div className="ab-drop"><Post who="human" name="You" text={POST}>{step >= 2 ? <Reply who="aquatic" name="Aquatic">Save me a bowl.</Reply> : null}</Post></div> : null}
          <Post who="felinoid" name="Felinoid" text="An hour in a warm window. Best part of my day." liked={step >= 3} />
          <Post who="nordic" name="Nordic" text="New in town and I know nobody. Where do people go on a Friday?">{step >= 4 ? <Reply who="human" name="You">{step === 4 ? <Typed text={ANSWER} ms={2700} /> : ANSWER}</Reply> : null}</Post>
          </div></div>
          {step >= 5 ? <div className="ab-drop absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-2xl bg-[#d3f82b] p-3.5 text-black sm:inset-x-4 sm:bottom-4"><Face who="nordic" /><p className="min-w-0 flex-1 text-[16px] leading-[21px]"><b className="block">Nordic</b>I&apos;m in. What do I bring?</p><Mail className="h-6 w-6" /></div> : null}
        </div>
      </div>
      <figcaption className="mt-3 text-balance text-center text-[14px] text-white/60">An example, not real members. Portraits made with AI.</figcaption>
    </figure>
  );
}
