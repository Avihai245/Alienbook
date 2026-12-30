// Real photographs for dispatches, from NASA's public image library (public/guides/photos). A photo appears only when
// the article itself names its subject, and always as a file photo with its caption and credit, so nobody takes it for
// a picture of the event.
export type FilePhoto = { src: string; caption: string; credit: string; page: string };

const p = (file: string, id: string, caption: string, credit = "NASA"): FilePhoto => ({ src: `/guides/photos/${file}.jpg`, caption, credit, page: `https://images.nasa.gov/details/${id}` });

const RULES: [RegExp, FilePhoto][] = [
  [/\bhubble\b/i, p("hubble", "s31-10-035", "The Hubble Space Telescope as it was released from the shuttle in 1990")],
  [/\b(james webb|webb telescope|jwst)\b/i, p("webb", "GSFC_20171208_Archive_e001917", "A mirror segment of the James Webb Space Telescope")],
  [/\b(SOHO|SDO)\b|\bsolar (flare|storm|corona)|\bthe sun['’]s\b/, p("sun", "GSFC_20171208_Archive_e000790", "The Sun, seen by the Solar Dynamics Observatory", "NASA/SDO")],
  [/\b(golden record|voyager [12]|voyager (probe|spacecraft))/i, p("voyager", "PIA14113", "The Golden Record carried by the Voyager spacecraft", "NASA/JPL-Caltech")],
  [/\b(congress|congressman|congresswoman|congressional|lawmakers?|capitol hill|senate|senators?|house (oversight|committee|hearing))\b|\bRep\. [A-Z]/i, p("capitol", "200806240001HQ", "The U.S. Capitol in Washington", "NASA/Bill Ingalls")],
  [/\b(f\/a-18|fighter (jet|pilot)s?|navy (pilot|aviator|jet)s?)\b/i, p("jet", "AFRC2020-0082-06", "An F/A-18 research jet at NASA's Armstrong center", "NASA/Lauren Hughes")],
  [/\b(SETI|radio telescope|radio signals?|deep space network|technosignatures?)\b/i, p("antenna", "PIA26717", "A Deep Space Network antenna at Goldstone, California", "NASA/JPL-Caltech")],
  [/\bspace station\b/i, p("iss", "s132e013215", "The International Space Station")],
  [/\b(aurora|northern lights)\b/i, p("aurora", "iss030e119777", "An aurora seen from the International Space Station")],
  [/\bmilky way\b/i, p("milkyway", "iss073e0982823", "The Milky Way above Earth's horizon, from orbit")],
  [/\bnebula\b/i, p("nebula", "carina_nebula", "The Cosmic Cliffs in the Carina Nebula", "NASA, ESA, CSA, STScI")],
  [/\bgalax(y|ies)\b/i, p("galaxies", "GSFC_20171208_Archive_e001061", "Distant galaxies in the Hubble Ultra Deep Field", "NASA, ESA")],
];

/** The headline decides first, so a passing mention in the summary never beats the subject. */
export function photoFor(title: string, body = ""): FilePhoto | null {
  for (const text of [title, body]) for (const [re, photo] of RULES) if (re.test(text)) return photo;
  return null;
}
