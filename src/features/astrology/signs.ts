// The twelve signs of the old zodiac, and what the tradition says about them. The places of the Sun, Moon and planets on
// these pages are computed (chart.ts). The meanings are a tradition, and the pages say so. Pure data, no imports.
export type Element = "Fire" | "Earth" | "Air" | "Water";
export type Sign = {
  key: string; name: string; dates: string; element: Element; ruler: string; color: string;
  /** Three words the tradition uses. */
  words: string;
  sun: string; moon: string; rising: string;
};
const C: Record<Element, string> = { Fire: "#ff8a4c", Earth: "#cfe07a", Air: "#7fd6ff", Water: "#a99bff" };
const s = (key: string, name: string, dates: string, element: Element, ruler: string, words: string, sun: string, moon: string, rising: string): Sign => ({ key, name, dates, element, ruler, color: C[element], words, sun, moon, rising });

/** In order around the sky, starting where the Sun is at the March equinox. */
export const SIGNS: Sign[] = [
  s("aries", "Aries", "21 March to 19 April", "Fire", "Mars", "Brave, direct, first",
    "You start things. While others talk about the door, you have already opened it. Waiting is the hard part.",
    "Your feelings arrive fast and hot, and leave just as fast. You would rather have the argument than the silence.",
    "People meet your energy before they meet you. You walk in as if the day had been waiting for you."),
  s("taurus", "Taurus", "20 April to 20 May", "Earth", "Venus", "Steady, sensual, loyal",
    "You build slowly and it stays built. Good food, good fabric, people who keep their word. Nobody hurries you.",
    "You feel safe when things stay where you left them. Comfort is how you love, and how you like to be loved.",
    "You seem calm, and it calms the room. People tell you things because you look as if you have time."),
  s("gemini", "Gemini", "21 May to 20 June", "Air", "Mercury", "Curious, quick, funny",
    "You have nine tabs open, and that is just your head. You learn by talking, and you can talk to anyone.",
    "You understand a feeling by putting it into words. When you go quiet, something is really wrong.",
    "You look interested, because you are. People remember the conversation and forget what it was about."),
  s("cancer", "Cancer", "21 June to 22 July", "Water", "Moon", "Caring, protective, deep",
    "You remember what everyone likes to eat and what everyone said in 2014. Home is a place you make for others.",
    "The Moon rules this sign, so here it feels everything. You sense a mood before anyone speaks.",
    "You come across as gentle, and a little guarded. Those who get past the shell tend to stay for life."),
  s("leo", "Leo", "23 July to 22 August", "Fire", "Sun", "Warm, proud, generous",
    "You give people the best seat, and would like them to notice. Praise feeds you. So does making someone shine.",
    "You need to feel chosen, not just included. When you love someone, the whole street knows.",
    "You take up light. Even on a quiet day, people look up when you come in."),
  s("virgo", "Virgo", "23 August to 22 September", "Earth", "Mercury", "Precise, helpful, modest",
    "You see the one thing that is off, and you fix it without saying so. Your standards are high, above all for yourself.",
    "Worry is how your care sounds from the inside. A list, a clean table and a plan, and you can breathe.",
    "You seem composed, and you have already noticed the details. People hand you things that matter."),
  s("libra", "Libra", "23 September to 22 October", "Air", "Venus", "Fair, charming, social",
    "You see both sides, which is a gift until someone asks where to eat. You make rooms, and people, get along.",
    "Tension in the room is tension in you. You rest when things are fair, and beautiful, and said kindly.",
    "You are easy to like at first sight. People feel better dressed just standing next to you."),
  s("scorpio", "Scorpio", "23 October to 21 November", "Water", "Mars", "Intense, private, loyal",
    "You do nothing halfway. You ask the question nobody asks, and you remember the answer.",
    "You feel it all and show a tenth of it. Trust takes you a long time, and then it is total.",
    "You say little and people wonder. Your look has been described as a lot."),
  s("sagittarius", "Sagittarius", "22 November to 21 December", "Fire", "Jupiter", "Free, honest, hopeful",
    "You need a horizon. A trip, a big idea, a joke at the wrong moment. You mean well, and you say it straight.",
    "You cheer yourself up by going somewhere, even if it is only around the block. Walls make you sad.",
    "You seem ready for anything, so people invite you to everything."),
  s("capricorn", "Capricorn", "22 December to 19 January", "Earth", "Saturn", "Ambitious, patient, dry",
    "You play the long game and you are winning it quietly. Your humour is so dry that some people miss it.",
    "You handle feelings like work: later, alone, and thoroughly. Being able to rely on someone moves you.",
    "You looked like the responsible one at seven years old. People assume you are in charge, and then you are."),
  s("aquarius", "Aquarius", "20 January to 18 February", "Air", "Saturn", "Original, kind, distant",
    "You have always felt slightly from somewhere else. You care about everyone, and need a lot of room from each of them.",
    "You step back to look at a feeling before you have it. Friends are where your heart lives.",
    "There is something a little unusual about you, and you stopped hiding it years ago."),
  s("pisces", "Pisces", "19 February to 20 March", "Water", "Jupiter", "Dreamy, kind, intuitive",
    "You live with one foot in another world, and bring things back from it. Other people's pain finds you.",
    "You absorb the room like water. Music, sleep and the sea put you back together.",
    "You have a soft edge. Strangers tell you their dreams at bus stops."),
];
export const signOf = (key: string | null | undefined) => SIGNS.find((x) => x.key === key) ?? null;
export const indexOf = (key: string) => SIGNS.findIndex((x) => x.key === key);

/** The constellations the Sun really crosses: the twelve, and Ophiuchus. Key: the name astronomers use. Days: the Sun's own calendar today, give or take a day. */
export const REAL: Record<string, { key: string; name: string; days: string }> = {
  Aries: { key: "aries", name: "Aries", days: "19 April to 14 May" }, Taurus: { key: "taurus", name: "Taurus", days: "15 May to 21 June" },
  Gemini: { key: "gemini", name: "Gemini", days: "22 June to 20 July" }, Cancer: { key: "cancer", name: "Cancer", days: "21 July to 10 August" },
  Leo: { key: "leo", name: "Leo", days: "11 August to 16 September" }, Virgo: { key: "virgo", name: "Virgo", days: "17 September to 31 October" },
  Libra: { key: "libra", name: "Libra", days: "1 to 23 November" }, Scorpius: { key: "scorpio", name: "Scorpio", days: "24 to 29 November" },
  Ophiuchus: { key: "ophiuchus", name: "Ophiuchus", days: "30 November to 18 December" }, Sagittarius: { key: "sagittarius", name: "Sagittarius", days: "19 December to 19 January" },
  Capricornus: { key: "capricorn", name: "Capricorn", days: "20 January to 16 February" }, Aquarius: { key: "aquarius", name: "Aquarius", days: "17 February to 12 March" },
  Pisces: { key: "pisces", name: "Pisces", days: "13 March to 18 April" },
};
export const realOf = (key: string) => Object.entries(REAL).map(([con, r]) => ({ con, ...r })).find((r) => r.key === key) ?? null;

export const PLANETS: { key: string; name: string; color: string; about: string }[] = [
  { key: "Sun", name: "Sun", color: "#ffd25e", about: "who you are" }, { key: "Moon", name: "Moon", color: "#f1efe2", about: "how you feel" },
  { key: "Mercury", name: "Mercury", color: "#b9c3cf", about: "how you think and talk" }, { key: "Venus", name: "Venus", color: "#ffc9dd", about: "how you love" },
  { key: "Mars", name: "Mars", color: "#ff6a4d", about: "how you act" }, { key: "Jupiter", name: "Jupiter", color: "#f0b98a", about: "where you grow" },
  { key: "Saturn", name: "Saturn", color: "#e2cf94", about: "where you work hardest" }, { key: "Uranus", name: "Uranus", color: "#8fe6e0", about: "where you break the rules" },
  { key: "Neptune", name: "Neptune", color: "#6d8cff", about: "what you dream of" }, { key: "Pluto", name: "Pluto", color: "#c7a68e", about: "what changes you" },
];
