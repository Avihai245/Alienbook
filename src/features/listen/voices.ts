// The device's own voices, used until a piece has a studio recording. Every device ships a few good ones and many bad
// ones, so the list is ranked by ear-friendliness and the joke voices are left out.
export type VoiceLike = { name: string; lang: string; localService: boolean; default: boolean };

const JOKES = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|jester|hysterical|organ|pipe organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|princess|bruce|agnes)\b/i;

export function voiceScore(v: VoiceLike): number {
  const n = v.name;
  if (JOKES.test(n)) return -1;
  let s = 10;
  if (/natural|neural/i.test(n)) s = 100;
  else if (/premium/i.test(n)) s = 95;
  else if (/enhanced/i.test(n)) s = 85;
  else if (/siri/i.test(n)) s = 80;
  else if (/^google (us|uk) english/i.test(n)) s = 60;
  else if (/^(ava|allison|samantha|evan|zoe|joelle|daniel|karen|moira|serena|tom|nathan)\b/i.test(n)) s = 40;
  else if (/espeak|compact|pico/i.test(n)) s = 1;
  if (/^en[-_](us|gb)/i.test(v.lang)) s += 3;
  return s + (v.default ? 1 : 0);
}
/** English voices, best first. Falls back to whatever the device has. */
export function rankVoices<T extends VoiceLike>(all: T[]): T[] {
  const en = all.filter((v) => /^en([-_]|$)/i.test(v.lang));
  const good = en.filter((v) => voiceScore(v) >= 0);
  return (good.length ? good : en.length ? en : all).slice().sort((a, b) => voiceScore(b) - voiceScore(a));
}
/** "Microsoft Ava Online (Natural) - English (United States)" is a mouthful in a menu. */
export const voiceLabel = (n: string) => n.replace(/^(Microsoft|Google)\s+/, "").replace(/\s+-\s+English.*$/, "").replace(/\s+Online\b/, "").trim() || n;

/** Sentence-sized chunks: long utterances get cut off in some browsers, and pausing restarts a chunk. */
export function chunksOf(texts: string[]): { p: number; text: string }[] {
  const out: { p: number; text: string }[] = [];
  texts.forEach((text, p) => {
    const sentences = text.match(/[^.!?…]+(?:[.!?…]+["”’)\]]*|$)\s*/g) ?? [text];
    let buf = "";
    for (const s of sentences) {
      if (buf && (buf + s).length > 220) { out.push({ p, text: buf.trim() }); buf = ""; }
      buf += s;
    }
    if (buf.trim()) out.push({ p, text: buf.trim() });
  });
  return out;
}
