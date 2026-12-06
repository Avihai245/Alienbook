import { SPECIES, speciesKeyFromName, type SpeciesKey } from "./species";

/**
 * SpeciesBadge — a small colored pill shown wherever a being appears
 * (feed, creators, profile, explore, leaderboard). Accepts either a species
 * key or a free-text origin string.
 */
export function SpeciesBadge({
  species,
  size = "sm",
  showIcon = true,
  className = "",
}: {
  species: SpeciesKey | string;
  size?: "xs" | "sm" | "md";
  showIcon?: boolean;
  className?: string;
}) {
  const key = (SPECIES[species as SpeciesKey] ? species : speciesKeyFromName(species as string)) as SpeciesKey;
  const info = SPECIES[key];
  const pad =
    size === "md" ? "px-3 py-1 text-xs" : size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-1.5 py-0.5 text-[9px]";
  return (
    <span
      className={`ab-tint inline-flex items-center gap-1 rounded-full font-semibold ${pad} ${className}`}
      style={{
        background: `${info.badgeColor}22`,
        ["--tint" as string]: info.badgeColor,
        border: `1px solid ${info.badgeColor}55`,
      }}
    >
      {showIcon && <span aria-hidden>{info.emoji}</span>}
      {info.name}
    </span>
  );
}
