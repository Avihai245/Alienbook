// The races: real streets and open sky, six on the grid. Pure data and the sums, so they can be tested.
import type { WorldKey } from "./data";
import type { CarLook } from "./garage";

export type Track = {
  key: string; name: string; line: string; world: WorldKey; kind: "car" | "ship"; /** The hour and the rain, fixed for a race. */ hour: number; rain: number;
  /** Cars: crossings to pass, in order. Ships: rings, with their height over the ground. */ via: [number, number, number?][]; loop: boolean; laps: number; /** A good time, in seconds. */ par: number;
};
export const TRACKS: Track[] = [
  { key: "strip", name: "The Strip after dark", line: "Two laps round the casinos, all neon.", world: "earth", kind: "car", hour: 21, rain: 0, via: [[-21, 26], [-35, 680], [786, 775], [780, 56]], loop: true, laps: 2, par: 150 },
  { key: "boulevard", name: "Boulevard run", line: "From the old sign to Sahara. One long road, flat out.", world: "earth", kind: "car", hour: 17.9, rain: 0, via: [[-25, 3150], [-30, 1570], [-21, 35], [314, -1160], [1385, -3178]], loop: false, laps: 1, par: 148 },
  { key: "avenues", name: "Wet avenues", line: "Times Square to 57th and back, in the rain.", world: "newyork", kind: "car", hour: 21.5, rain: 0.8, via: [[-109, 212], [-418, 770], [227, 1129], [1120, -482], [473, -840]], loop: true, laps: 1, par: 112 },
  { key: "bridge", name: "Brooklyn bound", line: "Down the Bowery and over the river.", world: "newyork", kind: "car", hour: 7.4, rain: 0, via: [[-587, 3750], [-704, 4177], [-880, 4632], [-1742, 4857], [-1490, 5196], [-425, 6311]], loop: false, laps: 1, par: 100 },
  { key: "bay", name: "Seven hills", line: "Along the water, then straight up the hills.", world: "california", kind: "car", hour: 9.5, rain: 0, via: [[2362, -975], [1910, -1580], [1192, -2405], [192, -2238], [1118, -1428], [1461, -872], [1532, -424]], loop: true, laps: 1, par: 152 },
  { key: "gate", name: "The Golden Gate", line: "Out of town at sunset, and over the bridge.", world: "california", kind: "car", hour: 18.1, rain: 0, via: [[-455, -1810], [-2194, -1530], [-5150, -3300], [-5262, -4505]], loop: false, laps: 1, par: 145 },
  { key: "neon", name: "Neon sky", line: "Round the big wheel and over the ball of light.", world: "earth", kind: "ship", hour: 20.6, rain: 0, via: [[-37, -320, 60], [200, -760, 130], [560, -640, 110], [1100, -300, 190], [1240, 520, 80], [620, 1180, 50], [-60, 1500, 110], [-420, 900, 130], [-300, 250, 130]], loop: true, laps: 2, par: 82 },
  { key: "canyons", name: "Canyons of Manhattan", line: "Between the towers, along the river, under the bridge.", world: "newyork", kind: "ship", hour: 17.3, rain: 0, via: [[12, -60, 90], [-190, 340, 90], [-420, 790, 90], [-1000, 1700, 200], [-1700, 3100, 190], [-2750, 4300, 90], [-2900, 5600, 60], [-1750, 6350, 40], [-958, 5750, 22], [-250, 4850, 85], [560, 3300, 80], [1450, 1500, 130], [1300, 300, 200], [700, -500, 330]], loop: true, laps: 1, par: 105 },
  { key: "golden", name: "Bay breeze", line: "Past the island prison and through the Golden Gate.", world: "california", kind: "ship", hour: 16.8, rain: 0, via: [[2450, -1250, 60], [1700, -2500, 50], [500, -3700, 45], [-317, -4950, 70], [-2200, -4700, 50], [-4200, -4100, 40], [-5210, -3860, 32], [-6000, -3500, 60], [-5700, -2500, 160], [-4000, -2100, 150], [-2200, -2300, 80], [0, -2700, 60], [1469, -1700, 260]], loop: true, laps: 1, par: 122 },
  { key: "dust", name: "Red dust", line: "Mars, low and fast. Mind the rocks.", world: "mars", kind: "ship", hour: 12, rain: 0, via: [[0, 420, 26], [330, 330, 20], [600, 60, 34], [520, -340, 18], [210, -600, 40], [-220, -560, 18], [-560, -280, 30], [-640, 150, 20], [-330, 420, 44]], loop: true, laps: 2, par: 50 },
];
/** What was picked for a race. */
export type Ride = { key: string; look: CarLook; color: string; /** Against somebody real: start one place behind them. */ behind?: boolean };
export const trackOf = (k: string | null | undefined) => TRACKS.find((t) => t.key === k) ?? null;
/** What you drive in a race. They look different, and they are equally fast. */
export const RACERS: { look: CarLook; color: string; rival: string }[] = [
  { look: "one", color: "#e9edf2", rival: "Juno" }, { look: "hyper", color: "#c8102e", rival: "Vex" }, { look: "coupe", color: "#d8a22a", rival: "Kilo" }, { look: "one", color: "#17191d", rival: "Mara" }, { look: "hyper", color: "#1f5fbf", rival: "Ozz" }, { look: "coupe", color: "#2a8a6a", rival: "Nine" },
];
export const RIVALS = 5, COLORS = ["#e9edf2", "#17191d", "#c8102e", "#1f5fbf", "#d3f82b", "#ff8ae8", "#ff6a13", "#2a8a6a"];
/** Points for a race: how you did against the clock, and something for winning. A race you did not finish gives none. */
export function racePoints(t: Track, seconds: number, place: number): number { return seconds > 0 ? Math.min(3000, Math.round((1000 * t.par) / seconds) + ([300, 180, 90][place - 1] ?? 0)) : 0; }
/** Credits in the open world for a race. */
export const racePay = (place: number) => [1500, 900, 600, 350, 250, 150][place - 1] ?? 100;
export const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
