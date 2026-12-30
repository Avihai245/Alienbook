"use client";
// Encrypted attachments: decrypted into in-memory blob URLs on this device only.
import { decryptMedia } from "./crypto";
import { mediaKeyFor } from "./decrypt";
import { downloadEncrypted } from "./api";
import type { ChatMessage, MediaKind } from "./types";

const urls = new Map<string, string>();
const blobs = new Map<string, Blob>(); // by blob URL (the page's CSP does not let fetch() read blob: URLs)
const pending = new Map<string, Promise<string>>();

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024; // chat-media bucket limit
export const MAX_VOICE_SECONDS = 120;

export function kindOf(mime: string): MediaKind {
  if (/^image\/(jpeg|png|webp|gif|avif)$/.test(mime)) return "image";
  if (/^video\//.test(mime)) return "video";
  if (/^audio\//.test(mime)) return "audio";
  return "file";
}

// The MIME type comes from the (untrusted) sender. Blob URLs share our origin, so only inert media
// types are ever used; anything else (HTML, SVG, scripts…) becomes an opaque download.
const SAFE: Record<MediaKind, RegExp> = {
  image: /^image\/(jpeg|png|webp|gif|avif)$/,
  video: /^video\/(mp4|webm|quicktime|ogg)$/,
  audio: /^audio\/(webm|ogg|mp4|mpeg|aac|wav|x-m4a)$/,
  file: /^$/,
};
export function safeMime(kind: MediaKind, mime: string): string {
  return SAFE[kind].test(mime) ? mime : "application/octet-stream";
}

export const blobOf = (url: string) => blobs.get(url) ?? null;
const urlFor = (b: Blob) => { const u = URL.createObjectURL(b); blobs.set(u, b); return u; };

/** Blob URL with the decrypted attachment of a message. */
export function attachmentUrl(conversationId: string, m: ChatMessage): Promise<string> {
  const cached = urls.get(m.id);
  if (cached) return Promise.resolve(cached);
  if (m.localFile) {
    const u = urlFor(m.media ? new Blob([m.localFile], { type: safeMime(m.media.kind, m.media.mime) }) : m.localFile);
    urls.set(m.id, u);
    return Promise.resolve(u);
  }
  const inflight = pending.get(m.id);
  if (inflight) return inflight;
  const p = (async () => {
    const key = mediaKeyFor(m.id);
    if (!key || !m.mediaPath || !m.mediaNonce || !m.media) throw new Error("attachment-unavailable");
    const enc = await downloadEncrypted(m.mediaPath);
    const plain = await decryptMedia(key, conversationId, m.id, m.mediaNonce, enc);
    const u = urlFor(new Blob([plain], { type: safeMime(m.media.kind, m.media.mime) }));
    urls.set(m.id, u);
    return u;
  })().finally(() => pending.delete(m.id));
  pending.set(m.id, p);
  return p;
}

export async function imageSize(file: Blob): Promise<{ w: number; h: number } | null> {
  try {
    const bmp = await createImageBitmap(file);
    const r = { w: bmp.width, h: bmp.height };
    bmp.close();
    return r;
  } catch { return null; }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
