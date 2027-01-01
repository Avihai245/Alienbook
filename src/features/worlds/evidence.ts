// The evidence you can walk up to. Each piece says what is on record and what is only claimed, and opens the page about it on Alienbook.
import type { Ledger } from "@/features/atlas/types";
import type { WorldKey } from "./data";

export type Exhibit = {
  key: string; world: WorldKey; title: string; when: string; kind: Ledger;
  /** What is documented, and what people say beyond that. */ record: string; claim: string;
  /** Our page about it, and where the facts come from. */ read: { label: string; href: string }; source: { label: string; url: string };
};
const egypt = { label: "Ancient Egypt on Alienbook", href: "/atlas/t/egypt" }, roswell = { label: "Roswell on Alienbook", href: "/atlas/t/roswell" };
const wiki = (label: string, page: string) => ({ label: `Wikipedia, ${label}`, url: `https://en.wikipedia.org/wiki/${page}` });

export const EXHIBITS: Exhibit[] = [
  { key: "khufu", world: "giza", title: "The Great Pyramid", when: "About 2600 BC", kind: "documented",
    record: "Built for King Khufu from about 2.3 million blocks. Each side is about 230 meters long, and the sides point north, south, east and west to within a tenth of a degree. It stood 146.6 meters high and is 138.5 meters now.",
    claim: "Many say people could not have built it, and that somebody helped. No tool, text or trace of a visitor has been found here. The marks of the work gangs have.",
    read: egypt, source: wiki("Great Pyramid of Giza", "Great_Pyramid_of_Giza") },
  { key: "chamber", world: "giza", title: "The King's Chamber", when: "About 2600 BC", kind: "documented",
    record: "A room of red granite, 10.5 by 5.2 meters, with a flat ceiling 5.8 meters up. The box is cut from one block of granite. It was found broken open, with no lid and nothing inside. Above the ceiling, work gangs left their names and Khufu's in red paint.",
    claim: "Because the box was empty, some say this was never a tomb but a machine or a power plant. Nothing found in the pyramid shows that.",
    read: egypt, source: wiki("Great Pyramid of Giza", "Great_Pyramid_of_Giza") },
  { key: "void", world: "giza", title: "The space nobody has entered", when: "2017 and 2023", kind: "documented",
    record: "Particles from space pass through stone, and through empty space more easily. Counting them, the ScanPyramids team found a void at least 30 meters long above the Grand Gallery in 2017. In 2023 they published a corridor behind the north face.",
    claim: "Nobody knows what the big void is for. A hidden chamber, a store of lost knowledge and a gap left by the builders have all been suggested. No one has been inside.",
    read: egypt, source: wiki("ScanPyramids", "ScanPyramids") },
  { key: "sphinx", world: "giza", title: "The Great Sphinx", when: "About 2600 to 2500 BC", kind: "documented",
    record: "Cut from the bedrock, 73 meters long and 20 meters high. Most Egyptologists credit King Khafre, whose causeway runs beside it. No writing from his own time says so. Around 1400 BC Thutmose IV cleared the sand from its paws and put up a stone about his dream.",
    claim: "Robert Schoch and others say rain wore the walls around it, so it must be thousands of years older. Most scholars reject that. Edgar Cayce said a Hall of Records would be found under it in 1998. It was not.",
    read: egypt, source: wiki("Great Sphinx of Giza", "Great_Sphinx_of_Giza") },
  { key: "merer", world: "giza", title: "The diary of Merer", when: "About 2570 BC", kind: "documented",
    record: "A logbook on papyrus, found in 2013 at Wadi al-Jarf on the Red Sea. Merer led a boat crew. He wrote down how they shipped white limestone from the quarries at Tura to Giza, in Khufu's last years. Parts of it are on show in Cairo.",
    claim: "It does not say what the stone was for. Pierre Tallet, who found it, thinks it was the outer casing of the Great Pyramid. This copy is drawn, not photographed.",
    read: egypt, source: wiki("Diary of Merer", "Diary_of_Merer") },
  { key: "abydos", world: "giza", title: "The helicopter of Abydos", when: "About 1290 BC", kind: "hypothesis",
    record: "A beam in the temple of Seti I. His titles were cut first. Ramesses II filled them with plaster and cut his own on top. The plaster fell out, and both sets of signs now show at once.",
    claim: "Together they look like a helicopter and other flying machines, and many books say that is what they are. Every line in them belongs to one of the two known sets of titles. This copy is drawn, not photographed.",
    read: egypt, source: wiki("Helicopter hieroglyphs", "Helicopter_hieroglyphs") },
  { key: "dendera", world: "giza", title: "The light of Dendera", when: "The temple of Hathor", kind: "hypothesis",
    record: "Reliefs from the temple at Dendera. Egyptologists read them as the god Harsomtus, a snake, inside a long oval shape. The text around them tells part of the story of creation.",
    claim: "To modern eyes it can look like a huge light bulb with a glowing wire, and some say the Egyptians had electric light. No wire, glass or power source has been found. This copy is drawn, not photographed.",
    read: egypt, source: wiki("Dendera light", "Dendera_light") },
  { key: "orion", world: "giza", title: "Three pyramids, three stars", when: "The Orion Mystery, 1994", kind: "hypothesis",
    record: "Menkaure's pyramid is the smallest of the three and stands a little out of line. Egyptians linked Orion with the god Osiris, and narrow shafts in the Great Pyramid point roughly at Orion's Belt and Sirius as they stood around 2500 BC.",
    claim: "Robert Bauval argued that the three pyramids copy the three stars of Orion's Belt. Egyptologists answer that three kings built them over decades, and that the fit is only approximate.",
    read: { label: "The Orion file on Alienbook", href: "/atlas/orion" }, source: { label: "Robert Bauval, The Orion Mystery, 1994", url: "https://en.wikipedia.org/wiki/Orion_correlation_theory" } },

  { key: "debris", world: "roswell", title: "What was on the ranch", when: "June 1947", kind: "testimony",
    record: "Mac Brazel found tinfoil, rubber, tape and thin wooden sticks across several acres near Corona. He told the newspaper so himself in July. Reports from 1947 say nothing about bodies.",
    claim: "Decades later, witnesses remembered metal that unfolded itself and beams with strange signs. None of that material has been shown to anyone who could test it.",
    read: roswell, source: wiki("Roswell incident", "Roswell_incident") },
  { key: "release", world: "roswell", title: "The day the Army said it", when: "8 July 1947", kind: "documented",
    record: "The base at Roswell told the press it had a flying disc: 'The flying object landed on a ranch near Roswell sometime last week.' Soon after, General Ramey showed reporters the pieces and called it a weather balloon.",
    claim: "Why would trained men take a balloon for a disc? For many people the first story is the true one, and the second is the cover. This front page is redrawn.",
    read: { label: "The day in our timeline", href: "/atlas/timeline/1947-07-08-roswell-army-air-field-announces-a-flying-disc" }, source: wiki("Roswell incident", "Roswell_incident") },
  { key: "mogul", world: "roswell", title: "Project Mogul", when: "June 1947", kind: "documented",
    record: "Long trains of balloons with radar targets of foil and sticks, made to listen for Soviet bomb tests. It was secret. One was launched on 4 June 1947 and lost 17 miles from Brazel's ranch. In 1994 the Air Force said this was the debris, and that the weather balloon story had been a cover.",
    claim: "Critics say the dates and the flight path do not fit, and that a balloon would not need such secrecy. Both sides agree on one thing: in 1947 the public was not told everything.",
    read: roswell, source: { label: "US Air Force report on Roswell", url: "https://www.nsa.gov/news-features/declassified-documents/ufo/assets/files/report_af_roswell.pdf" } },
  { key: "bodies", world: "roswell", title: "Bodies on a film", when: "1995", kind: "documented",
    record: "In 1995 Ray Santilli released a film of an alien autopsy and said it was from 1947. In 2006 he admitted it was made in London. In 1997 the Air Force said stories of bodies mixed up later accidents and test dummies dropped by parachute.",
    claim: "Glenn Dennis, who worked at the funeral home, said in 1989 that a nurse told him about small bodies. The nurse was never found. Some people still believe him.",
    read: roswell, source: wiki("Roswell incident", "Roswell_incident") },
  { key: "twelve", world: "roswell", title: "The Majestic 12 papers", when: "December 1984", kind: "hypothesis",
    record: "Film of secret papers arrived in the mail with no sender. They describe twelve men chosen to run the Roswell secret. The papers have been discredited as fakes.",
    claim: "Some researchers still defend them, or say real facts were mixed in on purpose. No original has ever turned up in an archive.",
    read: roswell, source: wiki("Majestic 12", "Majestic_12") },

  { key: "groom", world: "earth", title: "Area 51", when: "1955 until today", kind: "documented",
    record: "The CIA set up the test site at Groom Lake in April 1955 for the U-2 spy plane, and the A-12 followed. In 2013 it released a history that names the place and the work done there. High, silver and secret, those planes explain some sightings of the time.",
    claim: "Many believe that wreckage from Roswell was brought here. No document that has been released says so.",
    read: { label: "Pentagon UAP files on Alienbook", href: "/atlas/t/pentagon-ufo-files" }, source: { label: "National Security Archive, The Area 51 File", url: "https://nsarchive.gwu.edu/briefing-book/intelligence/2013-10-29/area-51-file-secret-aircraft-soviet-migs" } },
  { key: "lazar", world: "earth", title: "The man from S-4", when: "1989", kind: "testimony",
    record: "Bob Lazar said that he had worked at a site called S-4, in the mountains near Groom Lake. His story made Area 51 famous around the world.",
    claim: "He says he was hired to work on alien craft. There is no public proof of the site or of his work there. The craft and the star map in this hangar are ours, for the game.",
    read: { label: "The archive on Alienbook", href: "/atlas/archive" }, source: wiki("Area 51", "Area_51") },

  { key: "face", world: "mars", title: "The Face on Mars", when: "25 July 1976", kind: "documented",
    record: "Viking 1 took a picture of a hill in the region called Cydonia. With the sun low, it looked like a face. NASA called it a trick of light and shadow, and sharper pictures from later probes show a worn hill about two kilometers long.",
    claim: "Richard Hoagland and others said it was built, and that pyramids stand next to it. Walk around this one, a small model, and watch the face come and go.",
    read: { label: "The search for others on Alienbook", href: "/atlas/t/technosignatures" }, source: { label: "NASA, The Face on Mars", url: "https://science.nasa.gov/resource/the-face-on-mars/" } },
];
export const exhibitsOf = (w: WorldKey) => EXHIBITS.filter((e) => e.world === w);
export const seenKey = (e: Exhibit) => `evidence/${e.key}`;
/** The address a post about a piece carries: our page on the case, and which piece it was. */
export const talkLink = (e: Exhibit) => `https://alienbook.io${e.read.href}?every-world=${e.key}`;
export const EVIDENCE_PAY = { one: 200, all: 2500 };
/** How each kind of claim is named on the site. */
export const KIND: Record<Ledger, string> = { documented: "Documented", testimony: "Testimony", tradition: "Tradition", channelled: "Channelled", hypothesis: "Hypothesis" };
