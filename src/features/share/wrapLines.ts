/** Break text into lines that fit, keeping the writer's own line breaks. */
export function wrapLines(measure: (s: string) => number, text: string, width: number, max: number): string[] {
  const out: string[] = [];
  for (const para of text.trim().split(/\n+/)) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      let w = word;
      while (measure(w) > width && [...w].length > 1) {          // one very long word (a link)
        const chars = [...w]; let n = chars.length; while (n > 1 && measure(chars.slice(0, n).join("")) > width) n--;
        if (line) { out.push(line); line = ""; }
        out.push(chars.slice(0, n).join("")); w = chars.slice(n).join("");
      }
      const next = line ? `${line} ${w}` : w;
      if (measure(next) > width) { out.push(line); line = w; } else line = next;
    }
    if (line) out.push(line);
  }
  if (out.length <= max) return out;
  const cut = out.slice(0, max); cut[max - 1] = cut[max - 1].replace(/[\s,.;:]*\S{0,3}$/, "") + "…";
  return cut;
}
