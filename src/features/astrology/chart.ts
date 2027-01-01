// Where the Sun, Moon and planets really were. Positions come from astronomy-engine (Don Cross, MIT), good to about one
// arcminute. Everything runs on the device or while rendering; nothing is sent or stored by us. Pure, so it can be tested.
import { Body, Constellation, EquatorFromVector, GeoVector, HelioVector, MakeTime, RotateVector, Rotation_EQJ_ECT, SiderealTime, e_tilt } from "astronomy-engine";
import { REAL, SIGNS, indexOf, signOf, type Sign } from "./signs";

const R = Math.PI / 180, MIN = 60_000, DAY = 86_400_000;
const mod = (v: number, n = 360) => ((v % n) + n) % n;
export const BODIES = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"] as const;
export type BodyKey = (typeof BODIES)[number];

/** Longitude along the Sun's path, counted from the equinox of the day. This is what the signs are measured in. */
export function longitude(body: BodyKey, at: Date): number {
  const t = MakeTime(at), v = RotateVector(Rotation_EQJ_ECT(t), GeoVector(body as Body, t, true));
  return mod(Math.atan2(v.y, v.x) / R);
}
export const signAt = (lon: number): Sign => SIGNS[Math.floor(mod(lon) / 30) % 12];
const drift = (body: BodyKey, at: Date) => mod(longitude(body, new Date(at.getTime() + DAY / 4)) - longitude(body, new Date(at.getTime() - DAY / 4)) + 180) - 180;
export const isRetro = (body: BodyKey, at: Date) => body !== "Sun" && body !== "Moon" && drift(body, at) < 0;

export type Place = { key: BodyKey; lon: number; sign: Sign; deg: number; retro: boolean; ra: number; dec: number; con: string };
export function places(at: Date): Place[] {
  return BODIES.map((key) => {
    const lon = longitude(key, at), eq = EquatorFromVector(GeoVector(key as Body, MakeTime(at), true));
    return { key, lon, sign: signAt(lon), deg: Math.floor(lon % 30), retro: isRetro(key, at), ra: eq.ra * 15, dec: eq.dec, con: Constellation(eq.ra, eq.dec).name };
  });
}

/** The point of the Sun's path that is coming up over the eastern horizon. */
export function rising(at: Date, lat: number, lon: number): number {
  const t = MakeTime(at), e = e_tilt(t).tobl * R, th = mod(SiderealTime(t) * 15 + lon) * R;
  return mod(Math.atan2(Math.cos(th), -(Math.sin(th) * Math.cos(e) + Math.tan(Math.max(-89, Math.min(89, lat)) * R) * Math.sin(e))) / R);
}

/** The Sun's sign as seen from the other planets at that moment: stand on Mars, and the Sun is in front of other stars. */
export const WORLDS = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"] as const;
export function worlds(at: Date): { key: (typeof WORLDS)[number]; sign: Sign }[] {
  const t = MakeTime(at), m = Rotation_EQJ_ECT(t);
  return WORLDS.map((key) => { const v = RotateVector(m, HelioVector(key as Body, t)); return { key, sign: signAt(Math.atan2(v.y, v.x) / R + 180) }; });
}

export type City = { name: string; country: string; lat: number; lon: number; zone: string; region?: string };
export type Birth = { date: string; time?: string | null; city?: City | null };

/** A wall clock reading in a time zone as a moment, with the summer time rules of that year. */
export function zoned(date: string, time: string, zone: string): Date {
  const [y, mo, d] = date.split("-").map(Number), [h, mi] = time.split(":").map(Number), wall = Date.UTC(y, mo - 1, d, h, mi);
  const f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
  const offset = (at: number) => { const p = Object.fromEntries(f.formatToParts(new Date(at)).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - at; };
  let at = wall - offset(wall); at = wall - offset(at);
  return new Date(Math.round(at / MIN) * MIN);
}

export type Chart = {
  birth: Birth; at: Date; exact: boolean; places: Place[]; sun: Sign; moon: Sign | null; /** With no birth time, the Moon may have changed sign that day. */ moons: Sign[]; suns: Sign[];
  rising: { sign: Sign; lon: number } | null;
  /** The constellation the Sun was really in front of. */
  real: { key: string; name: string; days: string; con: string };
};
export function chart(b: Birth, homeZone = "UTC"): Chart {
  const zone = b.city?.zone ?? homeZone, exact = !!(b.time && b.city), at = zoned(b.date, exact ? b.time! : "12:00", zone), all = places(at);
  const ends = exact ? [at] : [zoned(b.date, "00:00", zone), new Date(zoned(b.date, "00:00", zone).getTime() + DAY - MIN)];
  const both = (k: BodyKey) => [...new Set(ends.map((e) => signAt(longitude(k, e))))], moons = both("Moon"), suns = both("Sun");
  const asc = exact ? rising(at, b.city!.lat, b.city!.lon) : null, con = all[0].con;
  return { birth: b, at, exact, places: all, sun: all[0].sign, suns, moon: moons.length === 1 ? moons[0] : null, moons, rising: asc === null ? null : { sign: signAt(asc), lon: asc }, real: { con, ...REAL[con] } };
}

// A shared sky carries the signs and nothing else: never the date, the time or the place. leo-virgo-x-cancer = Sun in
// Leo, Moon in Virgo, rising sign not known, and the real Sun in front of Cancer.
export type Three = { sun: Sign; moon: Sign | null; rising: Sign | null; real: { key: string; name: string; con: string } };
export const three = (c: Chart): Three => ({ sun: c.sun, moon: c.moon, rising: c.rising?.sign ?? null, real: c.real });
export const skySlug = (t: Three) => [t.sun.key, t.moon?.key ?? "x", t.rising?.key ?? "x", t.real.key].join("-");
export function readSky(slug: string | null | undefined): Three | null {
  const p = (slug ?? "").split("-"); if (p.length !== 4) return null;
  const sun = signOf(p[0]), moon = signOf(p[1]), up = signOf(p[2]), real = Object.entries(REAL).find(([, r]) => r.key === p[3]);
  if (!sun || !real || (!moon && p[1] !== "x") || (!up && p[2] !== "x")) return null;
  const gap = mod(indexOf(p[3] === "ophiuchus" ? "scorpio" : p[3]) - indexOf(sun.key), 12);
  return gap === 0 || gap >= 10 ? { sun, moon, rising: up, real: { con: real[0], key: real[1].key, name: real[1].name } } : null;   // no day gives any other pair
}

/** Is Mercury going backwards now, and when does that change? */
export function mercury(at: Date): { retro: boolean; from: Date | null; to: Date } {
  const turn = (start: number, want: boolean) => {
    let a = start; while (isRetro("Mercury", new Date(a)) !== want) a += DAY;
    let lo = a - DAY, hi = a; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (isRetro("Mercury", new Date(m)) === want) hi = m; else lo = m; }
    return hi;
  };
  const now = at.getTime(), retro = isRetro("Mercury", at);
  if (retro) return { retro, from: null, to: new Date(turn(now, false)) };
  const from = turn(now, true); return { retro, from: new Date(from), to: new Date(turn(from, false)) };
}
/** When the Moon moves into the next sign. */
export function moonLeaves(at: Date): Date {
  const now = signAt(longitude("Moon", at)).key; let t = at.getTime();
  while (signAt(longitude("Moon", new Date(t))).key === now) t += 15 * MIN;
  return new Date(t);
}
