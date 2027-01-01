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
  { key: "vostok", world: "antarctica", title: "The lake under the ice", when: "Found 1993, reached 2012", kind: "documented",
    record: "Radar showed a lake about 240 by 50 kilometers under more than 3 kilometers of ice at Vostok. It has been closed off for at least 15 million years, and its water is about 3 degrees below zero. Russian drillers reached it in 2012. DNA from thousands of kinds of life was reported in ice that froze from the lake.",
    claim: "Some say the drillers found something alive and were told to keep quiet. No record shows that. How much of the DNA came up with the drill is still argued about. In the game the lake is much closer to the top than it really is.",
    read: { label: "Exoplanets and life on Alienbook", href: "/atlas/t/exoplanets" }, source: { label: "Live Science, Lake Vostok", url: "https://www.livescience.com/planet-earth/antarctica/lake-vostok-the-15-million-year-old-lake-buried-miles-beneath-antarcticas-ice" } },
  { key: "craft", world: "antarctica", title: "The craft in the ice", when: "A story, not a find", kind: "hypothesis",
    record: "No craft has ever been found under the ice of Antarctica, and there is no photo, sample or document of one that could be checked. We built this one for the game, from the way people describe it.",
    claim: "Since the 1940s people have told of a secret base, a way into the Earth, or a ship older than people, all under this ice. The stories grew out of real trips here in 1939 and 1947. Historians who went through the records found no base.",
    read: { label: "The archive on Alienbook", href: "/atlas/archive" }, source: { label: "Summerhayes and Beeching, Polar Record, 2007", url: "https://www.cambridge.org/core/journals/polar-record/article/hitlers-antarctic-base-the-myth-and-the-reality/56465FFEA98E416F559C7F02AB20CE19" } },
  { key: "anita", world: "antarctica", title: "Signals from below", when: "2016 to 2018", kind: "documented",
    record: "ANITA, a set of radio antennas under a balloon, picked up a few pulses that seemed to come up through the ice from about 30 degrees below the horizon. Known particles should not make it through that much rock. A search by the Pierre Auger Observatory, published in 2025, found nothing that matches.",
    claim: "Online it became a message from under the ice, or proof of a second universe. The scientists say neither. They still do not know what the pulses were, and a better balloon called PUEO is meant to find out.",
    read: { label: "Technosignatures and SETI on Alienbook", href: "/atlas/t/technosignatures" }, source: { label: "Penn State, strange radio pulses", url: "https://www.psu.edu/news/research/story/strange-radio-pulses-detected-coming-ice-antarctica" } },
  { key: "highjump", world: "antarctica", title: "Operation Highjump", when: "1946 to 1947", kind: "documented",
    record: "The US Navy sent 4,700 men, 13 ships and 33 aircraft to train in the cold and to map the coast from the air. Four men died, three of them in the crash of a flying boat. It ended in late February 1947, when winter came early.",
    claim: "The story goes that they fought flying discs and ran. The losses were a plane crash and an accident with cargo. In March 1947 Admiral Byrd warned of enemy planes that could come over the poles. Later retellings turned those planes into saucers.",
    read: { label: "Project Blue Book on Alienbook", href: "/atlas/t/project-blue-book" }, source: wiki("Operation Highjump", "Operation_Highjump") },
  { key: "base", world: "antarctica", title: "The base nobody found", when: "1939", kind: "hypothesis",
    record: "A German ship spent a few weeks on the coast of Dronning Maud Land in January and February 1939, and its planes took pictures from the air. Two researchers checked the records in 2007: nobody stayed, and no base was built.",
    claim: "Books and films tell of a hidden base with flying discs inside a mountain. No plan, supply list, wreck or witness has backed it up.",
    read: { label: "The archive on Alienbook", href: "/atlas/archive" }, source: { label: "Summerhayes and Beeching, Polar Record, 2007", url: "https://www.cambridge.org/core/journals/polar-record/article/hitlers-antarctic-base-the-myth-and-the-reality/56465FFEA98E416F559C7F02AB20CE19" } },
  { key: "deception", world: "antarctica", title: "The light over Deception Island", when: "July 3, 1965", kind: "testimony",
    record: "People at the Argentine, Chilean and British stations reported a light in the sky. On July 7 the Argentine Navy told the press of a solid object, red and green, seen for 15 to 20 minutes. A second report the next day said it looked like a bright star.",
    claim: "To many it is one of the best cases of the south: three countries, trained people and an official statement. The commander of the Argentine station said years later that they saw distant lights, most of them stars.",
    read: { label: "UAP around the world on Alienbook", href: "/atlas/t/international" }, source: { label: "Los Andes, Mendoza", url: "https://www.losandes.com.ar/sociedad/ovnis-la-antartida-hace-60-anos-los-gobiernos-argentina-y-chile-afirmaron-haber-avistado-platos-voladores-n5952600" } },
  { key: "peak", world: "antarctica", title: "The pyramid mountain", when: "In the news since 2016", kind: "documented",
    record: "A mountain of about 1,265 meters in the Ellsworth Mountains has four steep sides, like a pyramid. Geologists say ice did it: water freezes in the cracks, breaks the rock, and after hundreds of millions of years a sharp peak is left.",
    claim: "Pictures of it went round the world as a pyramid built by somebody before the ice. Nobody has found a cut stone there. It can be seen from a research base close by.",
    read: { label: "Ancient astronomy on Alienbook", href: "/atlas/t/archaeoastronomy" }, source: { label: "Live Science, the pyramid mountain", url: "https://www.livescience.com/57009-antarctica-pyramid-mountain-explained.html" } },
  { key: "falls", world: "antarctica", title: "Blood Falls", when: "Explained with radar", kind: "documented",
    record: "Red water runs out of Taylor Glacier in the Dry Valleys. It is very salty water, full of iron, from a lake and rivers under the glacier. In the air the iron turns red, as it does in rust. Radar showed the way it takes through the ice.",
    claim: "It was first put down to red algae. People still share it as a bleeding glacier, or as a sign that something down there is alive.",
    read: { label: "Exoplanets and life on Alienbook", href: "/atlas/t/exoplanets" }, source: { label: "National Geographic, Blood Falls", url: "https://www.nationalgeographic.com/science/article/blood-falls-antarctica-explained" } },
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
