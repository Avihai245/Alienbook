// Which stretch of a round the film keeps. A recorder cannot drop its own beginning, so a second one starts while the
// first still runs, and takes over later. The film always has the ending, and is never longer than MAX seconds.
export const NEXT = 20, MAX = 30;
/** What to do now, from the age in seconds of each running recorder, oldest first. */
export function turn(ages: number[]): "open" | "drop" | null {
  if (ages.length === 1 && ages[0] >= NEXT) return "open";
  if (ages.length > 1 && ages[0] >= MAX) return "drop";
  return null;
}
