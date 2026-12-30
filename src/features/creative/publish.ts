"use client";
// Final step shared by Post Studio, Being Studio and Beam Studio: upload the rendered files to the
// post-media bucket and create the transmission. Authorization, limits and validation are enforced by
// storage RLS and the transmissions triggers; this only orchestrates and reports progress.
import { createTransmission, uploadMedia } from "@/lib/api";
import { emitPostCreated } from "@/features/posts/events";
import type { Visibility } from "@/lib/types";

export async function publishCreation(userId: string, opts: {
  files: Blob[]; content: string; postType?: "image" | "video" | "beam" | "text"; visibility?: Visibility; story?: boolean; onProgress?: (p: number) => void;
}): Promise<string> {
  const urls: string[] = [];
  for (let i = 0; i < opts.files.length; i++) {
    urls.push(await uploadMedia(userId, opts.files[i]));
    opts.onProgress?.((i + 1) / (opts.files.length + 1));
  }
  const { id } = await createTransmission(userId, {
    content: opts.content.trim().slice(0, 2200),
    media_urls: urls,
    visibility: opts.visibility ?? "public",
    is_burst: opts.story ?? false,   // a story: gone after 24 hours
    post_type: opts.postType ?? (urls.length ? undefined : "text"),
  });
  opts.onProgress?.(1);
  emitPostCreated({ id, parentId: null });
  return id;
}

export function canvasToBlob(c: HTMLCanvasElement, type = "image/jpeg", q = 0.92): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode_failed"))), type, q));
}

/** Canvas `filter` is missing in some browsers (older Safari); callers can warn instead of exporting silently unfiltered. */
export function canvasFilterSupported() {
  if (typeof document === "undefined") return true;
  const x = document.createElement("canvas").getContext("2d");
  return !!x && "filter" in x;
}
