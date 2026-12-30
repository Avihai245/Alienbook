// The interests For you learns. The same list lives in private.interest_topics (migration 20261230220000): the server reads
// posts with it, the browser reads articles, courses and communities with it. tests/unit/interests.test.ts keeps them equal.
// Patterns use only what Postgres and JavaScript regular expressions agree on (no \b, no look-around).
export type InterestTopic = { key: string; label: string; pattern: string };

export const INTERESTS: InterestTopic[] = [
  { key: "ufo", label: "UFO sightings", pattern: "(^|[^a-z])(ufos?|uaps?|sighting|flying saucer|tic.?tac|unidentified|abduct|close encounter|roswell|lights in the sky|eyewitness|unexplained (light|object))|חייזר|עב[\"״]מ" },
  { key: "disclosure", label: "Disclosure", pattern: "(^|[^a-z])(disclos|whistleblow|pentagon|congress|senate|declassif|classified|aaro([^a-z]|$)|grusch|blue book|cover.?up|roswell|official release|government (ufo|uap|records|files)|military)" },
  { key: "space", label: "Space", pattern: "#space|(^|[^a-z])(outer space|spacecraft|space station|space telescope|nasa|galax|nebula|planet|mars([^a-z]|$)|jupiter|saturn|europa([^a-z]|$)|the moon|hubble|webb|jwst|telescope|comet|asteroid|meteor|aurora|black hole|supernova|milky way|astronom|stars?([^a-z]|$)|stargaz|starlight|night sky|solar system|universe([^a-z]|$)|orbit|voyager|golden record|light.years?|spaceship)|חלל|כוכב" },
  { key: "life", label: "Life out there", pattern: "(^|[^a-z])(exoplanet|alien life|extraterrestrial|seti([^a-z]|$)|technosignature|biosignature|habitable|signs of life|fermi|first contact|drake equation)" },
  { key: "ancient", label: "Ancient mysteries", pattern: "(^|[^a-z])(ancient|pyramid|egypt|sumer|anunnaki|atlant(is|ean)|lemuria|megalith|stonehenge|g[oö]bekli|maya([^a-z]|$)|mayan|temple|archaeolog|cuneiform|lost civili|tablet|stone pillars|standing stones|carved|bronze disc|antikythera|tombs?([^a-z]|$)|thousands? years|legend)|[0-9],[0-9]{3} years ago" },
  { key: "starseeds", label: "Starseeds and lineages", pattern: "(^|[^a-z])(starseed|star seed|pleiad|siri(an|us)|arctur|lyra|andromed|orion|drac(o|onian)|reptil|mantis|mantid|zeta|gr[ae]ys([^a-z]|$)|lineage|council|galactic|federation)" },
  { key: "mind", label: "Consciousness", pattern: "(^|[^a-z])(conscious|awareness|brain|neuro|psychedel|quantum|microtubul|near.death|out.of.body|pineal|third eye|telepath|your mind|the mind)|תודעה" },
  { key: "meditation", label: "Meditation and breath", pattern: "(^|[^a-z])(meditat|breath|exhale|mindful|stillness|chakra|kundalini|yoga|mantra|sit quietly|sit in silence|nervous system|calm([^a-z]|$)|slow down|deep rest)|מדיטציה|נשימה" },
  { key: "sound", label: "Sound and frequency", pattern: "(^|[^a-z])(frequenc|sound|music|vibrat|solfeggio|schumann|binaural|cymatic|resonan|tuning fork|gong|singing bowl)|[0-9] ?hz([^a-z]|$)" },
  { key: "healing", label: "Healing and energy", pattern: "(^|[^a-z])(heal|crystal|reiki|aura([^a-z]|$)|auric|light codes?([^a-z]|$)|light body|energy (body|field|work)|trauma|cleans)|ריפוי" },
  { key: "dreams", label: "Dreams and sleep", pattern: "(^|[^a-z])(dream|sleep|lucid|astral|nightmare)|חלום|חלומות" },
  { key: "growth", label: "Inner growth", pattern: "(^|[^a-z])(fears?([^a-z]|$)|shadow|forgiv|self.love|purpose|awaken|enlighten|soul|sovereign|surrender|intuition|let(ting)? go|gratitude|outgrow|outgrew|inner child|sacred|kindness|kindest|your peace|honest(y| sentence)|comparison|courage|discipline|proud|younger self|you belong)|נשמה" },
  { key: "symbols", label: "Symbols and sacred geometry", pattern: "(^|[^a-z])(geometr|symbol|tarot|astrolog|numerolog|zodiac|hermetic|kabbal|gnostic|runes?([^a-z]|$)|mandala|merkaba|11:11|synchronicit)" },
  { key: "earth", label: "Earth and nature", pattern: "(^|[^a-z])(oceans?([^a-z]|$)|forest|gaia|mother earth|nature([^a-z]|$)|animals?([^a-z]|$)|whale|dolphin|trees?([^a-z]|$)|volcan|ley line|solar storm|magnetic field|our planet|fungal|fungi|tardigrade|river|did you know\\? the earth|species of|birds?([^a-z]|$))" },
  { key: "stories", label: "Personal stories", pattern: "(^|[^a-z])(newcomer|my (family|sister|brother|mother|father|wife|husband|partner|story|therapist|friends?)|homesick|belong|happened to me|i (saw|felt|remember)|last night)" },
  { key: "science", label: "Science and technology", pattern: "(^|[^a-z])(scien|physic|research|experiment|artificial intel|technolog|robot|stud(y|ies)([^a-z]|$)|data([^a-z]|$)|laborator|engineer|dna([^a-z]|$)|fossil)" },
  { key: "art", label: "Art and creation", pattern: "(^|[^a-z])(art([^a-z]|$)|artist|artwork|poem|poet|paint|drawing|sculpt|creativ|creation)" },
];

const compiled = INTERESTS.map((t) => ({ key: t.key, re: new RegExp(t.pattern, "i") }));

/** The interests a piece of text is about. The #FrequencyCard tag marks a format, not a subject. */
export function interestsOf(text: string): string[] {
  const t = text.replace(/#frequencycard/gi, " ");
  return compiled.filter((c) => c.re.test(t)).map((c) => c.key);
}
export const interestLabel = (key: string) => INTERESTS.find((t) => t.key === key)?.label ?? key;

export type Scores = Record<string, number>;
/** How much a being cares about a text: above 0 they like its subjects, below 0 they asked for less of them. */
export function interestIn(text: string, scores: Scores): number {
  const s = interestsOf(text).map((k) => scores[k] ?? 0);
  return Math.max(0, ...s) + Math.min(0, ...s);
}

/**
 * Brings what someone likes forward without hiding the rest: an item moves up by at most `reach` places for a loved subject
 * and down for one they want less of. With nothing learned yet the order is unchanged.
 */
export function orderByInterest<T>(xs: T[], text: (x: T) => string, scores: Scores, reach = 8): T[] {
  if (!Object.keys(scores).length) return xs;
  return xs.map((x, i) => ({ x, i, at: i - reach * interestIn(text(x), scores) })).sort((a, b) => a.at - b.at || a.i - b.i).map((e) => e.x);
}
