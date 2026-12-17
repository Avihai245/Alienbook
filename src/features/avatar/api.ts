"use client";
import { uuid } from "@/lib/uuid";
// Avatar Studio data access: the being's saved design (public.avatars, RLS own-row write / public read)
// and the exported portrait image (profile-images bucket, owner-only writes under <uid>/).
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import { logClientEvent } from "@/lib/api";
import {
  SPECIES, defaultAvatarConfig, type AvatarConfig, type SpeciesKey,
} from "@/features/species/species";

export type SavedAvatar = {
  species: string | null;
  aura_color: string | null;
  layers: Partial<AvatarConfig> | null;
  accessories: string[] | null;
  aura_card_url: string | null;
  generated_at: string | null;
};

/** The being's most recent saved design, or null when they never saved one. */
export async function getSavedAvatar(userId: string): Promise<SavedAvatar | null> {
  const { data, error } = await supabase()
    .from("avatars")
    .select("species, aura_color, layers, accessories, aura_card_url, generated_at")
    .eq("user_id", userId)
    .order("generated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw toAppError(error);
  return (data as SavedAvatar | null) ?? null;
}

/** Everything except species/aura/accessories lives in `layers` (validated server-side, ≤4 KB). */
function layersOf(c: AvatarConfig) {
  return {
    skinVariant: c.skinVariant, eyeStyle: c.eyeStyle, marking: c.marking, background: c.background,
    expression: c.expression, auraIntensity: c.auraIntensity, auraFx: c.auraFx, frame: c.frame,
    tagline: (c.tagline ?? "").slice(0, 64),
  };
}

export async function saveAvatarDesign(c: AvatarConfig, cardUrl?: string | null): Promise<SavedAvatar> {
  const { data, error } = await supabase().rpc("save_my_avatar", {
    _species: c.species, _aura_color: c.auraColor, _layers: layersOf(c), _accessories: c.accessories, _card_url: cardUrl ?? null,
  });
  if (error) throw toAppError(error);
  return data as SavedAvatar;
}

/** Merge a saved row back into a full, valid config (unknown keys fall back to defaults). */
export function configFromSaved(row: SavedAvatar): AvatarConfig | null {
  const sp = row.species as SpeciesKey | null;
  if (!sp || !SPECIES[sp]) return null;
  const base = defaultAvatarConfig(sp);
  const l = (row.layers ?? {}) as Partial<AvatarConfig>;
  const eye = SPECIES[sp].eyeStyles.some((e) => e.key === l.eyeStyle) ? (l.eyeStyle as string) : base.eyeStyle;
  return {
    ...base,
    ...l,
    species: sp,
    eyeStyle: eye,
    auraColor: /^#[0-9a-f]{6}$/i.test(row.aura_color ?? "") ? (row.aura_color as string) : base.auraColor,
    accessories: Array.isArray(row.accessories) ? row.accessories : [],
  };
}

/** Upload an exported portrait PNG to profile-images at <uid>/avatar-<uuid>.png and return its public URL. */
export async function uploadAvatarImage(userId: string, png: Blob): Promise<string> {
  if (png.type !== "image/png") throw toAppError({ code: "22023", message: "The portrait could not be encoded." });
  if (png.size > 10 * 1024 * 1024) throw toAppError({ code: "22023", message: "Files must be under 10 MB." });
  const path = `${userId}/avatar-${uuid()}.png`;
  const bucket = supabase().storage.from("profile-images");
  const { error } = await bucket.upload(path, png, { contentType: "image/png", upsert: false, cacheControl: "31536000" });
  if (error) {
    logClientEvent("upload_failed", "profile-images", png.size, error.message.slice(0, 200));
    throw toAppError({ code: "22023", message: "Upload failed. Please try again." });
  }
  return bucket.getPublicUrl(path).data.publicUrl;
}
