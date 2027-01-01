// The real constellations of the zodiac: where each one sits in the sky, and its figure as an SVG path.
import { SKY, projector } from "@/features/star/draw";

const R = Math.PI / 180;
/** The middle of a constellation's figure, as right ascension and declination. */
export function middle(con: string): { ra: number; dec: number } {
  let x = 0, y = 0, z = 0; const line = SKY.lines.find((l) => l[0] === con);
  for (const p of (line?.slice(1) ?? []) as number[][]) for (let i = 0; i < p.length; i += 2) { const c = Math.cos(p[i + 1] * R); x += c * Math.cos(p[i] * R); y += c * Math.sin(p[i] * R); z += Math.sin(p[i + 1] * R); }
  return { ra: ((Math.atan2(y, x) / R) + 360) % 360, dec: Math.atan2(z, Math.hypot(x, y)) / R };
}
/** The figure fitted into a box of 100 by 100: its lines, and its stars. */
export function figure(con: string): { d: string; dots: [number, number][] } {
  const at = projector({ ...middle(con), fov: 40 }, 100, 100), line = SKY.lines.find((l) => l[0] === con);
  const parts = ((line?.slice(1) ?? []) as number[][]).map((p) => Array.from({ length: p.length / 2 }, (_, i) => at(p[i * 2], p[i * 2 + 1])).filter((q): q is [number, number] => !!q));
  const all = parts.flat(), xs = all.map((q) => q[0]), ys = all.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = 84 / Math.max(x1 - x0, y1 - y0, 1);
  const fit = ([x, y]: [number, number]): [number, number] => [+(50 + (x - (x0 + x1) / 2) * k).toFixed(1), +(50 + (y - (y0 + y1) / 2) * k).toFixed(1)];
  const seen = new Map<string, [number, number]>();
  for (const q of all.map(fit)) seen.set(q.join(), q);
  return { d: parts.map((p) => "M" + p.map((q) => fit(q).join(" ")).join("L")).join(""), dots: [...seen.values()] };
}
/** Where each real constellation begins along the Sun's path in the year 2000, in degrees from the equinox. */
export const EDGES: [con: string, from: number][] = [["Aries", 28.7], ["Taurus", 53.4], ["Gemini", 90.1], ["Cancer", 118], ["Leo", 138], ["Virgo", 173.9], ["Libra", 217.9], ["Scorpius", 241.1], ["Ophiuchus", 247.7], ["Sagittarius", 266.3], ["Capricornus", 299.7], ["Aquarius", 327.5], ["Pisces", 351.7]];
