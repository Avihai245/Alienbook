// Each learning path has a constellation: one star per step, in the order the steps are read. Coordinates are in a
// 100 × 100 box; lines join star numbers. The shapes are drawings of the subject, not maps of real constellations.
export type Constellation = { stars: [number, number][]; lines: [number, number][] };

export const CONSTELLATIONS: Record<string, Constellation> = {
  // a flying disc
  "disclosure-101": { stars: [[5, 56], [31, 42], [40, 20], [60, 20], [69, 42], [95, 56], [66, 74], [34, 74]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [1, 4]] },
  // a small dipper, like the Pleiades to the naked eye
  "star-lineages": { stars: [[90, 22], [64, 36], [46, 62], [18, 74], [22, 40]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]] },
  // a pyramid with a star over it
  egypt: { stars: [[76, 8], [50, 26], [6, 84], [62, 94], [94, 78]], lines: [[1, 2], [2, 3], [3, 4], [4, 1], [1, 3]] },
  // a clay tablet and its wedge
  tablets: { stars: [[24, 10], [78, 14], [72, 90], [22, 84], [50, 48]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [4, 1]] },
  // Ezekiel's wheel
  faiths: { stars: [[50, 8], [92, 50], [50, 92], [8, 50], [50, 50]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4], [2, 4], [3, 4]] },
  // one breath in, one breath out
  energy: { stars: [[4, 66], [27, 24], [50, 66], [73, 24], [96, 66]], lines: [[0, 1], [1, 2], [2, 3], [3, 4]] },
};
