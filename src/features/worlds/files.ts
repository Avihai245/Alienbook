// The story of chapter three: four files that the Federation keeps in its bases, and what you do with them in the end.
// All of this is the game's own story. It is not evidence, and every page that shows it says so. Pure data, no three.js.
import type { WorldKey } from "./data";

export type FileKey = "f51" | "f4" | "f7" | "f9";
export type CaseFile = { key: FileKey; no: number; w: WorldKey; title: string; text: string; /** The one line that hangs under it on the wall. */ line: string };
export const FILES: CaseFile[] = [
  { key: "f51", no: 51, w: "earth", title: "The receipt", line: "Nothing was lost. It was delivered.", text: "One craft, delivered to the desert in good order. One promise in return: nobody says a word. It is a receipt, and it is signed twice. One of the two names is human." },
  { key: "f4", no: 4, w: "moon", title: "The count", line: "The answer was yes. Ten times.", text: "Every ten years the Federation asks one question: are the humans ready to know? This is how they voted. It was yes. It was yes the nine times before, too. Every page has the same stamp on it: ask again later." },
  { key: "f7", no: 7, w: "mars", title: "The photograph", line: "Look at what is behind them.", text: "The first crew of the Federation, seven of them, in front of their first ship. Behind them are a river, a yellow sun and a herd of cows. There is only one place with cows." },
  { key: "f9", no: 9, w: "antarctica", title: "The first ship", line: "It was not coming here. It was leaving.", text: "The craft under the ice never landed. It was built here, and it never got off the ground. The next one did. The Federation did not find Earth. It comes from Earth. They went away for a long time, and then they did not know how to say it." },
];
export const fileOf = (k: FileKey) => FILES.find((f) => f.key === k)!;
export const fileIn = (w: WorldKey) => FILES.find((f) => f.w === w) ?? null;
export const readFiles = (v: unknown): FileKey[] => (Array.isArray(v) ? FILES.map((f) => f.key).filter((k) => v.includes(k)) : []);

/** How it ends. You choose once, and the city shows it. */
export type Told = "open" | "kept";
export const readTold = (v: unknown): Told | null => (v === "open" || v === "kept" ? v : null);
export const ENDS: Record<Told, { pick: string; what: string; big: string; sub: string; karma: number; /** What the big screens in Las Vegas say from then on. */ screens: [string, string][] }> = {
  open: { pick: "Hang them up for everybody", what: "Everybody gets to read them. The screens in town say it, and your karma goes up by 15.", big: "Nobody is a visitor", sub: "The files hang on the wall, and everybody can read them.", karma: 15, screens: [["WE ARE FROM HERE", "THE FILES ARE OPEN"], ["WELCOME HOME", "ALL OF YOU"]] },
  kept: { pick: "Give them back", what: "The frames stay empty. The Federation owes you: trouble with them grows a third slower. Your karma goes down by 10.", big: "You never saw a thing", sub: "The frames are empty again. They will remember who kept quiet.", karma: -10, screens: [["NOTHING TO SEE", "THANK YOU FOR YOUR SILENCE"], ["ASK AGAIN", "LATER"]] },
};
/** How fast trouble grows for somebody the Federation owes. */
export const owed = (t: Told | null) => (t === "kept" ? 2 / 3 : 1);
