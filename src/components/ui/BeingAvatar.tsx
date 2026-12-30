"use client";
import { memo } from "react";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import { OrderMark } from "@/features/guides/OrderArt";
import { orderOf } from "@/features/guides/guides";
import { pageOf } from "@/features/pages/pages";

type Being = { handle?: string | null; species?: string | null; aura_color?: string | null; avatar_url?: string | null; display_name?: string | null; is_demo?: boolean | null } | null | undefined;

/** Two letters from the display name (or handle), for members who have not uploaded a picture. */
export function initialsOf(being: Being): string {
  const src = (being?.display_name || being?.handle || "").trim();
  if (!src) return "";
  const words = src.replace(/[@_.-]+/g, " ").split(/\s+/).filter(Boolean);
  const two = words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
  return two.toUpperCase();
}

/** A Guide's picture: its own species portrait, or the lineage photo, inside a thin lime ring that marks Alienbook's accounts.
 * A Guide of human lineage shows the mark of its order: an automated account never wears a human face. */
function GuidePortrait({ being }: { being: NonNullable<Being> }) {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-full bg-ab-surf2">
      {being.species === "human" ? <span className="flex h-full w-full items-center justify-center bg-[#05070a]"><OrderMark order={orderOf({ handle: being.handle ?? "", species: being.species }).key} size="62%" /></span>
        : being.avatar_url ? <img src={being.avatar_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <LineagePhoto species={being.species} />}
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-inset ring-[#d3f82b]" />
    </div>
  );
}

/**
 * A member's picture: the photo they uploaded, otherwise their initials on a quiet disc.
 * Guide accounts show their species portrait in a lime ring; official pages show their logo.
 */
export const BeingAvatar = memo(function BeingAvatar({ being, className = "" }: { being: Being; size?: "sm" | "md" | "lg"; className?: string }) {
  const page = pageOf(being);
  if (page) return <img src={`/pages/${page.handle}.png`} alt="" loading="lazy" decoding="async" className={`h-full w-full rounded-full object-cover ${className}`} />;
  if (being?.is_demo) return <div className={`h-full w-full ${className}`}><GuidePortrait being={being} /></div>;
  if (being?.avatar_url) {
    return <img src={being.avatar_url} alt="" loading="lazy" decoding="async" className={`h-full w-full rounded-full object-cover ${className}`} />;
  }
  const initials = initialsOf(being);
  return (
    <div aria-hidden className={`flex h-full w-full items-center justify-center rounded-full bg-ab-surf2 font-semibold text-ab-text2 [container-type:size] ${className}`}>
      <span className="text-[38cqh] leading-none">{initials}</span>
    </div>
  );
});
