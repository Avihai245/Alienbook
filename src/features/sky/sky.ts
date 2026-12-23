// Sky calendar computed on the device, with the standard algorithms of Jean Meeus, Astronomical Algorithms (2nd ed.):
// true moon phases (chapter 49) and equinoxes and solstices (chapter 27). Both agree with the published times to
// within about a minute. No network, no invented data.
export const SYNODIC = 29.530588853;
const rad = Math.PI / 180;
const DAY = 86_400_000;
const DELTA_T = 69 / 86_400; // Terrestrial Time minus UT in days: about 69 s in the 2020s

/** Julian Ephemeris Day of the new moon (k whole) or full moon (k + 0.5) number k counted from January 2000. */
export function phaseJde(k: number, full: boolean): number {
  const T = k / 1236.85;
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = (2.5534 + 29.1053567 * k - 0.0000014 * T * T - 0.00000011 * T ** 3) * rad;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3 - 0.000000058 * T ** 4) * rad;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3 + 0.000000011 * T ** 4) * rad;
  const O = (124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T ** 3) * rad;
  const s = Math.sin;
  const c = full ? [-0.40614, 0.17302, 0.01614, 0.01043, 0.00734, -0.00515, 0.00209] : [-0.4072, 0.17241, 0.01608, 0.01039, 0.00739, -0.00514, 0.00208];
  jde += c[0] * s(Mp) + c[1] * E * s(M) + c[2] * s(2 * Mp) + c[3] * s(2 * F) + c[4] * E * s(Mp - M) + c[5] * E * s(Mp + M) + c[6] * E * E * s(2 * M)
    - 0.00111 * s(Mp - 2 * F) - 0.00057 * s(Mp + 2 * F) + 0.00056 * E * s(2 * Mp + M) - 0.00042 * s(3 * Mp) + 0.00042 * E * s(M + 2 * F)
    + 0.00038 * E * s(M - 2 * F) - 0.00024 * E * s(2 * Mp - M) - 0.00017 * s(O) - 0.00007 * s(Mp + 2 * M) + 0.00004 * s(2 * Mp - 2 * F)
    + 0.00004 * s(3 * M) + 0.00003 * s(Mp + M - 2 * F) + 0.00003 * s(2 * Mp + 2 * F) - 0.00003 * s(Mp + M + 2 * F) + 0.00003 * s(Mp - M + 2 * F)
    - 0.00002 * s(Mp - M - 2 * F) - 0.00002 * s(3 * Mp + M) + 0.00002 * s(4 * Mp);
  const A = [299.77 + 0.107408 * k - 0.009173 * T * T, 251.88 + 0.016321 * k, 251.83 + 26.651886 * k, 349.42 + 36.412478 * k, 84.66 + 18.206239 * k,
    141.74 + 53.303771 * k, 207.14 + 2.453732 * k, 154.84 + 7.30686 * k, 34.52 + 27.261239 * k, 207.19 + 0.121824 * k, 291.34 + 1.844379 * k,
    161.72 + 24.198154 * k, 239.56 + 25.513099 * k, 331.55 + 3.592518 * k];
  const W = [0.000325, 0.000165, 0.000164, 0.000126, 0.00011, 0.000062, 0.00006, 0.000056, 0.000047, 0.000042, 0.00004, 0.000037, 0.000035, 0.000023];
  for (let i = 0; i < 14; i++) jde += W[i] * s(A[i] * rad);
  return jde;
}
const jdeToDate = (jde: number) => new Date((jde - DELTA_T - 2440587.5) * DAY);
const lunation = (at: Date) => Math.floor((at.getTime() / DAY + 2440587.5 - 2451550.09766) / 29.530588861);

/** The true new moons around a moment: the one before it and the one after it. */
function newMoonsAround(at: Date): [Date, Date] {
  let k = lunation(at) - 1;
  let prev = jdeToDate(phaseJde(k, false));
  for (let i = 0; i < 4; i++) {
    const next = jdeToDate(phaseJde(k + 1, false));
    if (next.getTime() > at.getTime()) return [prev, next];
    prev = next; k++;
  }
  return [prev, jdeToDate(phaseJde(k + 1, false))];
}

export type MoonPhase = { age: number; illumination: number; name: string; waxing: boolean };

export function moonPhase(at: Date = new Date()): MoonPhase {
  const [prev, next] = newMoonsAround(at);
  const len = (next.getTime() - prev.getTime()) / DAY;
  const age = (at.getTime() - prev.getTime()) / DAY;
  const illumination = (1 - Math.cos((2 * Math.PI * age) / len)) / 2;
  const names = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"];
  const idx = Math.floor(((age + len / 16) / len) * 8) % 8;
  return { age, illumination, name: names[idx], waxing: age < len / 2 };
}

/** The next true full or new moon after `at` (one that is less than 12 hours past still counts as tonight's). */
export function nextMoon(kind: "full" | "new", at: Date = new Date()): Date {
  const from = at.getTime() - DAY / 2;
  for (let k = lunation(at) - 1; ; k++) {
    const d = jdeToDate(phaseJde(kind === "full" ? k + 0.5 : k, kind === "full"));
    if (d.getTime() > from) return d;
  }
}

const TERMS = [[485,324.96,1934.136],[203,337.23,32964.467],[199,342.08,20.186],[182,27.85,445267.112],[156,73.14,45036.886],[136,171.52,22518.443],[77,222.54,65928.934],[74,296.72,3034.906],[70,243.58,9037.513],[58,119.81,33718.147],[52,297.17,150.678],[50,21.02,2281.226],[45,247.54,29929.562],[44,325.15,31555.956],[29,60.93,4443.417],[18,155.12,67555.328],[17,288.79,4562.452],[16,198.04,62894.029],[14,199.76,31436.921],[12,95.39,14577.848],[12,287.11,31931.756],[12,320.81,34777.259],[9,227.73,1222.114],[8,15.45,16859.074]];
/** Julian Ephemeris Day of the March equinox (0), June solstice (1), September equinox (2) or December solstice (3). */
export function seasonJde(year: number, q: 0 | 1 | 2 | 3): number {
  const Y = (year - 2000) / 1000;
  const c = [[2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057], [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003], [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078], [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032]][q];
  const jde0 = c[0] + c[1] * Y + c[2] * Y ** 2 + c[3] * Y ** 3 + c[4] * Y ** 4;
  const T = (jde0 - 2451545.0) / 36525;
  const W = (35999.373 * T - 2.47) * rad;
  const dl = 1 + 0.0334 * Math.cos(W) + 0.0007 * Math.cos(2 * W);
  let S = 0; for (const [a, b, cc] of TERMS) S += a * Math.cos((b + cc * T) * rad);
  return jde0 + (0.00001 * S) / dl;
}
const SEASONS = [
  { north: "Spring equinox", south: "Autumn equinox" },
  { north: "Summer solstice", south: "Winter solstice" },
  { north: "Autumn equinox", south: "Spring equinox" },
  { north: "Winter solstice", south: "Summer solstice" },
];

export function nextTurning(at: Date = new Date(), south = false): { name: string; date: Date } {
  for (let y = at.getUTCFullYear(); y <= at.getUTCFullYear() + 1; y++) {
    for (const q of [0, 1, 2, 3] as const) {
      const d = jdeToDate(seasonJde(y, q));
      if (d.getTime() > at.getTime() - DAY / 2) return { name: south ? SEASONS[q].south : SEASONS[q].north, date: d };
    }
  }
  return { name: south ? SEASONS[0].south : SEASONS[0].north, date: jdeToDate(seasonJde(at.getUTCFullYear() + 2, 0)) };
}

export const daysUntil = (d: Date, from: Date = new Date()) => Math.max(0, Math.round((d.getTime() - from.getTime()) / DAY));
