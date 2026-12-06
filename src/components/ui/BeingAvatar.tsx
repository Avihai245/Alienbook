"use client";
import { memo } from "react";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";

type Being = { handle?: string | null; species?: string | null; aura_color?: string | null; avatar_url?: string | null; display_name?: string | null } | null | undefined;

/**
 * A being's portrait: their uploaded picture when they set one, otherwise their species avatar
 * (the lineage's photographic portrait, falling back to the illustrated avatar).
 */
export const BeingAvatar = memo(function BeingAvatar({ being, size = "sm", className = "" }: { being: Being; size?: "sm" | "md" | "lg"; className?: string }) {
  if (being?.avatar_url) {
    return <img src={being.avatar_url} alt="" loading="lazy" decoding="async" className={`h-full w-full rounded-full object-cover ${className}`} />;
  }
  if (!being) {
    return <div aria-hidden className={`h-full w-full rounded-full bg-ab-surf2 ${className}`} />;
  }
  const key = speciesKeyFromName(being.species);
  return (
    <div className={`h-full w-full overflow-hidden rounded-full ${className}`} style={{ background: `radial-gradient(circle at 30% 25%, ${SPECIES[key].badgeColor}33, var(--ab-surf2) 70%)` }}>
      <LineagePhoto species={key} />
    </div>
  );
});
