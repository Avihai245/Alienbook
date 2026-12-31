// The questions people type into a search box, answered in the first two sentences and then explained, with sources.
// Every fact here was read on the page it cites on the "checked" date. When the facts change, change the answer and
// the date together. Kept short on purpose: one page per real question, never one page per keyword.
export type AnswerSource = { label: string; url: string };
export type Answer = {
  slug: string;
  /** The question as people ask it: the page's title and h1. */
  q: string;
  /** The answer itself, complete without the rest of the page. */
  short: string;
  sections: { h: string; p: string[] }[];
  /** Where to go on Alienbook for the detail behind it. */
  more: { label: string; href: string }[];
  sources: AnswerSource[];
  checked: string;
};

const PURSUE = { label: "US Department of War: PURSUE files", url: "https://www.war.gov/UFO/" };
const AARO_REPORT = { label: "AARO: Historical Record Report, Volume 1 (PDF)", url: "https://www.aaro.mil/Portals/136/PDFs/AARO_Historical_Record_Report_Volume_1_2024.pdf" };
const OBAMA = { label: "PBS NewsHour: Obama on aliens, February 2026", url: "https://www.pbs.org/newshour/science/obama-shuts-down-alien-buzz-no-evidence-during-my-presidency" };
const ODNI = { label: "ODNI: Preliminary Assessment, June 2021 (PDF)", url: "https://www.dni.gov/files/ODNI/documents/assessments/Prelimary-Assessment-UAP-20210625.pdf" };
const HEARING = { label: "US House hearing transcript, 26 July 2023", url: "https://www.govinfo.gov/content/pkg/CHRG-118hhrg53022/html/CHRG-118hhrg53022.htm" };
const NASA_UAP = { label: "NASA: UAP independent study", url: "https://science.nasa.gov/uap/" };
const CHEYAVA = { label: "Wikipedia: Cheyava Falls", url: "https://en.wikipedia.org/wiki/Cheyava_Falls" };
const K218 = { label: "Wikipedia: K2-18b", url: "https://en.wikipedia.org/wiki/K2-18b" };
const ACT_OUT = { label: "Curiosmos: the Act left out of December's defense bill", url: "https://curiosmos.com/uap-disclosure-act-ndaa-december-last-chance/" };
const NARA = { label: "US National Archives: UAP records", url: "https://www.archives.gov/research/topics/uaps" };
const CHECKED = "2026-12-31";

export const ANSWERS: Answer[] = [
  {
    slug: "are-aliens-real", q: "Are aliens real?", checked: CHECKED,
    short: "Nobody knows yet. No life beyond Earth has been confirmed, but there are thousands of known planets around other stars, and scientists are actively looking.",
    sections: [
      { h: "What we know", p: ["NASA's count of confirmed planets outside our solar system passed 6,000 in September 2025. Finding a planet is not finding life, but it shows how many places there are to look.", "Two findings come up most often. In July 2024 the Perseverance rover found a Martian rock, Cheyava Falls, that NASA later called a “potential biosignature”. In 2025 a team reported signs of a chemical linked to life on the planet K2-18b, and other scientists have since questioned that signal. Neither is confirmed life."] },
      { h: "What officials have said", p: ["In February 2026 Barack Obama answered “They're real” in a quick-fire podcast round, then explained himself: the odds are good that there is life out there, but he saw no evidence during his presidency that extraterrestrials have made contact.", "The Pentagon's UAP office, AARO, has said it found no evidence that any government investigation confirmed extraterrestrial technology. Some former officials and military witnesses disagree, and several have said so under oath."] },
      { h: "What would settle it", p: ["A sample that several laboratories can test, or a signal that several observatories can detect. That is the standard scientists use for any large claim."] },
    ],
    more: [{ label: "Exoplanets and the search for life", href: "/atlas/t/exoplanets" }, { label: "Course: the science of first contact", href: "/channels/1174170f-53a7-43f8-8e72-a6295fe87598" }],
    sources: [{ label: "NASA JPL: 6,000 confirmed exoplanets", url: "https://www.jpl.nasa.gov/news/nasas-tally-of-planets-outside-our-solar-system-reaches-6000/" }, CHEYAVA, K218, OBAMA, AARO_REPORT],
  },
  {
    slug: "has-nasa-found-alien-life", q: "Has NASA found alien life?", checked: CHECKED,
    short: "No. NASA has not confirmed life anywhere beyond Earth. The closest it has come is a rock on Mars, called Cheyava Falls, that it describes as a potential biosignature.",
    sections: [
      { h: "The rock on Mars", p: ["Perseverance found Cheyava Falls in Jezero crater on 18 July 2024. A study in Nature on 10 September 2025 described its minerals and organic material. On Earth, patterns like these can be made by microbes, but they can also form without life.", "Telling the two apart would need the sample in a laboratory on Earth. The mission to bring it back was proposed for cancellation in a 2026 budget proposal."] },
      { h: "The planet K2-18b", p: ["In 2025 researchers using the James Webb telescope reported dimethyl sulfide on K2-18b, 124 light-years away. On Earth that chemical comes mostly from living things. Later analyses found the signal could come from other molecules, or be no signal at all."] },
      { h: "NASA and UFOs", p: ["NASA also set up an independent study of unidentified anomalous phenomena, which reported in September 2023. Its main advice was to collect better data and make it easier for people to report what they see."] },
    ],
    more: [{ label: "What the Webb telescope is finding", href: "/atlas/t/webb" }, { label: "Space news", href: "/wire/s/space" }],
    sources: [CHEYAVA, K218, NASA_UAP],
  },
  {
    slug: "what-is-area-51", q: "What is Area 51?", checked: CHECKED,
    short: "Area 51 is a US military test site at Groom Lake, a dry salt flat in Nevada. It was chosen in 1955 to test the U-2 spy plane. Nothing released so far shows that aliens or alien craft were kept there.",
    sections: [
      { h: "How it started", p: ["In April 1955 officials flying over the Nevada desert spotted an old airstrip beside Groom Lake and judged it ideal for testing the U-2. The first U-2 test flight there was in August 1955."] },
      { h: "When it was admitted", p: ["A CIA history of the U-2 and Oxcart programs, released in 2013 after a request by the National Security Archive at George Washington University, named the site openly and gave its location."] },
      { h: "Why people link it to UFOs", p: ["The same history says flights by the U-2 and Oxcart accounted for more than half of all UFO reports in the late 1950s and most of the 1960s, because they flew far higher than anyone thought planes could. UFO researcher Stanton Friedman disputed that figure."] },
    ],
    more: [{ label: "What happened at Roswell?", href: "/answers/what-happened-at-roswell" }, { label: "The full timeline", href: "/atlas/timeline" }],
    sources: [{ label: "NBC News: Area 51 and its purpose declassified", url: "https://www.nbcnews.com/sciencemain/area-51-its-purpose-declassified-no-ufos-lots-u-2-6C10931555" }, { label: "CBS News: Area 51's existence acknowledged by CIA", url: "https://www.cbsnews.com/news/area-51s-existence-acknowledged-by-cia-in-declassified-documents" }],
  },
  {
    slug: "what-happened-at-roswell", q: "What happened at Roswell in 1947?", checked: CHECKED,
    short: "On 8 July 1947 the army air field at Roswell, New Mexico, announced it had recovered a “flying disc”, then said it was a weather balloon. In the 1990s the Air Force said the debris came from Project Mogul, a secret balloon program. Many witnesses and researchers still dispute that.",
    sections: [
      { h: "The announcement", p: ["The story broke two weeks after pilot Kenneth Arnold reported nine fast objects near Mount Rainier, which gave the world the words “flying saucer”. The base press office said it had a disc. By the next day it was being described as a weather balloon."] },
      { h: "The official explanation", p: ["Air Force reports published between 1994 and 1997 said the material came from Project Mogul, and that later stories about bodies mixed in memories of test dummies dropped years afterwards."] },
      { h: "Why it is still argued about", p: ["The story changed within a day, and the balloon program behind the final explanation was itself secret for decades. Neither fact proves a crash of something not from Earth. Both explain why people kept asking."] },
    ],
    more: [{ label: "Everything we have on Roswell", href: "/atlas/t/roswell" }, { label: "Project Blue Book", href: "/atlas/t/project-blue-book" }],
    sources: [{ label: "Wikipedia: Roswell incident", url: "https://en.wikipedia.org/wiki/Roswell_incident" }],
  },
  {
    slug: "ufo-vs-uap", q: "What is the difference between a UFO and a UAP?", checked: CHECKED,
    short: "They mean nearly the same thing. UFO is an unidentified flying object. UAP is the newer official term, unidentified anomalous phenomena, and it also covers things seen in space or in the sea. Neither word means alien.",
    sections: [
      { h: "Why the name changed", p: ["“UFO” came to mean “alien spaceship” in everyday speech, which made people reluctant to report. “UAP” first stood for unidentified aerial phenomena. US law later widened it to “anomalous”, so that it includes objects that are not in the air."] },
      { h: "What unidentified means", p: ["It means there was not enough information to say what something was. In the first US intelligence report, in 2021, 143 of 144 military reports were left unexplained, mostly because the data was limited. The one that was explained was a deflating balloon."] },
    ],
    more: [{ label: "Course: how to read a UAP case", href: "/channels/6ddb3491-3a7d-4295-b4c3-56672a7226fa" }, { label: "What is AARO?", href: "/answers/what-is-aaro" }],
    sources: [ODNI, NASA_UAP],
  },
  {
    slug: "what-is-in-the-pentagon-ufo-files", q: "What is in the Pentagon UFO files?", checked: CHECKED,
    short: "Documents, videos, audio and images about unidentified objects from the military, FBI, CIA, NASA and State Department. They have been released in batches at war.gov/ufo since 8 May 2026. The government labels them unresolved, which does not mean alien.",
    sections: [
      { h: "How the release began", p: ["On 19 February 2026 President Trump said he would direct agencies to find and release their files on UFOs and extraterrestrial life. The site opened on 8 May 2026 under the name PURSUE, with 162 files in the first batch."] },
      { h: "What has come out", p: ["The eighth batch, on 20 November 2026, added 43 files, including a 1952 CIA review of flying-saucer reports and a 2026 infrared video of several objects over the Middle East. The ninth, on 11 December 2026, was mostly about the 1952 sightings over Washington."] },
      { h: "How to read them", p: ["Start with the case notes beside each video. The strongest cases have more than one sensor or witness. “Unresolved” means there was not enough data to identify the object."] },
    ],
    more: [{ label: "The Pentagon files, story by story", href: "/atlas/t/pentagon-ufo-files" }, { label: "PURSUE in the Archive", href: "/atlas/archive/pursue" }],
    sources: [PURSUE, { label: "NPR: UFO files released, May 2026", url: "https://www.npr.org/2026/05/08/g-s1-121186/ufo-files-released-defense-department" }, { label: "Curiosmos: the ninth release", url: "https://curiosmos.com/ninth-ufo-files-release-aaro-smoke-object/" }],
  },
  {
    slug: "is-3i-atlas-an-alien-spaceship", q: "Is 3I/ATLAS an alien spaceship?", checked: CHECKED,
    short: "The evidence says no. 3I/ATLAS is a comet from another star system. NASA says its characteristics, color, speed and direction are all consistent with what is expected from a comet.",
    sections: [
      { h: "What it is", p: ["It is only the third object ever seen passing through our solar system from outside it. The ATLAS survey telescope in Chile reported it on 1 July 2025. It has an icy nucleus surrounded by a cloud of gas and dust, as comets do."] },
      { h: "Was it dangerous?", p: ["No. It came closest to the Sun around 30 October 2025, at about 130 million miles (210 million kilometers), and never came nearer to Earth than about 170 million miles (270 million kilometers)."] },
      { h: "Why people asked", p: ["Visitors from other stars are rare, so anything unusual about this one drew attention. When NASA published its images in November 2025 it rejected the rumors that it was a spacecraft."] },
    ],
    more: [{ label: "All the interstellar visitors", href: "/atlas/t/interstellar-objects" }],
    sources: [{ label: "NASA: 3I/ATLAS facts and FAQs", url: "https://science.nasa.gov/solar-system/comets/3i-atlas/3i-atlas-facts-and-faqs/" }, { label: "RNZ: NASA rejects alien spacecraft rumours", url: "https://www.rnz.co.nz/news/world/579478/nasa-releases-images-of-comet-3i-atlas-rejects-alien-spacecraft-rumours" }],
  },
  {
    slug: "what-is-the-tic-tac-ufo", q: "What is the Tic Tac UFO?", checked: CHECKED,
    short: "It is a white, wingless object that US Navy pilots from the USS Nimitz group reported off San Diego on 14 November 2004. A jet's infrared camera recorded a video of it, known as FLIR1. The Pentagon released that video officially in 2020, and the object has not been identified.",
    sections: [
      { h: "What the pilots described", p: ["Commander David Fravor and other aviators described a smooth object about 12 metres long, shaped like the mint, with no wings or exhaust, that seemed to react to their moves. Fravor repeated his account to Congress, under oath, in July 2023."] },
      { h: "What the video shows", p: ["The camera holds the object for a while, then it slips out of the frame to the left. The video on its own does not show how fast it was going. The claims about its speed come from the pilots and radar operators."] },
    ],
    more: [{ label: "Everything on the Nimitz case", href: "/atlas/t/nimitz-tic-tac" }, { label: "The FLIR1 video in the Archive", href: "/atlas/archive/flir" }],
    sources: [{ label: "US Navy: released videos", url: "https://www.navair.navy.mil/foia/documents" }, HEARING],
  },
  {
    slug: "what-did-david-grusch-say", q: "What did David Grusch tell Congress?", checked: CHECKED,
    short: "On 26 July 2023 the former intelligence officer said under oath that the US has run a program for decades to recover crashed craft that are not human, and that it holds non-human “biologics”. He said this came from people he interviewed. No public evidence has confirmed it.",
    sections: [
      { h: "What he claimed", p: ["Grusch told a House Oversight subcommittee that he learned of the program from officials he spoke to during his work, and that he was not allowed access to it himself. Two former Navy pilots, Ryan Graves and David Fravor, testified beside him about what they had seen."] },
      { h: "What the Pentagon says", p: ["In March 2024 the Pentagon's UAP office published a review of the record back to 1945. It said it found no evidence that any US investigation had confirmed extraterrestrial technology. Critics called the report incomplete."] },
      { h: "How to weigh it", p: ["Testimony under oath is serious, because lying carries a penalty. It is still a person's account, not a document or an object that others can examine."] },
    ],
    more: [{ label: "Everything on David Grusch", href: "/atlas/t/grusch" }, { label: "Every hearing in Congress", href: "/atlas/t/congress-hearings" }],
    sources: [HEARING, AARO_REPORT],
  },
  {
    slug: "what-is-aaro", q: "What is AARO?", checked: CHECKED,
    short: "AARO is the All-domain Anomaly Resolution Office, the Pentagon office that collects and investigates reports of unidentified objects for the US government. It opened in July 2022.",
    sections: [
      { h: "What it does", p: ["AARO gathers reports from across the US government, tries to identify what was seen and reports to Congress every year. Its caseload is now well over 2,000 reports."] },
      { h: "What it has found", p: ["It says no case it has resolved points to extraterrestrial technology, and that most sightings turn out to be ordinary things. Some cases stay open because there is not enough data."] },
      { h: "What came before it", p: ["The Air Force ran Project Blue Book until 1969, which logged 12,618 reports and left 701 unidentified. A Navy-led task force worked from 2020 until AARO replaced it."] },
    ],
    more: [{ label: "Everything on AARO", href: "/atlas/t/aaro" }, { label: "Every US program since 1947", href: "/atlas/country/united-states" }],
    sources: [{ label: "AARO", url: "https://www.aaro.mil/" }, AARO_REPORT, { label: "US National Archives: Project Blue Book", url: "https://www.archives.gov/research/military/air-force/ufos" }],
  },
  {
    slug: "is-the-uap-disclosure-act-law", q: "Is the UAP Disclosure Act law?", checked: CHECKED,
    short: "No. The House passed it as part of its defense bill on 22 July 2026, but the text released on 8 December 2026 left it out. A smaller part, passed in 2023, is law: the National Archives must collect government UAP records.",
    sections: [
      { h: "What it would do", p: ["The House version would have created an independent review board with the power to demand records, and set duties for contractors who hold UAP material."] },
      { h: "What happened to it", p: ["A first version passed the Senate in 2023 and was mostly removed in final negotiations. The House adopted a new version by Representative Eric Burlison in July 2026. It was missing again from the bill text published in December."] },
      { h: "What is already law", p: ["The surviving part of the 2023 law set up a UAP collection at the National Archives, Record Group 615, which is still growing. The Pentagon's own releases at war.gov/ufo are separate and continue."] },
    ],
    more: [{ label: "Hearings and laws in Congress", href: "/atlas/t/congress-hearings" }, { label: "Disclosure Tracker", href: "/atlas/tracker" }],
    sources: [ACT_OUT, { label: "Rep. Burlison: House adopts the amendment", url: "https://burlison.house.gov/media/press-releases/house-adopts-burlison-amendment-establishing-uap-disclosure-framework" }, NARA],
  },
  {
    slug: "what-was-the-wow-signal", q: "What was the Wow! signal?", checked: CHECKED,
    short: "A strong, narrow radio signal picked up by the Big Ear telescope in Ohio in 1977. It was never heard again. A natural cause has been proposed, but the question is still open.",
    sections: [
      { h: "Why it stood out", p: ["It arrived close to 1420 MHz, the frequency given off by hydrogen, where some scientists expected another civilization might call. The name comes from the word “Wow!” written beside it on the printout."] },
      { h: "The leading natural idea", p: ["Researchers at the Planetary Habitability Laboratory suggested in 2024 that a cold cloud of hydrogen brightened suddenly when it was hit by a burst of energy from an object such as a magnetar. They say the work is still being refined."] },
    ],
    more: [{ label: "The search for signals", href: "/atlas/t/technosignatures" }, { label: "Original documents in the Reading Room", href: "/atlas/readings" }],
    sources: [{ label: "Planetary Habitability Laboratory: Arecibo Wow!", url: "https://phl.upr.edu/wow/summary" }, { label: "arXiv: Arecibo Wow! I", url: "https://arxiv.org/abs/2408.08513v1" }],
  },
  {
    slug: "will-aliens-be-revealed-in-2027", q: "Will aliens be revealed in 2027?", checked: CHECKED,
    short: "There is no official date or announcement. The 2027 idea comes from people in the UFO community, channelled messages and some religious speakers. What is certain is that more government files are expected.",
    sections: [
      { h: "Where the date comes from", p: ["Several people in the UFO community have pointed to 2027 for years as the time when governments will acknowledge non-human intelligence. No official source has confirmed it, and there is no astronomical evidence of anything arriving."] },
      { h: "What is actually expected", p: ["The Pentagon says it is preparing more releases at war.gov/ufo. AARO reports to Congress every year. The National Archives keeps adding UAP records to its public collection.", "If you see a claim with an exact day in 2027, ask who said it first and what document it rests on."] },
    ],
    more: [{ label: "2027 Watch: what is scheduled and what is claimed", href: "/atlas/2027" }, { label: "UFO and UAP news", href: "/wire/s/disclosure" }],
    sources: [PURSUE, NARA],
  },
  {
    slug: "what-is-that-light-in-the-sky", q: "What is that strange light in the sky?", checked: CHECKED,
    short: "Most often a planet, a satellite, an aircraft, a meteor or a balloon. How it moves and how long it lasts usually tells you which.",
    sections: [
      { h: "Match what you saw", p: ["It stayed still for a long time: probably a bright planet, such as Venus near sunset or sunrise, or Jupiter.", "It crossed the sky steadily for a few minutes without blinking: probably a satellite or the space station. Several in a straight line are usually newly launched satellites.", "It flashed red, green or white: probably an aircraft.", "It streaked past within a few seconds: a meteor. A very bright one is called a fireball.", "It drifted slowly with the wind: probably a balloon or a lantern."] },
      { h: "If none of these fit", p: ["Write down the time, the place, the direction and how high it was, before you talk to anyone else about it. Film it with something fixed in the picture, such as a roof or a tree. Those details are what let others check it."] },
      { h: "How many stay unexplained", p: ["GEIPAN, the French space agency's UFO office, says 3.3% of its cases remain unidentified after investigation."] },
    ],
    more: [{ label: "Course: the night sky for witnesses", href: "/channels/420ba07a-e2e4-4e6a-9735-ee14e60f1596" }, { label: "Meteors and fireballs", href: "/atlas/t/meteors-fireballs" }],
    sources: [{ label: "CNES: GEIPAN", url: "https://cnes.fr/en/projects/geipan" }],
  },
];

export const answerBySlug = (slug: string) => ANSWERS.find((a) => a.slug === slug) ?? null;
export const answerHref = (a: { slug: string }) => `/answers/${a.slug}`;
/** Answers that link to a page (a topic, a case), so that page can link back. */
export const answersAbout = (href: string) => ANSWERS.filter((a) => a.more.some((m) => m.href === href));
/** The words of an answer, for its length check and its structured data. */
export const answerText = (a: Answer) => [a.short, ...a.sections.flatMap((s) => s.p)].join(" ");
