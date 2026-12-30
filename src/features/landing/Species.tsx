// Everyone, in two slow rows of portraits. The second row runs the other way. The copies that close the loop are hidden
// from assistive tech; with reduced motion the rows stand still and can be scrolled by hand.
import { PEOPLE, face, kind } from "./life";

function Row({ from, back = false }: { from: number; back?: boolean }) {
  const list = PEOPLE.slice(from, from + 6);
  return (
    <div className="overflow-hidden motion-reduce:overflow-x-auto">
      <ul className={`ab-faces flex w-max ${back ? "[animation-direction:reverse]" : ""}`}>
        {[0, 1, 2, 3].flatMap((copy) => list.map(({ who: k, says }) => (
          <li key={`${copy}${k}`} aria-hidden={copy > 0 || undefined} className="relative mr-3 h-[270px] w-[230px] shrink-0 overflow-hidden rounded-[18px] md:mr-5 md:h-[380px] md:w-[330px]">
            <img src={face(k)} alt="" width={560} height={560} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/75 to-transparent px-4 pb-4 pt-20 text-white md:px-5 md:pb-5"><b className="block text-[14px] text-[#d3f82b] md:text-[15px]">{kind(k)}</b><span className="mt-0.5 block text-balance text-[17px] font-semibold leading-[22px] md:text-[20px] md:leading-[26px]">{says}</span></span>
          </li>
        )))}
      </ul>
    </div>
  );
}

export function Species() {
  return <div className="space-y-3 md:space-y-5"><Row from={0} /><Row from={6} back /><p className="px-5 pt-1 text-center text-[14px] text-white/60">Example posts, not real members. Portraits made with AI.</p></div>;
}
