"use client";
// The photographic portrait of a lineage (brand/lineages/<key>.jpg, made by bootstrap-art), with the illustrated
// avatar as a fallback while a photo does not exist yet.
import { useState } from "react";
import { env } from "@/lib/env";
import { AlienSpeciesAvatar } from "./AlienSpeciesAvatar";
import { SPECIES, speciesKeyFromName, type SpeciesKey } from "./species";

export const lineagePhotoUrl = (k: SpeciesKey) => `${env.supabaseUrl}/storage/v1/object/public/brand/lineages/${k}.jpg`;

/** The finished portrait as a file. A profile picture has to be the member's own upload (the database enforces it), so choosing a
 * being's portrait saves a copy of it. */
export async function lineagePhotoFile(k: SpeciesKey): Promise<Blob> {
  const r = await fetch(lineagePhotoUrl(k)).catch(() => null);
  if (!r?.ok) throw { code: "network", message: "The portrait didn't load. Check your connection and try again.", retryable: true };
  return r.blob();
}

export function LineagePhoto({ species, className = "", alt }: { species: string | null | undefined; className?: string; alt?: string }) {
  const key = (species && SPECIES[species as SpeciesKey] ? species : speciesKeyFromName(species)) as SpeciesKey;
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={`block h-full w-full ${className}`}><AlienSpeciesAvatar species={key} size="sm" /></span>;
  return <img src={lineagePhotoUrl(key)} alt={alt ?? ""} loading="lazy" decoding="async" onError={() => setFailed(true)} className={`h-full w-full object-cover ${className}`} />;
}
