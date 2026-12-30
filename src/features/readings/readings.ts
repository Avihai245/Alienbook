// The Reading Room: photographs of old documents, tablets and signals, read line by line. Each entry says who read it
// (scholars, an AI working from the photograph, or nobody yet), what the text says, what is still unknown, and where
// the photograph comes from. Nothing here is called a decipherment unless scholars accept it.
import type { Ledger } from "@/features/atlas/types";

/** scholars: the accepted translation. both: scholars already knew the text, and an AI read it again from this
 *  photograph. open: nobody can read it. There is no "new translation" kind: such a reading needs an expert first. */
export type ReadBy = "scholars" | "both" | "open";
export const READ_BY: Record<ReadBy, { label: string; hint: string; tone: string }> = {
  scholars: { label: "Read by scholars", hint: "This follows the accepted scholarly reading. The wording here is ours.", tone: "border-sky-500/40 text-sky-600 dark:text-sky-400" },
  both: { label: "Read again by AI", hint: "Scholars already knew this text. An AI read it again from this photograph, and no expert has checked its version.", tone: "border-ab-accent/50 text-ab-ink" },
  open: { label: "Still unread", hint: "Nobody has a reading that other experts accept. That includes AI.", tone: "border-amber-500/50 text-amber-600 dark:text-amber-400" },
};

/** One passage: the original words, our English, and where it sits in the photograph (percent of width and height). */
export type Line = { src?: string; en: string; note?: string; box?: [x: number, y: number, w: number, h: number] };
export type Check = { title: string; intro: string; cols: string[]; rows: string[][]; bad?: number[]; note: string };
export type Photo = { src: string; w: number; h: number; alt: string; credit: string; licence: string; licenceUrl?: string; page: string };
export type Reading = {
  id: string; title: string; year: string; sort: number; place: string; held: string; language: string; lang?: string;
  readBy: ReadBy; ledger: Ledger; photo: Photo; lede: string; lines?: Line[]; check?: Check; story: string[];
  explain?: string; unknown: string[]; question: string; sources: { label: string; url: string }[];
  /** The Guide who keeps this entry (a handle from the Guide desk). */
  keeper: string; links?: { label: string; href: string }[];
};

const commons = (f: string) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(f.replace(/ /g, "_"))}`;
const PD = "Public domain";

// Plimpton 322, columns 2 and 3 as they stand on the clay, in base 60 (each inner list is one number).
const PLIMPTON: [number[], number[]][] = [
  [[1, 59], [2, 49]], [[56, 7], [3, 12, 1]], [[1, 16, 41], [1, 50, 49]], [[3, 31, 49], [5, 9, 1]], [[1, 5], [1, 37]],
  [[5, 19], [8, 1]], [[38, 11], [59, 1]], [[13, 19], [20, 49]], [[9, 1], [12, 49]], [[1, 22, 41], [2, 16, 1]],
  [[45], [1, 15]], [[27, 59], [48, 49]], [[7, 12, 1], [4, 49]], [[29, 31], [53, 49]], [[56], [53]],
];
export const base60 = (d: number[]) => d.reduce((n, x) => n * 60 + x, 0);
/** The third side when s and d belong to a right triangle with whole-number sides, or null. */
export function thirdSide(s: number, d: number): number | null {
  const q = d * d - s * s, r = Math.round(Math.sqrt(q));
  return q > 0 && r * r === q ? r : null;
}
const num = (n: number) => n.toLocaleString("en-US");
const b60 = (x: number[]) => (x.length > 1 ? `${x.join(" ")} = ${num(base60(x))}` : String(x[0]));
const plimptonRows = PLIMPTON.map(([a, b], i) => {
  const s = base60(a), d = base60(b), l = thirdSide(s, d);
  return [String(i + 1), b60(a), b60(b), l ? num(l) : "does not fit"];
});

// Pioneer plaque: the binary marks beside each planet, as they appear in the photograph, in tenths of Mercury's distance.
const PLANETS: [string, string, number][] = [
  ["Mercury", "I-I-", 0.387], ["Venus", "I--II", 0.723], ["Earth", "II-I-", 1], ["Mars", "I--III", 1.524], ["Jupiter", "I----II-", 5.203],
  ["Saturn", "IIII-III", 9.537], ["Uranus", "IIII-IIII", 19.19], ["Neptune", "II----II--", 30.07], ["Pluto", "IIIIIIII--", 39.48],
];
export const fromMarks = (m: string) => parseInt(m.replace(/I/g, "1").replace(/-/g, "0"), 2);
const planetRows = PLANETS.map(([n, m, au]) => [n, m, String(fromMarks(m)), String(Math.round((au / 0.387) * 10))]);

/** Days in one Venus cycle according to the Antikythera cover: 289 cycles in 462 years of 365.2422 days. */
export const GREEK_VENUS = (462 * 365.2422) / 289;

export const READINGS: Reading[] = [
  {
    id: "nuremberg-1561", title: "The sky battle over Nuremberg", year: "1561", sort: 1561, place: "Nuremberg", held: "Zentralbibliothek Zürich", language: "Early New High German", lang: "de",
    readBy: "both", ledger: "tradition", keeper: "belt_star",
    photo: { src: "/readings/nuremberg-1561.jpg", w: 800, h: 900, alt: "Coloured woodcut of a sun with a face, surrounded by balls, crosses and tubes above the city of Nuremberg, with two columns of printed German below", credit: "Hanns Glaser, 1561. Zentralbibliothek Zürich", licence: PD, page: "https://doi.org/10.7891/e-manuscripta-91896" },
    lede: "A printer in Nuremberg published a picture of balls, crosses and tubes fighting around the rising Sun. Under the picture he told the whole story. Here is what his page says.",
    lines: [
      { box: [1.5, 66, 48, 9], src: "Anno M. D. LXI. An dem XIIII. tag Aprillis zu morgens zwischen Aim gehn tag vnd dem garauß / das ist zu morgens zwischen 4 vnd 5 auff der kleinen vhr / ist ein sehr erschröcklich gesicht an der Sonn wie sie im auffgang gewesen erschinnen / vnd zu Nürmberg in der Stat vnd vor dem thor vnd auff dem Land von vielen mans vnd weybs personen gesehen worden.",
        en: "In the year 1561, on the 14th of April, in the morning between first light and full day, that is between 4 and 5 by the small clock, a very frightful sight appeared on the Sun as it was rising. It was seen in Nuremberg, in the city, outside the gate and in the country, by many men and women.", note: "“Aim gehn tag” is an uncertain reading. The sense of early light comes from the clock times that follow." },
      { box: [1.5, 74, 48, 5], src: "Erstlich ist die Sonn mit zweyen blut farben halb runden strichen / gleichförmig wann der Monn im abnemen / mitten durch die Sonne erschinnen vnd gesehen worden / vnd inn der Sonne / oben / vnten / Vnd auff beden seytten blut farbe / vnd eines theyls blöbliche oder Eysen farbe auch schwartz farb runde Kugel gestanden.",
        en: "First the Sun was seen with two blood-red, half-round strokes through its middle, like the waning Moon. In the Sun, above it, below it and on both sides stood round balls, blood-red, some bluish or iron-coloured, and some black." },
      { box: [1.5, 77.6, 48, 4.7], src: "Desselben gleichen auff bayden seytten vnd ringscheyben vmb die Sonne herumb / sein solche blut rote / vnd der andern kugel in anzal viel / etwo drey inn die lenge / vnter weylen vier inn einem Quatrangel / auch etliche ainzig gestanden.",
        en: "On both sides too, and in rings around the Sun, there were many such red and other balls, about three in a row, sometimes four in a square, and some alone." },
      { box: [1.5, 81.3, 48, 4.7], src: "Vnd zwischen solchen Kugeln sein auch etliche blutfarbe Creutz gesehen / vnd zwischen solchen Creutzen vnd Kugeln sein blutfarbe streyme hinden dick / Vnd vorn hinauß / etwas geschmeydiger alls hocken rhor / Allenthalben mit ein vermischt gewesen.",
        en: "Between the balls some blood-red crosses were seen, and between the crosses and balls blood-red streaks, thick behind and thinner towards the front, like reeds, all mixed together.", note: "“Hocken rhor” is uncertain. Reeds fits the shape he describes." },
      { box: [1.5, 85.2, 48, 3.8], src: "sampt vnter andern zweyen grossen rorn / eines zur rechten / vnd das ander zur lincken handt stehent / in welchen kleinen vnd grossen Rorn / zu dreyen / auch vier vnd mehr kugel gewesen.",
        en: "Among them were two great tubes, one on the right and one on the left, and in the small and great tubes were three, four and more balls." },
      { box: [1.5, 88, 48, 4.4], src: "Dieses alles hat mit einander anfahen zu streyten / sein die kugel so erstlich in der Sonn gewesen / herauß auff die / so zu beyden seytten gestanden / gefarn / so sein die so heraussen gewesen sampt den kugeln auß den klein vnd grossen Rorn / inn die Sonne hinein gefarn /",
        en: "All of these began to fight each other. The balls that had been in the Sun flew out to those standing on both sides, and those outside, with the balls from the small and great tubes, flew into the Sun." },
      { box: [51, 65.5, 47, 7.8], src: "zu dem haben die Roreben so sehr alls die kugel vnter einander gefarn / vnd hefftig alles miteinander gestritten vnd gefochten / bey einer guten stundt / Vnd wie der Streyt das ein weyl inn die Sonne hinein / vnd widerumb herauß am hefftigsten hin vnd her gefaren / sich dermassen miteinander abgematt / Ist es alles wie obuerzeychnet von der Sonnen / vom Hymel herab auff die erden gleich alls ob es alles Brennet gefallen / vnd mit einem grossen dampff herunten auff der Erden allgemach vergangen.",
        en: "The tubes flew among each other as much as the balls did, and everything fought hard for a good hour. When the battle had raged into the Sun and out again and all were worn out, everything fell from the Sun, from the sky down to the earth, as if it were all burning, and slowly faded on the ground in great smoke." },
      { box: [51, 72.6, 47, 4.4], src: "Nach solchem allen ist auch gleichförmig einem schwartzen Speer / der schafft vom auffgang / Vnd die spitzen zum Nidergang inn grosser dick vnd leng gesehen worden.",
        en: "After all this something like a black spear was seen, very thick and long, its shaft towards the east and its point towards the west." },
      { box: [51, 75.2, 47, 3], src: "Was aber solche zeychen bedeuten / ist Gott allein wissent /", en: "But what such signs mean, God alone knows." },
      { box: [51, 76.6, 47, 12.6], src: "so sein wir leyder so vndanckbar / das wir solche hohe zeychen vnd Wunderwerck Gottes verachten / Auch spötlich dauon reden / vnd inn windt schlagen / […] Damit wir alls seine kinder hie zeytlich / vnd dort ewig leben mögen / darzu vns Gott allen wölle helffen / Amen.",
        en: "Sadly we are so ungrateful that we despise these high signs and wonders of God, mock them and throw them to the wind. […] So that we, as his children, may live here in time and there for ever. May God help us all to it. Amen.", note: "Part of the sermon is left out here, marked […]. It asks readers to change their lives and pray that God turns his anger away." },
      { box: [57, 89.3, 33, 2], src: "Bey Hanns Glaser Brieffmaler / zu Nürmberg.", en: "By Hanns Glaser, letter-painter at Nuremberg." },
    ],
    story: ["Broadsheets like this were the social feed of the 1500s: one page, one strong picture and a story that asks something of you. Glaser sold his with a clear message, that signs in the sky are a warning to live better.",
      "The words matter as much as the picture. Glaser never says ships or people. He says balls, crosses, tubes, streaks and a black spear, and he says that he does not know what they mean."],
    explain: "The most common explanation is a sundog, light bent by ice crystals around a low Sun, retold through the war and religion of its time. The page does not match every detail of one, and some researchers read it as moral storytelling more than a report.",
    unknown: ["Whether Glaser saw it himself. The page does not say.", "Whether any second, independent account of that morning exists.", "What the black spear was."],
    question: "Glaser saw a warning. We see a mystery. What would someone in 2500 think our strangest videos were?",
    sources: [{ label: "Zentralbibliothek Zürich, the original sheet", url: "https://doi.org/10.7891/e-manuscripta-91896" }, { label: "1561 celestial phenomenon over Nuremberg: earlier translation and views", url: "https://en.wikipedia.org/wiki/1561_celestial_phenomenon_over_Nuremberg" }],
    links: [{ label: "This morning on the timeline", href: "timeline:1561-04-14" }],
  },
  {
    id: "roswell-1947", title: "The front page that started Roswell", year: "8 July 1947", sort: 1947, place: "Roswell, New Mexico", held: "Roswell Daily Record", language: "English", lang: "en",
    readBy: "both", ledger: "documented", keeper: "orion_echo",
    photo: { src: "/readings/roswell-1947.jpg", w: 780, h: 556, alt: "Front page of the Roswell Daily Record with the headline RAAF Captures Flying Saucer On Ranch in Roswell Region", credit: "Roswell Daily Record, 8 July 1947", licence: PD, page: commons("RoswellDailyRecordJuly8,1947.jpg") },
    lede: "Everyone knows the headline. Few people have read the column under it. This is the column, as far as the scan lets us read it.",
    lines: [
      { box: [37, 17, 61, 14], src: "RAAF Captures Flying Saucer On Ranch in Roswell Region", en: "The headline. RAAF is Roswell Army Air Field." },
      { box: [61.5, 32.4, 12.8, 17.2], src: "No Details of Flying Disk Are Revealed. Roswell Hardware Man and Wife Report Disk Seen", en: "The heading over the story. In one page the paper uses both “saucer” and “disk”." },
      { box: [61.5, 49.6, 12.8, 6.4], src: "The intelligence office of the 509th Bombardment group at Roswell Army Air Field announced at noon today, that the field has come into possession of a flying saucer.", en: "The claim comes from the Army itself, on the record, at noon." },
      { box: [61.5, 55.8, 12.8, 9], src: "According to information released by the department, over authority of Maj. J. A. Marcel, intelligence officer, the disk was recovered on a ranch in the Roswell vicinity, after an unidentified rancher had notified Sheriff Geo. Wilcox, here, that he had found the instrument on his premises.", en: "The paper names the officer and the sheriff. It calls the object an “instrument”." },
      { box: [61.5, 68.3, 12.8, 4.1], src: "After the intelligence office here had inspected the instrument it was flown to “higher headquarters.”", en: "The object leaves Roswell, and the story leaves the paper's reach." },
      { box: [61.5, 72.1, 12.8, 4.2], src: "The intelligence office stated that no details of the saucer's construction or its appearance had been revealed.", en: "The first official “no details”." },
      { box: [61.5, 76.1, 12.8, 12], src: "Mr. and Mrs. Dan Wilmot apparently were the only persons in Roswell who have seen what they thought was a flying disk. They were sitting on their porch at 105 South Penn. last Wednesday night at about ten minutes before ten o'clock when a large glowing object zoomed out of the sky from the southeast, going in a northwesterly direction at a high rate of speed.", en: "A second story sits inside the first: a couple on their porch, days earlier.", note: "The street number is blurred in this scan." },
    ],
    story: ["The next day the Army said it was a weather balloon. The story went quiet for about thirty years, until Marcel and others spoke again in the late 1970s."],
    explain: "In 1994 the US Air Force reported that the debris most likely came from Project Mogul, a secret programme that flew balloon trains to listen for Soviet nuclear tests. Many witnesses and researchers still dispute that.",
    unknown: ["Why the field announced a “flying saucer” before anyone above it had looked.", "Which balloon flight, if any, fell on the ranch."],
    question: "If you were the editor at noon that day, would you have printed it?",
    sources: [{ label: "US Air Force: The Roswell Report", url: "https://www.af.mil/The-Roswell-Report/" }, { label: "Report of Air Force Research Regarding the “Roswell Incident” (PDF)", url: "https://www.nsa.gov/news-features/declassified-documents/ufo/assets/files/report_af_roswell.pdf" }],
    links: [{ label: "Everything on Roswell", href: "/atlas/t/roswell" }, { label: "The day on the timeline", href: "timeline:1947-07-08" }],
  },
  {
    id: "wow-1977", title: "The signal somebody circled in red", year: "15 August 1977", sort: 1977, place: "Big Ear radio telescope, Ohio", held: "Ohio SETI archive", language: "Signal strengths, one character per reading",
    readBy: "scholars", ledger: "documented", keeper: "vega_light",
    photo: { src: "/readings/wow-1977.jpg", w: 1024, h: 578, alt: "Computer printout of numbers with the column 6EQUJ5 circled in red and Wow! written beside it", credit: "Big Ear Radio Observatory and North American AstroPhysical Observatory (NAAPO)", licence: PD, page: commons("Wow signal.jpg") },
    lede: "Astronomer Jerry Ehman was reading columns of numbers when one of them jumped. He circled it and wrote one word. The code beside it is easier to read than it looks.",
    lines: [
      { box: [43.5, 22, 5, 39], src: "6 E Q U J 5", en: "One column, read downwards. Each character is how strong the signal was at that moment. Digits go up to 9, then letters carry on: A is 10, B is 11, and so on." },
      { box: [43.5, 41, 5, 7], src: "U", en: "The peak. U stands for 30, about thirty times the background noise. Most of the sheet is 1, 2 and 3." },
      { box: [4, 25, 28, 42], src: "Wow!", en: "Ehman's pen. This is the only message on the page written by a person." },
    ],
    check: { title: "Decode it yourself", intro: "Turn each character into its number and the shape appears: up, peak, down. A fixed telescope gives that shape when the turning Earth sweeps it past a point in the sky.",
      cols: ["Character", "Strength"], rows: [..."6EQUJ5"].map((c) => [c, String(parseInt(c, 36))]), note: "The letters are readings, not a message. They do not spell anything." },
    story: ["The signal sat close to 1420 MHz, the natural frequency of hydrogen. That is the frequency many scientists would choose for a greeting, because every astronomer anywhere would know it. We carved the same hydrogen line on the Pioneer plaque five years earlier.",
      "In 2025 a team led by Abel Méndez went back to the archive and measured it again. They found a stronger peak than thought, above 250 Jy, and a frequency of 1420.726 MHz."],
    explain: "The 2025 study favours a natural source, such as a small cold cloud of hydrogen that briefly brightened. It finds radio interference unlikely.",
    unknown: ["What sent it. No explanation is confirmed.", "Why it was never heard again, despite many searches."],
    question: "If it happened once and never again, what would count as an answer?",
    sources: [{ label: "Méndez et al. 2025, Arecibo Wow! II", url: "https://arxiv.org/abs/2508.10657v1" }, { label: "Planetary Habitability Laboratory: what is the Wow! signal?", url: "https://phl.upr.edu/wow/faq" }],
    links: [{ label: "The search for signals", href: "/atlas/t/technosignatures" }],
  },
  {
    id: "voynich", title: "The book nobody can read", year: "about 1404 to 1438", sort: 1420, place: "Central or southern Europe, exact place unknown", held: "Beinecke Library, Yale University (MS 408)", language: "Unknown script, unknown language",
    readBy: "open", ledger: "documented", keeper: "halcyon_rift",
    photo: { src: "/readings/voynich.jpg", w: 1536, h: 783, alt: "Three open pages of the Voynich manuscript with painted plants and lines of unknown writing", credit: "Beinecke Rare Book & Manuscript Library, Yale University", licence: PD, page: commons("Voynich Manuscript (170).jpg") },
    lede: "About 240 pages of confident handwriting, painted plants and star charts. The parchment is real and about six hundred years old. Nobody has read one sentence of it.",
    lines: [
      { box: [12, 14, 25, 23], en: "Look at how even the lines are. There are almost no corrections, as if the writer was copying or knew exactly what to write." },
      { box: [17, 15, 21, 78], en: "The plants look like a herbal, a book of medicines. Most of them match no plant anyone can name with certainty." },
      { box: [43, 12, 25, 21], en: "Short words repeat with tiny changes, more often than in any European language we know. That is one of the strongest clues, and the strangest." },
    ],
    story: ["The book holds roughly 38,000 words. Its word counts follow the same curve that real languages follow. Its letters are far more predictable than letters in real languages. Any answer has to explain both.",
      "Codebreakers who broke wartime ciphers tried it and stopped. Since then people have announced Latin, Hebrew, Turkish and Italian solutions. None could be repeated by someone else."],
    explain: "The main ideas are a real language in an invented alphabet, a cipher, or text that only looks like language. AI can find patterns in it, but a pattern is not a translation. A real solution has to read a new page the same way it read the first one.",
    unknown: ["The language, the author and the place.", "Whether the text means anything at all."],
    question: "What do you see on these pages that the experts might have missed?",
    sources: [{ label: "Voynich manuscript: history, dating and claimed solutions", url: "https://en.wikipedia.org/wiki/Voynich_manuscript" }, { label: "Yet again the Voynich manuscript, Language Log", url: "https://languagelog.ldc.upenn.edu/nll/?p=65930" }],
  },
  {
    id: "antikythera", title: "The machine that knew the sky", year: "2nd or 1st century BC", sort: -100, place: "Shipwreck off Antikythera, Greece", held: "National Archaeological Museum, Athens", language: "Ancient Greek", lang: "el",
    readBy: "scholars", ledger: "documented", keeper: "rigel_weaver",
    photo: { src: "/readings/antikythera.jpg", w: 1036, h: 924, alt: "Corroded bronze fragment with a large four-spoked gear wheel", credit: "Marsyas", licence: "CC BY 2.5", licenceUrl: "https://creativecommons.org/licenses/by/2.5/", page: commons("NAMA Machine d'Anticythère 1.jpg") },
    lede: "Divers found a lump of bronze in 1901. Inside were gears, and on the gears and plates were thousands of tiny Greek letters: a user manual for the cosmos.",
    lines: [
      { box: [18, 8, 72, 72], en: "The main wheel. One turn stands for one year." },
      { src: "ΥΞΒ", en: "462. On the front cover, beside Venus. Venus repeats its pattern in the sky after 462 years.", note: "Letters served as numbers: Υ is 400, Ξ is 60, Β is 2. Read by X-ray, not visible in this photograph." },
      { src: "ΥΜΒ", en: "442. On the front cover, beside Saturn." },
    ],
    check: { title: "Three peoples, one planet, almost the same number", intro: "The Greek number gives a length for the full cycle of Venus, from morning star back to morning star. Maya scribes, with no contact with Greece, painted theirs in the Dresden Codex. Here are both beside the modern measurement.",
      cols: ["Who", "Days in one Venus cycle"], rows: [["Dresden Codex, Maya", "584, with corrections"], ["Antikythera cover, Greek", `${GREEK_VENUS.toFixed(2)} (462 years ÷ 289 cycles)`], ["Modern astronomy", "583.92"]],
      note: "They did not need a common teacher. They needed the same sky, and people patient enough to watch it for lifetimes." },
    story: ["Only about a third survives, in 82 pieces with 30 gears. X-ray scans let scholars read letters hidden inside the corrosion, and the numbers for Venus and Saturn were recognised in 2016.",
      "In 2021 a team at University College London used those two numbers to rebuild the whole front display on paper: Sun, Moon and planets as little spheres, turned by one handle."],
    unknown: ["Who built it, and whether there were others.", "Exactly how the planets were geared. The 2021 model is a proposal, not a replica."],
    question: "We nearly lost this one at sea. What else do you think was built and forgotten?",
    sources: [{ label: "Freeth et al. 2021, A Model of the Cosmos in the ancient Greek Antikythera Mechanism", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7955085" }, { label: "Aldana 2016, the Dresden Codex Venus Table (PDF)", url: "https://escholarship.org/content/qt6cr1s6jd/qt6cr1s6jd_noSplash_b0c8be70e767c931a4c92a0323fa1c06.pdf" }, { label: "The Front Cover Inscription, 2016 (PDF)", url: "https://archive.nyu.edu/bitstream/2451/71597/7/IAM%204%20anastasiou-et-al-2016-the-front-cover-inscription.pdf" }],
    links: [{ label: "Ancient astronomy", href: "/atlas/t/archaeoastronomy" }],
  },
  {
    id: "pioneer-plaque", title: "A letter to whoever finds it", year: "1972", sort: 1972, place: "Pioneer 10 and 11, now beyond the planets", held: "In space. This is NASA's copy", language: "Binary, geometry and hydrogen",
    readBy: "both", ledger: "documented", keeper: "arcturus_rex",
    photo: { src: "/readings/pioneer-plaque.jpg", w: 850, h: 1130, alt: "Part of the Pioneer plaque: two circles for hydrogen, a burst of lines for pulsars and a row of planets with a spacecraft leaving the third", credit: "NASA/Ames", licence: PD, page: "https://images.nasa.gov/details/ARC-1972-AC72-1338" },
    lede: "Here we are the ancient civilisation. Carl Sagan and Frank Drake had to write to a reader who shares no language with us. This is how the letter works.",
    lines: [
      { box: [30, 3, 37, 13], en: "Hydrogen, the most common atom in the universe, changing state. The small mark between the circles means 1. It gives the ruler for everything else: 21 centimetres, and 0.7 billionths of a second." },
      { box: [5, 8, 88, 82], en: "Our address. Each line points from the Sun to a pulsar, a star that ticks like a clock. The dashes give its rhythm in binary. Fourteen pulsars and one line to the centre of the galaxy." },
      { box: [6, 86, 93, 13], en: "The Sun and its planets. A small craft leaves the third one. That is us." },
      { box: [53, 90, 8, 6.5], src: "II-I-", en: "11010 in binary, which is 26. It stands beside Earth." },
    ],
    check: { title: "Does the letter tell the truth?", intro: "An AI read the marks beside each planet from the photograph and turned them into numbers. The last column is the real distance from the Sun, in tenths of Mercury's distance.",
      cols: ["Planet", "Marks", "Reads", "Real"], rows: planetRows, note: "The marks and the real distances agree to within about half a percent, or by rounding. Whoever finds it could check that we were careful." },
    story: ["Linda Salzman Sagan drew the artwork, which also shows a man and a woman. That part and the outer planets are outside this crop. The full plate is at the photo source.",
      "The two Voyager craft carry the same pulsar map on the cover of the Golden Record."],
    unknown: ["Whether anyone will ever read it.", "Whether an arrow means “this way” to someone whose ancestors never used one."],
    question: "One metal plate, no words. What would you add?",
    sources: [{ label: "The Planetary Society: science as a universal language", url: "https://www.planetary.org/articles/0120-the-pioneer-plaque-science-as-a-universal-language" }, { label: "NASA: Pioneer Odyssey", url: "https://www.nasa.gov/wp-content/uploads/static/history/SP-349/epilog.htm" }],
    links: [{ label: "The search for signals", href: "/atlas/t/technosignatures" }],
  },
  {
    id: "golden-record", title: "The record we threw into the dark", year: "1977", sort: 1977.5, place: "Voyager 1 and 2, in interstellar space", held: "In space", language: "Binary, geometry, and greetings in 55 languages",
    readBy: "scholars", ledger: "documented", keeper: "zephyr_lyra",
    photo: { src: "/guides/photos/voyager.jpg", w: 981, h: 552, alt: "The gold-plated Voyager record beside its engraved cover", credit: "NASA/JPL-Caltech", licence: PD, page: "https://images.nasa.gov/details/PIA14113" },
    lede: "Two copper discs, plated in gold, carry music, laughter, rain and hello in 55 languages. One of them is Akkadian, the language of the clay tablets in this room. It has been silent for about two thousand years, and it is now farther from home than any living one.",
    lines: [{ en: "Upper left of the cover: how to play it. The record turns once in 3.6 seconds, written in ticks of the hydrogen atom." }, { en: "Upper right: how to turn the grooves into pictures. The first picture is a circle, so the listener can check they got it right." }, { en: "Lower left: the same pulsar map as the Pioneer plaque. Lower right: the same hydrogen atom." }],
    story: ["Most messages tell a stranger what you think. This one tells them how to listen first."],
    unknown: ["Whether it will be found. It is a very small thing in a very large place."],
    question: "You may add one sound. Which one says human?",
    sources: [{ label: "NASA: the Golden Record cover explained", url: "https://science.nasa.gov/mission/voyager/golden-record-cover" }],
  },
  {
    id: "plimpton-322", title: "The tablet that did the maths", year: "about 1800 BC", sort: -1800, place: "Probably Larsa, southern Iraq", held: "Columbia University, New York", language: "Sumerian and Akkadian headings, numbers in base 60",
    readBy: "scholars", ledger: "documented", keeper: "crystal_arc",
    photo: { src: "/readings/plimpton-322.jpg", w: 1246, h: 863, alt: "Clay tablet with four ruled columns of cuneiform numbers and a broken left edge", credit: "Plimpton 322, Columbia University. Photographer unknown", licence: PD, page: commons("Plimpton 322.jpg") },
    lede: "Fifteen rows of numbers on a piece of clay the size of a phone. They are the sides of right triangles, written more than a thousand years before Pythagoras.",
    lines: [
      { box: [46.5, 18.5, 30, 6], src: "1 59   2 49", en: "Row 1: 119 and 169. Square them, subtract, and you get exactly 120 squared. A perfect right triangle." },
      { box: [46.5, 34, 30, 6.5], src: "3 31 49   5 9 1", en: "Row 4: 12,709 and 18,541. The missing side is 13,500. Nobody finds that by luck." },
    ],
    check: { title: "We checked the scribe's homework", intro: "The two middle columns, turned from base 60 into our numbers. If the row is a true right triangle, the third side comes out whole.",
      cols: ["Row", "Short side", "Diagonal", "Third side"], rows: plimptonRows, bad: plimptonRows.flatMap((r, i) => (r[3] === "does not fit" ? [i] : [])),
      note: "Eleven rows are perfect. Four hold a slip, and scholars can explain most of them. In row 13 the scribe wrote 161 already squared. An honest mistake, still visible after 3,800 years. The base 60 figures follow the published reading of the tablet." },
    story: ["Base 60 never left us. It is why your hour has 60 minutes and your circle 360 degrees."],
    explain: "Scholars agree on the numbers and argue about the purpose. Some see a table for studying number patterns, some a teacher's list of exercises, some an early kind of trigonometry.",
    unknown: ["What stood on the broken left edge.", "Whether it was for a classroom, a surveyor or pure curiosity."],
    question: "Who first showed you that maths could be beautiful?",
    sources: [{ label: "Plimpton 322: the full table and its readings", url: "https://en.wikipedia.org/wiki/Plimpton_322" }, { label: "Clark University: notes on Plimpton 322", url: "https://mathcs.clarku.edu/~djoyce/ma105/plimpnote.html" }],
    links: [{ label: "Sumer and Mesopotamia", href: "/atlas/t/sumer" }],
  },
  {
    id: "venus-tablet", title: "Twenty-one years of watching Venus", year: "17th century BC, copied in the 7th", sort: -1650, place: "Babylon, copied at Nineveh", held: "British Museum, London (K.160)", language: "Akkadian in cuneiform",
    readBy: "scholars", ledger: "documented", keeper: "nova_pleiades",
    photo: { src: "/readings/venus-tablet.jpg", w: 890, h: 1500, alt: "Tall clay tablet covered in small cuneiform writing", credit: "Fæ", licence: "CC BY-SA 3.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0/", page: commons("Venus Tablet of Ammisaduqa.jpg") },
    lede: "Someone in Babylon went outside, again and again, for twenty-one years, and wrote down the day Venus vanished and the day it came back. Others copied it for a thousand years.",
    lines: [{ box: [8, 43, 72, 8.5], en: "Each entry gives the month and day Venus was last seen, how long it stayed away, and the day it returned.", note: "The ruled lines across the clay keep one entry apart from the next." }, { en: "Then comes a forecast for the land: rain, harvests, war or peace between kings." }],
    story: ["It is one of the oldest long records of a planet that we have. It belongs to a series of about seventy tablets of sky omens, Enuma Anu Enlil.",
      "It also became a clock. Because the dates of Venus can be calculated backwards, scholars use the tablet to argue about when Babylon's kings really lived."],
    explain: "Two of the years hold entries that are physically impossible, so copying mistakes crept in. That is why the exact dates are still argued over.",
    unknown: ["Which of several possible starting years is right.", "Who the watchers were."],
    question: "What would you be willing to write down every day for twenty-one years?",
    sources: [{ label: "Venus tablet of Ammisaduqa: contents, copies and dating", url: "https://en.wikipedia.org/wiki/Venus_tablet_of_Ammisaduqa" }],
    links: [{ label: "Ancient astronomy", href: "/atlas/t/archaeoastronomy" }, { label: "Sumer and Mesopotamia", href: "/atlas/t/sumer" }],
  },
  {
    id: "rongorongo", title: "The last readers of Easter Island", year: "before 1864", sort: 1800, place: "Rapa Nui (Easter Island)", held: "National Museum of Natural History, Santiago", language: "Rongorongo, probably Old Rapa Nui",
    readBy: "open", ledger: "documented", keeper: "halcyon_rift",
    photo: { src: "/readings/rongorongo.jpg", w: 524, h: 714, alt: "Close view of rows of small carved figures on a wooden tablet", credit: "Small Santiago tablet, in Englert, Island at the Center of the World, 1970", licence: PD, page: commons("Rongo-rongo script.jpg") },
    lede: "Birds, fish, people and plants, carved in rows on wood. In 1868 a bishop asked who could read them. He was told there was nobody left.",
    lines: [{ en: "On these tablets every second row is upside down. You read a line, turn the tablet around, and read the next one." }, { box: [16, 40.5, 55, 20.5], en: "Look at this row. Nearly the same figure stands here three times. The same small groups of signs also return on different tablets, so these are not random drawings." }],
    story: ["Slave raids in the 1860s and the disease that followed killed most of the islanders, and with them the people who knew the signs. Twenty-six texts are generally accepted today, and none remain on the island.",
      "In 2024 radiocarbon dates on one of four tablets in Rome pointed to wood older than the arrival of Europeans. If the carving is as old as the wood, this may be one of the few times in history that writing was invented from nothing."],
    explain: "One passage on another tablet, Mamari, is widely thought to follow the nights of the Moon. Nothing else is agreed. It may be full writing, or signs that helped a singer remember.",
    unknown: ["Almost all of it.", "Whether it is writing in the full sense."],
    question: "If your language had one last reader, what would you want them to save?",
    sources: [{ label: "University of Bologna: did writing on Rapa Nui come before the Europeans?", url: "https://magazine.unibo.it/en/articles/did-writing-in-rapa-nui-easter-island-appear-before-the-europeans" }, { label: "Rongorongo: the texts and attempts to read them", url: "https://en.wikipedia.org/wiki/Rongorongo" }],
  },
];

export const readingById = (id: string) => READINGS.find((r) => r.id === id) ?? null;

/** Readings a page elsewhere can point to: by the page they link (a topic, or a timeline entry such as
 *  "timeline:1561-04-14-…") or by the Guide who keeps them. */
export const readingsAbout = (ref: string) => READINGS.filter((r) => r.links?.some((l) => l.href === ref || (l.href.startsWith("timeline:") && ref.startsWith(l.href))));
export const readingsKeptBy = (handle: string) => READINGS.filter((r) => r.keeper === handle);

/** The day's order for the feed: every reading once, starting at a different one each day. */
export function feedReadings(day: number): Reading[] {
  const s = ((day * 5) % READINGS.length + READINGS.length) % READINGS.length;
  return [...READINGS.slice(s), ...READINGS.slice(0, s)];
}
