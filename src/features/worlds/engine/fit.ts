/** Breaks a line of text where it has to, at the largest size that fits the box. */
export function fitLines(text: string, w: number, h: number, size: (f: number) => (t: string) => number): { f: number; lines: string[] } {
  for (let f = 64; ; f -= 4) { const m = size(f), lines: string[] = []; for (const q of text.split(/\s+/)) { const l = lines[lines.length - 1]; if (l !== undefined && m(`${l} ${q}`) <= w) lines[lines.length - 1] = `${l} ${q}`; else lines.push(q); } if (f <= 28 || (lines.length * f * 1.08 <= h && lines.every((l) => m(l) <= w))) return { f, lines }; }
}
