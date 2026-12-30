/** The square to cut: characters are filmed with the head centred in the upper quarter. Square pictures are used whole. */
export function headSquare(w: number, h: number): { x: number; y: number; size: number } {
  if (h <= w * 1.2) { const size = Math.min(w, h); return { x: Math.round((w - size) / 2), y: Math.round((h - size) / 2), size }; }
  const size = Math.round(w * 0.5);
  return { x: Math.round((w - size) / 2), y: 0, size };
}
