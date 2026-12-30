// The Lineage Reading: a short questionnaire that suggests which lineages someone resonates with. Each answer adds
// weight to a few lineages (first listed 3, then 2, then 1). The result is a blend, because almost everyone is a
// hybrid; the strongest strand is offered as the main lineage. Pure logic, unit tested.
import { SPECIES_KEYS, type SpeciesKey } from "@/features/species/species";

export type Option = { id: string; label: string; hint?: string; to: SpeciesKey[]; aura?: string };
export type Question = { id: string; prompt: string; sub?: string; kind?: "choice" | "month"; options: Option[] };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// What dominates the evening sky (northern hemisphere) in each birth month, by real astronomy.
const SKY_BY_MONTH: SpeciesKey[][] = [
  ["orion", "sirian", "pleiadian"], ["sirian", "orion", "pleiadian"], ["felinoid", "sirian", "orion"],   // Jan–Mar: Orion, Sirius, then Leo rises
  ["felinoid", "arcturian", "lyran"], ["arcturian", "felinoid", "draconian"], ["arcturian", "draconian", "lyran"], // Apr–Jun: Leo, Arcturus, Draco
  ["lyran", "draconian", "arcturian"], ["lyran", "blue_avian", "draconian"], ["lyran", "andromedan", "blue_avian"], // Jul–Sep: Vega, Cygnus (the swan)
  ["andromedan", "pleiadian", "lyran"], ["pleiadian", "andromedan", "anunnaki"], ["pleiadian", "orion", "andromedan"], // Oct–Dec: Andromeda, Pleiades
];

export const QUESTIONS: Question[] = [
  { id: "born", kind: "month", prompt: "When were you born?", sub: "We'll look at what filled the night sky that month.",
    options: MONTHS.map((m, i) => ({ id: String(i + 1), label: m, to: SKY_BY_MONTH[i] })) },
  { id: "sky", prompt: "Look up. Which light pulls at you?", options: [
    { id: "pleiades", label: "A tight little cluster of blue stars", hint: "The Pleiades", to: ["pleiadian", "nordic", "starseed"] },
    { id: "sirius", label: "The brightest star in the sky", hint: "Sirius", to: ["sirian", "aquatic", "hathor"] },
    { id: "orion", label: "Three stars in a perfect row", hint: "Orion's Belt", to: ["orion", "anunnaki", "felinoid"] },
    { id: "arcturus", label: "A warm orange star", hint: "Arcturus", to: ["arcturian", "mantis", "grey"] },
    { id: "andromeda", label: "A faint smudge that's a whole galaxy", hint: "Andromeda", to: ["andromedan", "time_traveler", "tall_white"] },
    { id: "vega", label: "A brilliant blue-white star overhead in summer", hint: "Vega, in Lyra", to: ["lyran", "felinoid", "venusian"] },
    { id: "draco", label: "A long winding dragon around the pole", hint: "Draco", to: ["draconian", "reptilian", "anunnaki"] },
    { id: "all", label: "I can't pick. All of it.", to: ["starseed", "interdimensional", "hybrid"] },
  ] },
  { id: "place", prompt: "Where do you feel most like yourself?", options: [
    { id: "ocean", label: "By or in the ocean", to: ["sirian", "aquatic", "lemurian"] },
    { id: "mountain", label: "Mountains and caves", to: ["agarthan", "lemurian", "reptilian"] },
    { id: "desert", label: "The open desert", to: ["tall_white", "anunnaki", "reptilian"] },
    { id: "forest", label: "Forests and gardens", to: ["lemurian", "insectoid", "pleiadian"] },
    { id: "temple", label: "Ancient temples and ruins", to: ["hathor", "felinoid", "orion"] },
    { id: "lab", label: "A studio, lab or workshop", to: ["arcturian", "atlantean", "insectoid"] },
    { id: "road", label: "On the road, somewhere new", to: ["andromedan", "essassani", "nordic"] },
  ] },
  { id: "culture", prompt: "Which ancient world feels like memory?", options: [
    { id: "egypt", label: "Egypt", to: ["sirian", "felinoid", "hathor"] },
    { id: "sumer", label: "Sumer and Babylon", to: ["anunnaki", "aquatic", "draconian"] },
    { id: "atlantis", label: "Atlantis or Lemuria", to: ["atlantean", "lemurian", "sirian"] },
    { id: "maya", label: "The Maya and Aztec", to: ["pleiadian", "reptilian", "arcturian"] },
    { id: "himalaya", label: "Tibet and India", to: ["agarthan", "reptilian", "arcturian"] },
    { id: "north", label: "Celtic and Norse lands", to: ["nordic", "interdimensional", "lyran"] },
    { id: "future", label: "None of them. The future.", to: ["time_traveler", "hybrid", "yahyel"] },
  ] },
  { id: "crisis", prompt: "When everything goes wrong, you…", options: [
    { id: "calm", label: "Go very calm and strategic", to: ["reptilian", "draconian", "grey"] },
    { id: "protect", label: "Step in front to protect people", to: ["lyran", "felinoid", "nordic"] },
    { id: "heal", label: "Look after whoever is hurting", to: ["pleiadian", "mantis", "hathor"] },
    { id: "analyse", label: "Work out how the system broke", to: ["arcturian", "insectoid", "orion"] },
    { id: "observe", label: "Step back and observe", to: ["grey", "time_traveler", "tall_white"] },
    { id: "bridge", label: "Get both sides talking", to: ["hybrid", "yahyel", "essassani"] },
  ] },
  { id: "gift", prompt: "What do people come to you for?", options: [
    { id: "empathy", label: "To feel understood", to: ["pleiadian", "starseed", "venusian"] },
    { id: "sound", label: "Music, voice, sound", to: ["hathor", "sirian", "blue_avian"] },
    { id: "build", label: "To build or fix something", to: ["insectoid", "atlantean", "anunnaki"] },
    { id: "heal", label: "Healing", to: ["mantis", "arcturian", "lemurian"] },
    { id: "lead", label: "Leadership", to: ["draconian", "lyran", "anunnaki"] },
    { id: "see", label: "Intuition and what's coming", to: ["interdimensional", "time_traveler", "venusian"] },
    { id: "free", label: "Courage to break free", to: ["andromedan", "essassani", "orion"] },
  ] },
  { id: "animal", prompt: "Which animal feels like kin?", options: [
    { id: "cat", label: "Big cats", to: ["felinoid", "lyran"] },
    { id: "dolphin", label: "Dolphins and whales", to: ["sirian", "aquatic", "lemurian"] },
    { id: "bird", label: "Birds of the sky", to: ["blue_avian", "andromedan", "pleiadian"] },
    { id: "serpent", label: "Snakes and lizards", to: ["reptilian", "draconian"] },
    { id: "insect", label: "Bees, ants, mantises", to: ["insectoid", "mantis"] },
    { id: "owl", label: "Owls and night creatures", to: ["grey", "interdimensional", "hybrid"] },
    { id: "wolf", label: "Wolves and horses", to: ["nordic", "tall_white", "andromedan"] },
    { id: "human", label: "Honestly? People.", to: ["human", "starseed"] },
  ] },
  { id: "dream", prompt: "Your most vivid dreams are about…", options: [
    { id: "flying", label: "Flying", to: ["blue_avian", "andromedan", "starseed"] },
    { id: "water", label: "Water and breathing underwater", to: ["aquatic", "sirian", "atlantean"] },
    { id: "teachers", label: "Tall beings teaching me", to: ["pleiadian", "nordic", "arcturian"] },
    { id: "craft", label: "Craft, lights, rooms I don't know", to: ["grey", "hybrid", "mantis"] },
    { id: "fall", label: "A great city falling", to: ["atlantean", "lemurian", "orion"] },
    { id: "future", label: "Places that don't exist yet", to: ["time_traveler", "yahyel", "essassani"] },
    { id: "none", label: "I rarely remember dreams", to: ["human", "reptilian", "draconian"] },
  ] },
  { id: "child", prompt: "As a child, the feeling you remember most:", options: [
    { id: "home", label: "\"This isn't my real home\"", to: ["starseed", "andromedan", "pleiadian"] },
    { id: "before", label: "\"I've done all this before\"", to: ["atlantean", "orion", "anunnaki"] },
    { id: "see", label: "\"I see things others don't\"", to: ["interdimensional", "grey", "venusian"] },
    { id: "between", label: "\"I'm between two worlds\"", to: ["hybrid", "yahyel", "essassani"] },
    { id: "strong", label: "\"I have to protect everyone\"", to: ["lyran", "felinoid", "draconian"] },
    { id: "normal", label: "\"Everything feels normal\"", to: ["human", "agarthan"] },
  ] },
  { id: "element", prompt: "Pick an element.", options: [
    { id: "water", label: "Water", to: ["sirian", "aquatic", "lemurian"] },
    { id: "fire", label: "Fire", to: ["draconian", "lyran", "felinoid"] },
    { id: "earth", label: "Earth", to: ["agarthan", "reptilian", "human"] },
    { id: "air", label: "Air", to: ["blue_avian", "andromedan", "pleiadian"] },
    { id: "light", label: "Light", to: ["arcturian", "hathor", "venusian"] },
    { id: "crystal", label: "Crystal", to: ["atlantean", "agarthan", "lemurian"] },
    { id: "void", label: "The void between stars", to: ["interdimensional", "grey", "tall_white"] },
  ] },
  { id: "power", prompt: "What's the right way for a people to be led?", options: [
    { id: "order", label: "Clear order and strong rulers", to: ["draconian", "anunnaki", "reptilian"] },
    { id: "wisdom", label: "By the wisest, who earned it", to: ["lyran", "orion", "arcturian"] },
    { id: "together", label: "Together, by consensus", to: ["insectoid", "pleiadian", "essassani"] },
    { id: "free", label: "No one should rule anyone", to: ["andromedan", "essassani", "nordic"] },
    { id: "unsure", label: "I'm still figuring that out", to: ["human", "hybrid", "grey"] },
  ] },
  { id: "aura", prompt: "Which colour is you?", options: [
    { id: "violet", label: "Violet", to: ["arcturian", "interdimensional"], aura: "#8b5cf6" },
    { id: "blue", label: "Ocean blue", to: ["sirian", "blue_avian", "andromedan"], aura: "#00bcd4" },
    { id: "gold", label: "Gold", to: ["lyran", "anunnaki", "felinoid"], aura: "#f5b800" },
    { id: "green", label: "Emerald", to: ["reptilian", "lemurian", "mantis"], aura: "#10b981" },
    { id: "rose", label: "Rose", to: ["venusian", "hathor", "pleiadian"], aura: "#f472b6" },
    { id: "silver", label: "Silver", to: ["tall_white", "grey", "nordic"], aura: "#c0c8d8" },
    { id: "rainbow", label: "All of them", to: ["starseed", "hybrid"], aura: "#20F6D3" },
  ] },
  { id: "2027", prompt: "What do you most hope 2027 brings?", options: [
    { id: "truth", label: "The truth, finally out", to: ["orion", "andromedan", "time_traveler"] },
    { id: "contact", label: "Open contact", to: ["yahyel", "essassani", "hybrid"] },
    { id: "earth", label: "A healed planet", to: ["lemurian", "sirian", "agarthan"] },
    { id: "awaken", label: "People waking up", to: ["starseed", "arcturian", "hathor"] },
    { id: "power", label: "A shift in who holds power", to: ["draconian", "anunnaki", "lyran"] },
    { id: "curious", label: "I'm just curious", to: ["human", "grey"] },
  ] },
];

/** The short version, for sign-up: five questions that together still reach every lineage. */
const QUICK = ["animal", "dream", "child", "element", "aura"];
export const QUICK_QUESTIONS = QUESTIONS.filter((q) => QUICK.includes(q.id));

export type Answers = Record<string, string>;
export type Strand = { key: SpeciesKey; pct: number };
export type Reading = { primary: SpeciesKey; strands: Strand[]; hybrid: boolean; aura: string | null };

export function score(answers: Answers): Record<SpeciesKey, number> {
  const s = Object.fromEntries(SPECIES_KEYS.map((k) => [k, 0])) as Record<SpeciesKey, number>;
  for (const q of QUESTIONS) {
    const o = q.options.find((x) => x.id === answers[q.id]);
    o?.to.forEach((k, i) => { s[k] += Math.max(1, 3 - i); });
  }
  return s;
}

/** Top three strands as percentages of their combined weight; hybrid when the top two are within 15 points. */
export function read(answers: Answers): Reading {
  const s = score(answers);
  const order = SPECIES_KEYS.slice().sort((a, b) => s[b] - s[a] || SPECIES_KEYS.indexOf(a) - SPECIES_KEYS.indexOf(b));
  const top = order.slice(0, 3).filter((k) => s[k] > 0);
  const total = top.reduce((n, k) => n + s[k], 0);
  if (!total) return { primary: "starseed", strands: [{ key: "starseed", pct: 100 }], hybrid: false, aura: null };
  const strands = top.map((k) => ({ key: k, pct: Math.round((s[k] / total) * 100) }));
  const drift = 100 - strands.reduce((n, x) => n + x.pct, 0);
  strands[0].pct += drift;
  const aura = QUESTIONS.find((q) => q.id === "aura")?.options.find((o) => o.id === answers.aura)?.aura ?? null;
  return { primary: strands[0].key, strands, hybrid: strands.length > 1 && strands[0].pct - strands[1].pct < 15, aura };
}

export const READING_KEY = "alienbook_lineage_reading";
