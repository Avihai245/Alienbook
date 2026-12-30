// Real photographs for the news, from NASA's public image library (public/guides/photos). Every story gets one: the
// picture of what the headline names, or else one that fits its subject. It is always shown as a file photo with its
// caption and credit, so nobody takes it for a picture of the event.
export type FilePhoto = { src: string; caption: string; credit: string; page: string; /** An artist's picture, not a photograph. */ art?: boolean };

const p = (file: string, id: string, caption: string, credit = "NASA", art = false): FilePhoto => ({ src: `/guides/photos/${file}.jpg`, caption, credit, page: `https://images.nasa.gov/details/${id}`, ...(art ? { art } : {}) });

const LIB = {
  hubble: p("hubble", "s31-10-035", "The Hubble Space Telescope as it was released from the shuttle in 1990"),
  webb: p("webb", "GSFC_20171208_Archive_e001917", "A mirror segment of the James Webb Space Telescope"),
  sun: p("sun", "GSFC_20171208_Archive_e000790", "The Sun, seen by the Solar Dynamics Observatory", "NASA/SDO"),
  voyager: p("voyager", "PIA14113", "The Golden Record carried by the Voyager spacecraft", "NASA/JPL-Caltech"),
  capitol: p("capitol", "200806240001HQ", "The U.S. Capitol in Washington", "NASA/Bill Ingalls"),
  jet: p("jet", "AFRC2020-0082-06", "An F/A-18 research jet at NASA's Armstrong center", "NASA/Lauren Hughes"),
  antenna: p("antenna", "PIA26717", "A Deep Space Network antenna at Goldstone, California", "NASA/JPL-Caltech"),
  iss: p("iss", "s132e013215", "The International Space Station"),
  aurora: p("aurora", "iss030e119777", "An aurora seen from the International Space Station"),
  milkyway: p("milkyway", "iss073e0982823", "The Milky Way above Earth's horizon, from orbit"),
  nebula: p("nebula", "carina_nebula", "The Cosmic Cliffs in the Carina Nebula", "NASA, ESA, CSA, STScI"),
  galaxies: p("galaxies", "GSFC_20171208_Archive_e001061", "Distant galaxies in the Hubble Ultra Deep Field", "NASA, ESA"),
  formation: p("formation", "NHQ20260415_admin_0013", "Three F-5 jets in formation over Florida, 2026", "NASA/John Kraus"),
  nightflight: p("nightflight", "KSC-2009-1221", "A training aircraft takes off into the night in Florida"),
  dish: p("dish", "PIA26148", "A 34-meter antenna at Goldstone, California", "NASA/JPL-Caltech"),
  dishnight: p("dishnight", "PIA17790", "The 70-meter Goldstone antenna, tracking spacecraft at night", "NASA/JPL-Caltech"),
  control: p("control", "sts061-s-097", "Mission control in Houston during a 1993 shuttle flight"),
  panel: p("panel", "NHQ202305310010", "NASA's public meeting on unidentified phenomena, May 2023", "NASA/Joel Kowsky"),
  meteor: p("meteor", "NHQ202108110005", "The night sky over West Virginia during the Perseid meteor shower", "NASA/Bill Ingalls"),
  meteor2: p("meteor2", "NHQ202108110003", "A meteor over Spruce Knob, West Virginia", "NASA/Bill Ingalls"),
  booster: p("booster", "NHQ20261217_admin_0002", "A Super Heavy booster on its way to the launch pad in Florida", "NASA/John Kraus"),
  launch: p("launch", "KSC-20250115-PH-FMX02_0001", "A Falcon 9 launch in one long exposure, Florida, 2025", "NASA/Frank Michaux"),
  starship: p("starship", "iss072e220043", "A Starship launch in 2024, seen from the space station", "NASA/Don Pettit"),
  citylights: p("citylights", "iss070e062746", "City lights of North America from the space station"),
  giza: p("giza", "iss032e009123", "The pyramids of Giza and the city beside them, from orbit"),
  nile: p("nile", "iss030e112823", "The Nile at night, from the space station"),
  sinai: p("sinai", "iss028e033124", "The Nile and the Sinai at night, from orbit"),
  gulf: p("gulf", "iss040e106243", "The Persian Gulf, with the Tigris and Euphrates valleys beyond"),
  aegean: p("aegean", "iss024e016042", "Greece and the Aegean at night, from orbit"),
  dunes: p("dunes", "iss015e16963", "Dunes of the Sahara, from the space station"),
  richat: p("richat", "iss075e0274930", "The Richat Structure in the Sahara, from the space station"),
  titicaca: p("titicaca", "iss070e015250", "Lake Titicaca in the Andes, from the space station"),
  helios: p("helios", "EC99-45161-10", "The Helios Prototype, a solar-powered flying wing", "NASA/Tom Tschida"),
  robot: p("robot", "NHQ202410240004", "Robonaut 2, a humanoid robot built for the space station", "NASA/Keegan Barber"),
  ion: p("ion", "GRC-2005-C-00936", "Four ion thrusters being assembled for a test"),
  tunnel: p("tunnel", "A71-8290", "An aircraft model in a full-size wind tunnel in California, 1971"),
  chip: p("chip", "PIA25840", "A detector chip that can count single particles of light", "NASA/JPL-Caltech"),
  chip2: p("chip2", "PIA26141", "A superconducting light detector for deep space messages", "NASA/JPL-Caltech"),
  computer: p("computer", "ARC-2008-ACD08-0272-007", "The Pleiades supercomputer in California", "NASA/Dominic Hart"),
  mars: p("mars", "PIA19808", "The Curiosity rover's picture of itself on Mars", "NASA/JPL-Caltech/MSSS"),
  planet: p("planet", "GSFC_20171208_Archive_e002172", "The giant planet HR 8799b, as an artist imagines it", "NASA", true),
  astronaut: p("astronaut", "iss059e002710", "An astronaut's own photo during a spacewalk, 2019"),
  orbitdawn: p("orbitdawn", "iss063e052528", "The Sun above Earth's edge during a spacewalk, 2020"),
  lightning: p("lightning", "iss073e0080327", "Lightning inside a storm off North Carolina, seen from above"),
  x59: p("x59", "AFRC2024-0004-101", "The X-59 quiet supersonic aircraft in its hangar", "NASA/Steve Freeman"),
  laser: p("laser", "PIA26662", "A laser beacon pointed at a spacecraft, from a mountain in California", "NASA/JPL-Caltech"),
  clouds: p("clouds", "iss074e0784417", "Night-shining clouds at the edge of space"),
  bennu: p("bennu", "jason2", "A vial of dust from the asteroid Bennu", "NASA/James Tralie"),
  saturn: p("saturn", "PIA06193", "Saturn, photographed by the Cassini spacecraft", "NASA/JPL/Space Science Institute"),
  earthset: p("earthset", "art002e021278", "Earth behind the Moon, photographed by the Artemis II crew in 2026"),
  moonrise: p("moonrise", "NHQ202501130001", "The full Moon rises over Washington, January 2025", "NASA/Bill Ingalls"),
  comet: p("comet", "GSFC_20171208_Archive_e000941", "Comet Siding Spring, seen by Hubble in 2014"),
  blackhole: p("blackhole", "PIA22085", "A black hole with a jet, as an artist imagines it", "NASA/JPL-Caltech", true),
  keck: p("keck", "PIA04494", "The twin Keck telescopes on Mauna Kea, Hawaii", "NASA/JPL"),
  satellite: p("satellite", "iss066e135308", "Solar panels of the space station, with a small satellite just released"),
  eclipse: p("eclipse", "AFRC2017-0233-007", "The total solar eclipse of 2017", "NASA/Carla Thomas"),
  drone: p("drone", "PIA26677", "A research drone over sand dunes in Death Valley, 2025", "NASA/JPL-Caltech"),
  cleanroom: p("cleanroom", "PIA25237", "Engineers with the Europa Clipper spacecraft in a clean room", "NASA/JPL-Caltech/Johns Hopkins APL/Ed Whitman"),
  sofia: p("sofia", "ED08-0067-19", "SOFIA, a telescope inside a Boeing 747, ready for a night of tests", "NASA/Tom Tschida"),
  airglow: p("airglow", "iss073e0982696", "Stars above Earth's reddish airglow, from the space station"),
  jupiter: p("jupiter", "PIA21033", "Jupiter's southern lights in infrared, seen by Juno", "NASA/JPL-Caltech/SwRI/ASI/INAF/JIRAM"),
  babylon: p("babylon", "PIA13436", "The plain north of Al Hillah, Iraq, where Babylon stood, from orbit", "NASA/GSFC/METI/ERSDAC/JAROS, U.S./Japan ASTER Science Team"),
  uruk: p("uruk", "PIA17576", "The site of the ancient city of Uruk, Iraq, in false color from orbit", "NASA/GSFC/METI/ERSDAC/JAROS, U.S./Japan ASTER Science Team"),
  euphrates: p("euphrates", "iss073e0379780", "The Euphrates in Iraq, between two lakes, from the space station"),
  delta: p("delta", "PIA11021", "The delta of the Tigris and Euphrates in false color, from orbit", "NASA/JPL/UCSD/JSC"),
  nilenight: p("nilenight", "GSFC_20171208_Archive_e001998", "The lights of Cairo and the Nile, through a space station window"),
  redsea: p("redsea", "iss070e007599", "The Red Sea, the Sinai and the Nile delta, from the space station"),
  capitolmoon: p("capitolmoon", "NHQ202012290001", "The full Moon rises beside the U.S. Capitol, December 2020", "NASA/Bill Ingalls"),
  capitolnight: p("capitolnight", "201408100001HQ", "The U.S. Capitol at dusk, August 2014", "NASA/Bill Ingalls"),
  peace: p("peace", "201408100004HQ", "The Peace Monument at the U.S. Capitol under a full Moon, 2014", "NASA/Bill Ingalls"),
  plasma: p("plasma", "0201963", "An engineer aims a laser while a plasma thruster fires in a vacuum chamber"),
  korea: p("korea", "iss038e038300", "The Korean Peninsula and the Yellow Sea at night, from the space station, 2014"),
  sunrise: p("sunrise", "iss035e034848", "Sunrise over the South Pacific, from the space station"),
} satisfies Record<string, FilePhoto>;
type Key = keyof typeof LIB;

// What the headline names, most specific first.
const RULES: [RegExp, Key[]][] = [
  [/\bdrones?\b/i, ["drone"]],
  [/\bhubble\b/i, ["hubble"]],
  [/\b(james webb|webb telescope|jwst)\b/i, ["webb"]],
  [/\b(starship|super heavy)\b/i, ["starship", "booster"]],
  [/\b(SOHO|SDO)\b|\bsolar (flare|storm|corona)|\bthe sun['’]s\b/, ["sun"]],
  [/\b(golden record|voyager [12]|voyager (probe|spacecraft))/i, ["voyager"]],
  [/\beclipses?\b/i, ["eclipse"]],
  [/\bcomets?\b/i, ["comet"]],
  [/\basteroids?\b/i, ["bennu"]],
  [/\bblack holes?\b/i, ["blackhole"]],
  [/\b(exoplanets?|WASP-\d+|TRAPPIST-1|K2-18)\b/i, ["planet"]],
  [/\bmars\b|\bmartian\b/i, ["mars"]],
  [/\bsaturn\b/i, ["saturn"]],
  [/\bjupiter\b/i, ["jupiter"]],
  [/\b(NASA).{0,60}\b(UAP|unidentified)|\bUAP.{0,30}\b(panel|study team)\b/i, ["panel"]],
  [/\b(congress|congressman|congresswoman|congressional|lawmakers?|capitol hill|senate|senators?|house (chair|oversight|committee|hearing))\b|\bRep\. [A-Z]/i, ["capitol", "capitolmoon", "capitolnight", "peace"]],
  [/\b(f\/a-18|fighter (jet|pilot)s?|navy (pilot|aviator|jet)s?)\b/i, ["jet", "formation"]],
  [/\b(SETI|radio telescope|radio signals?|deep space network|technosignatures?)\b/i, ["antenna", "dish", "dishnight"]],
  [/\b(humanoid|robots?|robotic|robotics)\b/i, ["robot"]],
  [/\b(quantum|semiconductors?|chips?|photonic)\b/i, ["chip", "chip2"]],
  [/\b(supercomputers?|artificial intelligence|AI|data cent(er|re)s?)\b/, ["computer"]],
  [/\b(ion (drive|thruster|engine)s?|propulsion|plasma thruster)\b/i, ["ion", "plasma"]],
  [/\bfusion\b/i, ["plasma"]],
  [/\b(supersonic|hypersonic)\b/i, ["x59"]],
  [/\b(giza|pyramids?|sphinx)\b/i, ["giza"]],
  [/\b(egypt|egyptian|pharaohs?|saqqara|luxor|ramses|nile)\b/i, ["nile", "sinai", "giza", "nilenight", "redsea"]],
  [/\bbabylon(ian)?\b/i, ["babylon", "euphrates"]],
  [/\buruk\b/i, ["uruk"]],
  [/\b(sumer|sumerian|mesopotamian?|cuneiform|iraq|assyrian?)\b/i, ["gulf", "euphrates", "uruk", "delta", "babylon"]],
  [/\b(yellow sea|korean?)\b/i, ["korea"]],
  [/\b(greece|greek|aegean|athens|minoan)\b/i, ["aegean"]],
  [/\b(peru|peruvian|inca|andes|bolivia|nazca)\b/i, ["titicaca"]],
  [/\brockets?\b|\blaunch(es)?\b/i, ["launch"]],
  [/\bspace station\b/i, ["iss"]],
  [/\bspacewalk|\bastronauts?\b/i, ["astronaut", "orbitdawn"]],
  [/\bsatellites?\b/i, ["satellite"]],
  [/\b(fireballs?|meteors?|meteorites?)\b/i, ["meteor2", "meteor"]],
  [/\b(aurora|northern lights)\b/i, ["aurora"]],
  [/\b(lunar|moon)\b/i, ["earthset", "moonrise"]],
  [/\bmilky way\b/i, ["milkyway"]],
  [/\bnebula\b/i, ["nebula"]],
  [/\bgalax(y|ies)\b/i, ["galaxies"]],
  [/\b(observatory|telescopes?)\b/i, ["keck", "sofia"]],
  [/\bradar\b/i, ["dishnight", "dish"]],
  [/\b(pilots?|aircrew|flight crew|airliner|cockpit|aircraft)\b/i, ["nightflight", "formation", "jet"]],
];

/** What fits a subject when the headline names nothing we have a picture of. */
export type Pool = "news" | "space" | "ancient" | "tech" | "record";
const POOLS: Record<Pool, Key[]> = {
  news: ["meteor", "nightflight", "laser", "citylights", "clouds", "dishnight", "lightning", "control", "airglow", "moonrise"],
  space: ["airglow", "keck", "milkyway", "nebula", "galaxies", "earthset", "aurora", "sunrise", "sofia"],
  ancient: ["dunes", "richat", "aegean", "sinai", "nile", "titicaca", "gulf", "redsea", "delta"],
  tech: ["chip", "cleanroom", "computer", "tunnel", "helios", "x59", "ion", "chip2", "satellite", "robot", "plasma"],
  record: ["control", "dish", "moonrise", "meteor2", "tunnel", "keck", "citylights", "sofia"],
};

const pick = (keys: Key[], seed: string) => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return LIB[keys[(h >>> 0) % keys.length]];
};

/** The headline decides first, so a passing mention in the summary never beats the subject. With a pool there is
 * always a photo; without one, only when the words name something we have. */
export function photoFor(title: string, body?: string, pool?: undefined, seed?: string): FilePhoto | null;
export function photoFor(title: string, body: string, pool: Pool, seed?: string): FilePhoto;
export function photoFor(title: string, body = "", pool?: Pool, seed = title): FilePhoto | null {
  for (const text of [title, body]) for (const [re, keys] of RULES) if (re.test(text)) return pick(keys, seed);
  return pool ? pick(POOLS[pool], seed) : null;
}
/** The keys, for the test that every picture is really there. */
export const PHOTOS: Record<string, FilePhoto> = LIB;
