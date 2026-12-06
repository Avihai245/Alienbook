// Script detection for the Translate link (no dependencies, unit-tested).
const SCRIPTS: [RegExp, string][] = [[/[֐-׿]/g, "he"], [/[؀-ۿ]/g, "ar"], [/[Ѐ-ӿ]/g, "ru"], [/[぀-ヿ]/g, "ja"], [/[一-鿿]/g, "zh"], [/[ऀ-ॿ]/g, "hi"], [/[A-Za-z]/g, "latin"]];

/** The dominant script of a text ("latin" covers English and other Latin-script languages). */
export function scriptOf(text: string): string | null {
  let best: string | null = null, n = 0;
  for (const [re, k] of SCRIPTS) { const c = text.match(re)?.length ?? 0; if (c > n) { n = c; best = k; } }
  return n >= 4 ? best : null;
}
