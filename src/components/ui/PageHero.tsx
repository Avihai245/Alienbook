// The opening of a section: its own colour, its 3D picture (public/places, the same as on More) and one line in the
// brand's display face. One look for every section, in the black and the white theme.
import type { ReactNode } from "react";

export function PageHero({ art, tone, ink = "#101014", title, as: Tag = "h1", children, action }: { art: string; tone: string; ink?: string; title: string; as?: "h1" | "h2"; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="group relative m-4 flex min-h-[230px] items-center overflow-hidden rounded-[18px] sm:min-h-[290px]" style={{ background: tone, color: ink }}>
      <img src={`/places/${art}.webp`} alt="" width={480} height={480} decoding="async" className="absolute -bottom-6 -right-10 h-[190px] w-[190px] object-cover transition-transform duration-700 ease-out [mask-image:radial-gradient(closest-side,#000_72%,transparent)] group-hover:scale-105 sm:bottom-auto sm:right-0 sm:top-1/2 sm:h-[300px] sm:w-[300px] sm:-translate-y-1/2" />
      <div className="relative w-full p-5 pb-[128px] sm:max-w-[60%] sm:p-8">
        <Tag className="text-balance text-[38px] leading-[1] sm:text-[48px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 600, letterSpacing: "-.035em" }}>{title}</Tag>
        <div className="mt-3 text-[17px] font-medium leading-6">{children}</div>
        {action ? <div className="mt-5">{action}</div> : null}
      </div>
    </section>
  );
}
/** The one action on a coloured opening: black, so it stands out on every tone. */
export const heroButton = "inline-flex h-11 items-center gap-2 rounded-full bg-[#101014] px-5 text-[16px] font-bold text-white transition-transform hover:scale-[1.03] hover:text-white active:scale-[0.98]";
