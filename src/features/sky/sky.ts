// Sky calendar computed on the device: moon phase from the mean synodic month (accurate to within about a day of
// the published phase times, which is what a "tonight's moon" card needs), and the solstices/equinoxes from their
// usual dates. No network, no invented data.
export const SYNODIC = 29.530588853;
const REF_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14); // a known new moon
const DAY = 86_400_000;

export type MoonPhase = { age: number; illumination: number; name: string; waxing: boolean };

export function moonPhase(at: Date = new Date()): MoonPhase {
  const age = ((((at.getTime() - REF_NEW_MOON) / DAY) % SYNODIC) + SYNODIC) % SYNODIC;
  const illumination = (1 - Math.cos((2 * Math.PI * age) / SYNODIC)) / 2;
  const names = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"];
  const idx = Math.floor(((age + SYNODIC / 16) / SYNODIC) * 8) % 8;
  return { age, illumination, name: names[idx], waxing: age < SYNODIC / 2 };
}

/** The next moment the moon reaches `target` age (0 = new, half a cycle = full) after `at`. */
export function nextMoon(kind: "full" | "new", at: Date = new Date()): Date {
  const target = kind === "full" ? SYNODIC / 2 : 0;
  const age = moonPhase(at).age;
  let days = target - age;
  if (days <= 0.5) days += SYNODIC;
  return new Date(at.getTime() + days * DAY);
}

const SEASONS: { m: number; d: number; north: string; south: string }[] = [
  { m: 2, d: 20, north: "Spring equinox", south: "Autumn equinox" },
  { m: 5, d: 21, north: "Summer solstice", south: "Winter solstice" },
  { m: 8, d: 22, north: "Autumn equinox", south: "Spring equinox" },
  { m: 11, d: 21, north: "Winter solstice", south: "Summer solstice" },
];

export function nextTurning(at: Date = new Date(), south = false): { name: string; date: Date } {
  for (let y = at.getUTCFullYear(); y <= at.getUTCFullYear() + 1; y++) {
    for (const s of SEASONS) {
      const d = new Date(Date.UTC(y, s.m, s.d, 12));
      if (d.getTime() > at.getTime() - DAY / 2) return { name: south ? s.south : s.north, date: d };
    }
  }
  return { name: "Spring equinox", date: new Date(Date.UTC(at.getUTCFullYear() + 1, 2, 20)) };
}

export const daysUntil = (d: Date, from: Date = new Date()) => Math.max(0, Math.round((d.getTime() - from.getTime()) / DAY));
