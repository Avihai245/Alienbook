// Help with choosing what to be called: names by mood, and a username made from a name.
export type Mood = "calm" | "bold" | "mysterious" | "playful";
export const MOODS: { id: Mood; label: string }[] = [
  { id: "mysterious", label: "Mysterious" }, { id: "calm", label: "Calm" }, { id: "bold", label: "Bold" }, { id: "playful", label: "Playful" },
];
const WORDS: Record<Mood, [string[], string[]]> = {
  mysterious: [["Nyx", "Vesper", "Orin", "Zael", "Umbra", "Ixia", "Rune", "Sable"], ["Hollow", "Vale", "Cipher", "Eclipse", "Nine", "Veil", "Drift", "Obscura"]],
  calm: [["Luma", "Sela", "Mira", "Elun", "Aura", "Isen", "Naia", "Thael"], ["Still", "Haze", "Tide", "Lumen", "Dawn", "Reed", "Snow", "Halo"]],
  bold: [["Kael", "Astra", "Drax", "Vanta", "Torin", "Zura", "Ryker", "Solara"], ["Flare", "Ironstar", "Rift", "Nova", "Strike", "Comet", "Blaze", "Titan"]],
  playful: [["Pip", "Zuzu", "Bleep", "Momo", "Ziggy", "Nilo", "Orbi", "Tiko"], ["Moonsock", "Beep", "Saucer", "Pudding", "Wobble", "Starfish", "Pixel", "Noodle"]],
};
/** `page` turns to the next names; every page of a mood is different from the one before it. */
export function suggestNames(mood: Mood, page: number, n = 4): string[] {
  const [a, b] = WORDS[mood];
  return Array.from({ length: n }, (_, i) => { const k = page * n + i; return `${a[k % a.length]} ${b[(k * 3 + Math.floor(k / a.length)) % b.length]}`; });
}

/** Names the database keeps for Alienbook itself (private.profiles_before_update). */
const RESERVED = new Set(["admin", "administrator", "alienbook", "support", "help", "root", "system", "moderator", "mod", "staff", "official", "security", "api", "www", "settings", "explore", "feed", "auth", "login", "signup", "profile", "post", "null", "undefined", "ali"]);
export const usernameProblem = (h: string) => !/^[a-z0-9_]{3,20}$/.test(h) ? "Use 3 to 20 letters, numbers or _." : RESERVED.has(h) ? "That one is kept for Alienbook. Try another." : null;

/** "" when the name has no Latin letters to build on. */
export function usernameFrom(name: string): string {
  const h = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 16);
  return h.length >= 3 ? h : h ? `${h}_being` : "";
}
export async function freeUsername(base: string, isFree: (h: string) => Promise<boolean>, digits = () => String(Math.floor(10 + Math.random() * 990))): Promise<string | null> {
  if (!base) return null;
  if (!usernameProblem(base) && (await isFree(base))) return base;
  for (let i = 0; i < 5; i++) { const h = base.slice(0, 16) + digits(); if (!usernameProblem(h) && (await isFree(h))) return h; }
  return null;
}

/** Until a name is chosen the account has a neutral one, never the start of the email address. */
export const placeholderUsername = () => "being_" + Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("");
/** Nobody has chosen this name: it is the username repeated. */
export const isPlaceholder = (p: { handle: string; display_name: string }) => p.display_name === p.handle || /^being_?[0-9a-f]{8}$/.test(p.handle);
