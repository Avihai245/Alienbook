import { Clapperboard, Gamepad2, Globe2, GraduationCap } from "lucide-react";
import type { Subject } from "./subjects";

const ICON = { globe: Globe2, gamepad: Gamepad2, film: Clapperboard, cap: GraduationCap };

/** The picture of a subject: an object from public/rooms, or a white icon on the subject's colour. */
export function SubjectArt({ s, className = "" }: { s: Subject; className?: string }) {
  const I = s.icon ? ICON[s.icon] : null;
  return (
    <span aria-hidden className={`relative block overflow-hidden ${className}`} style={{ background: s.bg }}>
      {s.pic ? <img src={`/rooms/${s.pic}.webp`} alt="" loading="lazy" decoding="async" className="ab-room-pic absolute left-1/2 top-0 aspect-square h-full max-w-none -translate-x-1/2 object-cover" />
        : I ? <I className="absolute left-1/2 top-1/2 h-1/2 w-1/2 -translate-x-1/2 -translate-y-1/2 text-white" strokeWidth={1.6} /> : null}
    </span>
  );
}
