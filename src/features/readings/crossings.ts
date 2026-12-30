// Crossings: what appears when two or more entries of the Reading Room are laid side by side. The facts are checkable
// on each entry. Every crossing also carries a caution about how far the match goes.
export type Crossing = { id: string; title: string; ids: string[]; body: string; table?: { cols: string[]; rows: string[][] }; limit: string };

export const CROSSINGS: Crossing[] = [
  { id: "hydrogen", title: "Hydrogen, twice", ids: ["pioneer-plaque", "golden-record", "wow-1977"],
    body: "In 1972 we chose the hydrogen atom as the first word of our letter to the stars. Five years later a telescope in Ohio caught a strong signal right beside hydrogen's own frequency.",
    table: { cols: ["", "Frequency"], rows: [["Hydrogen, as used on the plaque", "1420.406 MHz"], ["The Wow! signal, 2025 analysis", "1420.726 MHz"]] },
    limit: "The telescope was listening there on purpose, and clouds of hydrogen shine there by themselves. The match is a reason to look, not an answer." },
  { id: "checkable", title: "Three messages you can check yourself", ids: ["plimpton-322", "antikythera", "pioneer-plaque"],
    body: "A Babylonian scribe, a Greek engraver and a team at NASA never met. All three left numbers that anyone can test, in any language, thousands of years later. That is why we can still read them with confidence.",
    table: { cols: ["Who", "Their number", "The test"], rows: [["Babylonian tablet", "119 and 169", "The third side is exactly 120"], ["Greek machine", "462 years", "Gives Venus a cycle of 583.88 days. Today we measure 583.92"], ["Pioneer plaque", "26 beside Earth", "Earth is 2.6 times as far out as Mercury"]] },
    limit: "Agreeing with the sky shows skill and patience. It does not show that they learned from the same teacher." },
  { id: "looks-like", title: "What looks like a message", ids: ["voynich", "wow-1977"],
    body: "6EQUJ5 looks like a code word, and it turned out to be six measurements. The Voynich pages look like a language, and nobody can say whether they are one.",
    limit: "People and AI are both quick to see meaning in patterns. The test is whether a second reader, starting alone, gets the same answer." },
  { id: "akkadian", title: "Clay that talks to space", ids: ["plimpton-322", "venus-tablet", "golden-record"],
    body: "Akkadian was a language of Babylon, pressed into clay like this tablet. It fell silent about two thousand years ago. In 1977 a greeting in Akkadian left Earth on the Golden Record.",
    limit: "Nobody alive speaks it as a first language. Scholars rebuilt its sounds, so the greeting is a careful guess at an old voice." },
];
