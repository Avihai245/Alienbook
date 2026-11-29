"use client";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Renders dialogs on document.body. The shell's #main uses `.animate-rise` (fill-mode both, ends on a
 * transform), which makes it the containing block for position:fixed descendants, so in-page dialogs
 * would scroll with the page instead of covering the viewport.
 */
export function Portal({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.body), []);
  return el ? createPortal(children, el) : null;
}
