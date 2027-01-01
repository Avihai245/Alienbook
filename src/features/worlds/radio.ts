// The radio: stations that are always on the air, so you tune in to the middle of a song, as in a real car.
export type Track = { file: string; title: string; secs: number };
export type Station = { key: string; name: string; dial: string; line: string; color: string; dj: Track; tracks: Track[] };
const T = (file: string, title: string, secs: number): Track => ({ file, title, secs });
export const STATIONS: Station[] = [
  { key: "pulsar", name: "Pulsar FM", dial: "101.7", line: "Dance, all night", color: "#ff8ae8", dj: T("pulsar-dj", "Pulsar FM", 11.1), tracks: [T("pulsar-1", "Club Life", 124.1), T("pulsar-2", "Road 3 Fight", 106.7)] },
  { key: "dune", name: "Dune Fifty One", dial: "95.1", line: "All guitars, no answers", color: "#ffb060", dj: T("dune-dj", "Dune Fifty One", 4.7), tracks: [T("dune-1", "Action Montage 2", 117.2), T("dune-2", "Action Montage 3", 172.1)] },
  { key: "orbit", name: "Low Orbit Radio", dial: "88.8", line: "Beats from above", color: "#d3f82b", dj: T("orbit-dj", "Low Orbit Radio", 5), tracks: [T("orbit-1", "Enby", 189.5), T("orbit-2", "Industry", 137)] },
  { key: "saturn", name: "Saturn Gold", dial: "104.4", line: "The hits that made the rings go round", color: "#ffd76a", dj: T("saturn-dj", "Saturn Gold", 4.2), tracks: [T("saturn-1", "Rhythm Garden", 207.1), T("saturn-2", "Pop City", 96)] },
  { key: "deep", name: "Deep Field", dial: "77.0", line: "Quiet, for long distances", color: "#8fd3ff", dj: T("deep-dj", "Deep Field", 7.3), tracks: [T("deep-1", "Dreams of Peace 2", 91.4), T("deep-2", "Delayed Chips Anomaly", 74.6)] },
];
/** What a station plays, in order: a word from the host before every song. */
export const running = (s: Station) => s.tracks.flatMap((t) => [s.dj, t]);
/** What is on the air at this second, how far into it, and its place in the order. */
export function onAir(s: Station, now: number) {
  const list = running(s), all = list.reduce((n, t) => n + t.secs, 0); let at = ((now % all) + all) % all;
  for (let i = 0; i < list.length; i++) { if (at < list[i].secs) return { track: list[i], at, i }; at -= list[i].secs; } return { track: list[0], at: 0, i: 0 };
}
/** The next station, with "off" after the last. */
export const turnDial = (key: string | null, by: 1 | -1 = 1) => { const all = [...STATIONS.map((s) => s.key), null], i = all.indexOf(key); return all[(i + by + all.length) % all.length]; };
