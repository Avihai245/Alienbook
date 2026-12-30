/** Text as a share card can draw it: no emoji, and nothing at all when it holds letters the card's font cannot set
 *  (right-to-left scripts, Chinese, Japanese and others), so a preview never shows broken words. */
export function cardText(s: string | null | undefined): string {
  const t = (s ?? "").replace(/https?:\/\/\S+/g, "").replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f\u20e3]/gu, "").replace(/\s+/g, " ").trim();
  return /[^\u0020-\u024f\u2010-\u2027\u2030-\u203a\u20ac\u2122]/.test(t) ? "" : t;
}
