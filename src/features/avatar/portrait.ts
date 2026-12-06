"use client";
// Photo → species portrait: quota from portrait_quota(), generation through the species-portrait Edge Function.
// The photo is downscaled in the browser (max 1536 px, JPEG) before it leaves the device; the function never
// stores it. Only the generated portrait is kept.
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import { toAppError, type AppError } from "@/lib/errors";
import type { SpeciesKey } from "@/features/species/species";

export type PortraitQuota = { enabled: boolean; limit: number; used: number };

export async function getPortraitQuota(): Promise<PortraitQuota> {
  const { data, error } = await supabase().rpc("portrait_quota");
  if (error) throw toAppError(error);
  const q = (data ?? {}) as Partial<PortraitQuota>;
  return { enabled: !!q.enabled, limit: Number(q.limit ?? 0), used: Number(q.used ?? 0) };
}

const fail = (message: string): AppError => ({ code: "portrait", message, retryable: true });

const MESSAGES: Record<string, string> = {
  daily_limit: "You've used today's portraits. New ones unlock within 24 hours.",
  unavailable: "Portrait transformation is switched off right now.",
  photo_refused: "This photo couldn't be transformed. Try a clear, well-lit photo of just your face.",
  consent: "Confirm that the photo is of you.",
  auth: "Sign in again to continue.",
};

/** Resize to fit 1536 px and re-encode as JPEG (also strips EXIF/location data). */
export async function preparePhoto(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)) throw fail("Choose a JPEG, PNG or WebP photo.");
  if (file.size > 25 * 1024 * 1024) throw fail("Photos must be under 25 MB.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw fail("That photo couldn't be read. Try a JPEG or PNG.");
  const scale = Math.min(1, 1536 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.9));
  if (!blob) throw fail("That photo couldn't be prepared.");
  return blob;
}

export async function generatePortrait(photo: Blob, species: SpeciesKey, aura: string): Promise<string> {
  const { data: s } = await supabase().auth.getSession();
  const token = s.session?.access_token;
  if (!token) throw fail(MESSAGES.auth);
  const body = new FormData();
  body.append("photo", photo, "photo.jpg");
  body.append("species", species);
  body.append("aura", aura);
  body.append("consent", "self");
  const res = await fetch(`${env.supabaseUrl}/functions/v1/species-portrait`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey }, body,
  }).catch(() => null);
  if (!res) throw fail("Network problem. Check your connection and try again.");
  const out = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !out.url) throw fail(MESSAGES[out.error ?? ""] ?? "The transformation didn't complete. Please try again.");
  return out.url;
}
