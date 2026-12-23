// Topics tie together everything Alienbook has written about one subject: Wire briefs, Record cases and timeline
// entries, and lessons. A piece belongs to a topic when its title or summary matches the topic's pattern
// (case-insensitive). Pure data and helpers, used on the server (topic pages) and in the browser (topic chips).
export type TopicGroup = "Disclosure" | "Cases" | "Sky & science" | "Ancient records" | "Lineages & traditions" | "Practice";
export type Topic = { slug: string; title: string; kind: string; group: TopicGroup; lead: string; pattern: string };

export const TOPIC_GROUPS: TopicGroup[] = ["Disclosure", "Cases", "Sky & science", "Ancient records", "Lineages & traditions", "Practice"];

export const TOPICS: Topic[] = [
  { slug: "aaro", title: "AARO", kind: "program", group: "Disclosure", lead: "The Pentagon's All-domain Anomaly Resolution Office, set up in 2022 to collect and resolve UAP reports across the US government.", pattern: "\\b(AARO|All-domain Anomaly Resolution)\\b" },
  { slug: "pentagon-ufo-files", title: "Pentagon UAP files", kind: "program", group: "Disclosure", lead: "Records, videos and case files released by the US Department of Defense about unidentified anomalous phenomena.", pattern: "(Pentagon|Department of Defense|\\bDoD\\b).{0,60}(UFO|UAP|files|videos|case)|(UFO|UAP).{0,60}Pentagon" },
  { slug: "congress-hearings", title: "Congressional hearings", kind: "program", group: "Disclosure", lead: "Hearings and legislation in the US Congress on UAP, from the 2022 House hearing to the disclosure amendments.", pattern: "(hearing|Congress|Senate|House Oversight|testif|Schumer|UAP Disclosure Act)" },
  { slug: "project-blue-book", title: "Project Blue Book", kind: "program", group: "Disclosure", lead: "The US Air Force study of UFO reports from 1952 to 1969: 12,618 reports, 701 left unidentified.", pattern: "(Blue Book|Project Sign|Project Grudge|Condon)" },
  { slug: "nimitz-tic-tac", title: "Nimitz and the Tic Tac", kind: "case", group: "Cases", lead: "The 2004 encounters by US Navy pilots from the USS Nimitz off California, and the video later released by the Pentagon.", pattern: "(Nimitz|Tic Tac|Fravor)" },
  { slug: "roswell", title: "Roswell", kind: "case", group: "Cases", lead: "The 1947 debris recovered near Roswell, New Mexico, the Air Force explanations, and the decades of claims since.", pattern: "\\bRoswell\\b" },
  { slug: "malmstrom", title: "Malmstrom 1967", kind: "case", group: "Cases", lead: "The March 1967 missile shutdowns at Malmstrom Air Force Base, Montana, and the later testimony about lights overhead.", pattern: "\\bMalmstrom\\b" },
  { slug: "grusch", title: "David Grusch", kind: "case", group: "Cases", lead: "The former intelligence officer whose 2023 whistleblower claims about crash retrieval programs led to a congressional hearing.", pattern: "\\bGrusch\\b" },
  { slug: "pilot-reports", title: "Pilot reports", kind: "subject", group: "Disclosure", lead: "Sightings reported by military and commercial pilots, the most closely studied class of UAP reports.", pattern: "\\b(pilot|pilots|cockpit|airliner)\\b" },
  { slug: "international", title: "UAP around the world", kind: "subject", group: "Disclosure", lead: "Official UAP work outside the United States: GEIPAN in France, Brazil, Chile, Japan, Australia and others.", pattern: "(GEIPAN|France|French|Brazil|Chile|Japan|Australia|Mexico|Canada|Britain|British|\\bUK\\b)" },
  { slug: "technosignatures", title: "Technosignatures and SETI", kind: "subject", group: "Sky & science", lead: "The scientific search for signs of technology elsewhere: radio searches, laser pulses and odd stars.", pattern: "(SETI|technosignature|Breakthrough Listen|radio signal)" },
  { slug: "exoplanets", title: "Exoplanets and life", kind: "subject", group: "Sky & science", lead: "Worlds around other stars and the search for signs of life in their atmospheres.", pattern: "(exoplanet|biosignature|habitable|signs of life|planet around)" },
  { slug: "interstellar-objects", title: "Interstellar visitors", kind: "subject", group: "Sky & science", lead: "Objects that come from outside the solar system, from 'Oumuamua to 3I/ATLAS, and the debate over what they are.", pattern: "(interstellar|Oumuamua|3I/ATLAS|Borisov)" },
  { slug: "meteors-fireballs", title: "Meteors and fireballs", kind: "subject", group: "Sky & science", lead: "Bright meteors, fireballs and meteor showers: often reported as UFOs, usually identified.", pattern: "(meteor|fireball|bolide|Geminid|Perseid)" },
  { slug: "webb", title: "The Webb telescope", kind: "subject", group: "Sky & science", lead: "What the James Webb Space Telescope is finding, from the first galaxies to planetary atmospheres.", pattern: "(Webb|JWST)" },
  { slug: "sumer", title: "Sumer and Mesopotamia", kind: "place", group: "Ancient records", lead: "The first cities, cuneiform writing and the sky gods of ancient Mesopotamia.", pattern: "(Sumer|Mesopotamia|cuneiform|Babylon|Anunnaki|Enki|Enlil)" },
  { slug: "egypt", title: "Ancient Egypt", kind: "place", group: "Ancient records", lead: "Pyramids, tombs, texts and the astronomy of the Nile civilisation.", pattern: "(Egypt|pharaoh|pyramid|Giza|Saqqara|Ramses|Rameses|Luxor)" },
  { slug: "gobekli-tepe", title: "Göbekli Tepe", kind: "place", group: "Ancient records", lead: "The 11,000-year-old stone enclosures in Turkey that rewrote the story of early monuments.", pattern: "(Göbekli|Gobekli|Karahan)" },
  { slug: "archaeoastronomy", title: "Ancient astronomy", kind: "subject", group: "Ancient records", lead: "How ancient cultures watched and recorded the sky, and built it into their monuments.", pattern: "(archaeoastronom|ancient astronom|solstice alignment|star map)" },
  { slug: "pleiadian", title: "Pleiadians", kind: "lineage", group: "Lineages & traditions", lead: "The Pleiadian lineage in contact and channelled traditions, and the real star cluster behind it.", pattern: "(Pleiad|Seven Sisters)" },
  { slug: "sirian", title: "Sirians", kind: "lineage", group: "Lineages & traditions", lead: "The Sirian lineage in contact traditions, the Dogon debate and the brightest star in the night sky.", pattern: "(Sirius|Sirian|Dogon)" },
  { slug: "arcturian", title: "Arcturians", kind: "lineage", group: "Lineages & traditions", lead: "The Arcturian lineage in channelled traditions and the red giant Arcturus.", pattern: "(Arcturus|Arcturian)" },
  { slug: "mind-practice", title: "Breath, sound and attention", kind: "practice", group: "Practice", lead: "Practices of breath, sound and attention, and what research says about them.", pattern: "(meditat|breath|mindful|attention|default mode)" },
];

const compiled = new Map<string, RegExp>();
const re = (t: Topic) => { let r = compiled.get(t.slug); if (!r) { r = new RegExp(t.pattern, "i"); compiled.set(t.slug, r); } return r; };

/** Topics a piece of text belongs to, most specific first (cases and programs before broad subjects). */
export function topicsFor(text: string, max = 4): Topic[] {
  const order: Record<string, number> = { case: 0, person: 0, program: 1, place: 2, lineage: 2, subject: 3, practice: 3 };
  return TOPICS.filter((t) => re(t).test(text)).sort((a, b) => (order[a.kind] ?? 4) - (order[b.kind] ?? 4)).slice(0, max);
}
export const matchesTopic = (t: Topic, text: string) => re(t).test(text);
export const topicBySlug = (slug: string) => TOPICS.find((t) => t.slug === slug) ?? null;
