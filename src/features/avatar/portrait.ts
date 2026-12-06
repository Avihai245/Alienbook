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

export type PortraitJob = { id: string; kind: "portrait" | "scene"; species: SpeciesKey; scene?: string | null; status: "pending" | "done" | "failed"; url?: string | null; startedAt: number; seen?: boolean };

// Jobs this device started, so generation keeps going while the being browses and the dock can report back.
const JOBS_KEY = "alienbook_portrait_jobs";
let jobs: PortraitJob[] = [];
const subs = new Set<() => void>();
function loadJobs() { try { jobs = JSON.parse(localStorage.getItem(JOBS_KEY) ?? "[]"); } catch { jobs = []; } }
function saveJobs() { try { localStorage.setItem(JOBS_KEY, JSON.stringify(jobs.slice(-12))); } catch { /* ignore */ } subs.forEach((f) => f()); }
if (typeof window !== "undefined") loadJobs();
export const portraitJobs = {
  list: () => jobs,
  subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  upsert: (j: PortraitJob) => { jobs = [...jobs.filter((x) => x.id !== j.id), j]; saveJobs(); },
  patch: (id: string, p: Partial<PortraitJob>) => { jobs = jobs.map((x) => (x.id === id ? { ...x, ...p } : x)); saveJobs(); },
  dismiss: (id: string) => { jobs = jobs.filter((x) => x.id !== id); saveJobs(); },
};

/** Start a portrait (photo) or a scene (uses the current portrait when no photo is given). Returns at once. */
export async function startPortrait(opts: { photo?: Blob | null; species: SpeciesKey; aura: string; kind?: "portrait" | "scene"; scene?: string }): Promise<PortraitJob> {
  const { data: s } = await supabase().auth.getSession();
  const token = s.session?.access_token;
  if (!token) throw fail(MESSAGES.auth);
  const body = new FormData();
  if (opts.photo) { body.append("photo", opts.photo, "photo.jpg"); body.append("consent", "self"); }
  body.append("species", opts.species);
  body.append("aura", opts.aura);
  if (opts.kind === "scene") { body.append("kind", "scene"); body.append("scene", opts.scene ?? ""); }
  let res: Response | null = null;
  for (let attempt = 0; attempt < 2 && !res; attempt++) {
    res = await fetch(`${env.supabaseUrl}/functions/v1/species-portrait`, { method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey }, body }).catch(() => null);
  }
  if (!res) throw fail("Network problem. Check your connection and try again.");
  const out = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
  if (!res.ok || !out.id) throw fail(MESSAGES[out.error ?? ""] ?? (out.error === "need_portrait" ? "Make your lineage portrait first: scenes are built from it." : "The transformation didn't start. Please try again."));
  const job: PortraitJob = { id: out.id, kind: opts.kind ?? "portrait", species: opts.species, scene: opts.scene ?? null, status: "pending", startedAt: Date.now() };
  portraitJobs.upsert(job);
  return job;
}

/** Poll a job until it finishes (max ~5 minutes). The row is readable by its owner only. */
export async function waitForJob(id: string, signal?: AbortSignal): Promise<PortraitJob> {
  const started = portraitJobs.list().find((j) => j.id === id)?.startedAt ?? Date.now();
  while (!signal?.aborted) {
    const { data } = await supabase().from("portrait_jobs").select("status,image_url,error").eq("id", id).maybeSingle();
    if (data && data.status !== "pending") {
      const done = data.status === "done" && data.image_url;
      portraitJobs.patch(id, { status: done ? "done" : "failed", url: data.image_url ?? null });
      if (!done) throw fail(/safety/i.test(String(data.error ?? "")) ? MESSAGES.photo_refused : "The transformation didn't complete. Please try again.");
      return portraitJobs.list().find((j) => j.id === id)!;
    }
    if (Date.now() - started > 5 * 60_000) { portraitJobs.patch(id, { status: "failed" }); throw fail("This is taking too long. Please try again."); }
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw fail("cancelled");
}

/** Start and wait: used where the screen stays open. The job also lives on in the dock if the being navigates away. */
export async function generatePortrait(photo: Blob, species: SpeciesKey, aura: string): Promise<string> {
  const job = await startPortrait({ photo, species, aura });
  const done = await waitForJob(job.id);
  portraitJobs.patch(job.id, { seen: true });
  return done.url!;
}

export const SCENES: { id: string; label: string; hint: string }[] = [
  { id: "giza", label: "Giza at night", hint: "Under Orion's Belt" },
  { id: "starship", label: "Starship deck", hint: "Earth through the window" },
  { id: "ocean", label: "Glowing ocean", hint: "Bioluminescent waves" },
  { id: "temple", label: "Crystal temple", hint: "Meditation in light" },
  { id: "council", label: "Galactic council", hint: "Among star beings" },
  { id: "forest", label: "Ancient forest", hint: "Floating lights at dawn" },
  { id: "cosmos", label: "Deep space", hint: "Among the nebulae" },
  { id: "city", label: "City of light", hint: "Future streets at night" },
  { id: "moon", label: "Full moon cliff", hint: "Wind and stars" },
  { id: "stage", label: "Sound healing", hint: "Singing bowls aglow" },
];

/** Kits: three scenes made in one tap, ready to post together like a photo carousel. */
export const KITS: { id: string; label: string; hint: string; scenes: [string, string, string] }[] = [
  { id: "earth", label: "Ancient Earth", hint: "Giza · crystal temple · ancient forest", scenes: ["giza", "temple", "forest"] },
  { id: "stars", label: "Among the stars", hint: "Starship · deep space · galactic council", scenes: ["starship", "cosmos", "council"] },
  { id: "night", label: "Night on Earth", hint: "Glowing ocean · full moon · city of light", scenes: ["ocean", "moon", "city"] },
];
