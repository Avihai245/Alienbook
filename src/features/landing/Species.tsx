// Everyone, in two slow rows of portraits. The second row runs the other way. The copies that close the loop are hidden
// from assistive tech; with reduced motion the rows stand still and can be scrolled by hand.
import { FACES, face, kind } from "./life";

function Row({ from, back = false }: { from: number; back?: boolean }) {
  const list = [...FACES.slice(from), ...FACES.slice(0, from)].slice(0, 6);
  return (
    <div className="overflow-hidden motion-reduce:overflow-x-auto">
      <ul className={`ab-faces flex w-max ${back ? "[animation-direction:reverse]" : ""}`}>
        {[0, 1, 2, 3].flatMap((copy) => list.map((k) => (
          <li key={`${copy}${k}`} aria-hidden={copy > 0 || undefined} className="relative mr-3 h-[200px] w-[170px] shrink-0 overflow-hidden rounded-xl md:mr-5 md:h-[330px] md:w-[290px]">
            <img src={face(k)} alt="" width={560} height={560} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/60 to-transparent px-4 pb-3 pt-12 text-[17px] font-bold text-white md:px-5 md:pb-4 md:text-[21px]">{kind(k)}</span>
          </li>
        )))}
      </ul>
    </div>
  );
}

export function Species() {
  return <div className="space-y-3 md:space-y-5"><Row from={0} /><Row from={6} back /></div>;
}
