"use client";
import { useSyncExternalStore } from "react";
import type { Post } from "@/lib/types";
import { setupGate } from "@/lib/setup-gate";

// Global composer state so any screen (card Quote, Create sheet, FAB) can open the same modal.
export type ComposeState = {
  open: boolean;
  quote?: Post | null;
  replyTo?: Post | null;
  communityId?: string | null;
  poll?: boolean;
  pickMedia?: boolean;
  burst?: boolean;
  text?: string;
  media?: string[];
  /** A question this post answers (question of the day, say hello): shown above the text, kept as a hashtag. */
  prompt?: { q: string; tag: string } | null;
};

let state: ComposeState = { open: false };
const listeners = new Set<() => void>();
const set = (s: ComposeState) => { state = s; listeners.forEach((l) => l()); };

export const compose = {
  open: (opts: Omit<ComposeState, "open"> = {}) => { if (!setupGate.ask()) set({ open: true, ...opts }); },
  close: () => set({ open: false }),
  get: () => state,
};

export function useCompose() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state, () => state);
}

// Create sheet (the "Post" button on mobile/desktop opens it for signed-in beings).
let sheet = false;
const sheetListeners = new Set<() => void>();
export const createSheet = {
  open: () => { if (setupGate.ask()) return; sheet = true; sheetListeners.forEach((l) => l()); },
  close: () => { sheet = false; sheetListeners.forEach((l) => l()); },
};
export function useCreateSheet() {
  return useSyncExternalStore((l) => { sheetListeners.add(l); return () => sheetListeners.delete(l); }, () => sheet, () => false);
}
