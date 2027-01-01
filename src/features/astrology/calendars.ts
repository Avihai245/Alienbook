// The same day in three other old systems: the Chinese year, the Maya sacred count and the number of the day. Pure.
import { phaseJde, seasonJde } from "@/features/sky/sky";

const ANIMALS: [string, string][] = [["Rat", "quick and resourceful"], ["Ox", "patient and strong"], ["Tiger", "bold and restless"], ["Rabbit", "gentle and careful"], ["Dragon", "proud and lucky"], ["Snake", "wise and private"], ["Horse", "free and fast"], ["Goat", "kind and artistic"], ["Monkey", "clever and playful"], ["Rooster", "exact and outspoken"], ["Dog", "loyal and fair"], ["Pig", "generous and easygoing"]];
const ELEMENTS = ["Wood", "Fire", "Earth", "Metal", "Water"];
/** Day number in China (UTC+8) of a moment given as a Julian day. */
const dayInChina = (jde: number) => Math.floor(jde + 0.5 + 8 / 24 - 69 / 86_400);
const jdn = (y: number, m: number, d: number) => Math.floor(Date.UTC(y, m - 1, d) / 86_400_000) + 2440588;
/** Chinese New Year: the second new moon after the one that opens the month of the December solstice. True for 1900 to 2032. */
export function chineseNewYear(year: number): number {
  const sol = dayInChina(seasonJde(year - 1, 3)); let k = Math.round((sol - 2451550) / 29.530588861) + 1;
  while (dayInChina(phaseJde(k, false)) > sol) k--;
  return dayInChina(phaseJde(k + 2, false));
}
export function chinese(date: string) {
  const [y, m, d] = date.split("-").map(Number), year = jdn(y, m, d) >= chineseNewYear(y) ? y : y - 1;
  const [animal, say] = ANIMALS[(year - 4) % 12]; return { year, animal, element: ELEMENTS[Math.floor(((year - 4) % 10) / 2)], say };
}

const DAYS: [string, string][] = [["Imix", "crocodile, the waters of beginning"], ["Ik'", "wind and breath"], ["Ak'bal", "night and the inner house"], ["K'an", "maize, the seed"], ["Chikchan", "the snake"], ["Kimi", "death and change"], ["Manik'", "the deer"], ["Lamat", "the star, Venus"], ["Muluk", "water"], ["Ok", "the dog, a guide"], ["Chuwen", "the monkey, the artist"], ["Eb", "the road"], ["Ben", "the reed, the growing corn"], ["Ix", "the jaguar"], ["Men", "the eagle"], ["Kib", "wax, the candle"], ["Kaban", "the earth"], ["Etz'nab", "flint, the mirror"], ["Kawak", "the storm"], ["Ajaw", "the sun, the lord"]];
/** The Maya 260-day count, with the correlation most scholars use (GMT, 584283). */
export function maya(date: string) { const [y, m, d] = date.split("-").map(Number), n = jdn(y, m, d) - 584283; const [name, say] = DAYS[(n + 19) % 20]; return { number: ((n + 3) % 13) + 1, name, say }; }

const NUM: Record<number, string> = { 1: "the one who leads", 2: "the one who joins people", 3: "the one who creates", 4: "the one who builds", 5: "the one who travels", 6: "the one who cares", 7: "the one who seeks", 8: "the one who achieves", 9: "the one who gives", 11: "the one who senses", 22: "the one who builds big", 33: "the one who teaches" };
export function lifeNumber(date: string) { const sum = (s: string) => [...s].reduce((t, c) => t + (/\d/.test(c) ? +c : 0), 0); let n = sum(date); while (n > 9 && !NUM[n]) n = sum(String(n)); return { number: n, say: NUM[n] }; }
