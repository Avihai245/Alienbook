// Frequency ladder from ab-newworld.js (L7–82) in the design handoff.
export const LEVELS = [
  { key: "3d", dim: "3D", name: "Dormant", min: 0, color: "#8b8f98", hz: 174, line: "The signal is quiet. Every act of giving raises it." },
  { key: "4d", dim: "4D", name: "Awakening", min: 50, color: "#7ec8e3", hz: 285, line: "You have begun to notice the field around you." },
  { key: "5d", dim: "5D", name: "Heart Coherence", min: 200, color: "#43c96a", hz: 396, line: "Your actions and intentions move as one." },
  { key: "6d", dim: "6D", name: "Seer", min: 500, color: "#b79cff", hz: 528, line: "You perceive patterns others walk past." },
  { key: "7d", dim: "7D", name: "Guardian", min: 1000, color: "#e8c547", hz: 639, line: "You hold space for others to rise." },
  { key: "9d", dim: "9D", name: "Architect", min: 2000, color: "#ff8a5c", hz: 741, line: "You build structures the collective stands on." },
  { key: "12d", dim: "12D", name: "Source", min: 4000, color: "#d3f82b", hz: 963, line: "Your frequency raises the planet's." },
] as const;

export function levelFor(karma: number) {
  let i = 0;
  for (let j = 0; j < LEVELS.length; j++) if (karma >= LEVELS[j].min) i = j;
  const cur = LEVELS[i], next = LEVELS[i + 1] ?? null;
  const pct = next ? Math.min(100, Math.round(((karma - cur.min) / (next.min - cur.min)) * 100)) : 100;
  return { index: i, level: cur, next, pct, toNext: next ? next.min - karma : 0 };
}
