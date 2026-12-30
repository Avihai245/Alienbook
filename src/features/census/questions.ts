// The Truth Census: ten short questions, shown beside what published polls found. The ids and choices are the same as in
// the census_questions table (a unit test checks it). Every poll figure below was read on the page it links, on the
// review date; where a poll published only one figure, only that one is listed.
export type Choice = { id: string; label: string };
export type Poll = {
  /** Who asked whom, and when. */
  by: string;
  url: string;
  /** What the poll found, in one sentence. Its wording is never exactly ours. */
  finding: string;
  /** Percent per choice, only for the figures the poll published. */
  percent: Record<string, number>;
};
export type Question = { id: string; prompt: string; choices: Choice[]; poll?: Poll; read: { href: string; label: string }; note?: string };

export const CENSUS_REVIEWED = "2026-12-30";

const YES_NO: Choice[] = [{ id: "yes", label: "Yes" }, { id: "no", label: "No" }];
const YES_NO_UNSURE: Choice[] = [...YES_NO, { id: "unsure", label: "Not sure" }];

const GALLUP = { by: "Gallup, US adults, July 2026", url: "https://news.gallup.com/poll/713765/americans-skeptical-ufos-aliens.aspx" };
const YOUGOV_US = { by: "YouGov, US adults, November 2025", url: "https://yougov.com/en-us/articles/53486-half-of-americans-believe-aliens-have-visited-earth" };
const YOUGOV_GB = { by: "YouGov, Great Britain, published March 2025", url: "https://yougov.com/en-gb/articles/51800-do-britons-believe-in-alien-life" };

export const QUESTIONS: Question[] = [
  { id: "secrecy", prompt: "Do governments know more about UFOs than they tell us?", choices: YES_NO_UNSURE,
    poll: { ...GALLUP, finding: "78% said the US government knows more about UFOs than it tells the public.", percent: { yes: 78, no: 17, unsure: 5 } },
    read: { href: "/atlas/tracker", label: "What governments have released" } },
  { id: "exist", prompt: "Do aliens exist?", choices: YES_NO_UNSURE,
    poll: { ...YOUGOV_US, finding: "56% said aliens definitely or probably exist.", percent: { yes: 56 } },
    read: { href: "/atlas/t/exoplanets", label: "The search for life on other worlds" } },
  { id: "visited", prompt: "Have aliens ever visited Earth?", choices: YES_NO_UNSURE,
    poll: { ...YOUGOV_US, finding: "47% said aliens have definitely or probably visited Earth.", percent: { yes: 47 } },
    read: { href: "/atlas/timeline", label: "The timeline since 1947" } },
  { id: "ufos", prompt: "What are UFOs?", choices: [{ id: "explained", label: "All of them have an ordinary explanation" }, { id: "craft", label: "Some are alien craft" }, { id: "unsure", label: "Not sure" }],
    poll: { ...GALLUP, finding: "49% said human activity or nature explains every sighting. 37% said some are alien spacecraft.", percent: { explained: 49, craft: 37, unsure: 13 } },
    read: { href: "/atlas/t/pentagon-ufo-files", label: "The Pentagon files" } },
  { id: "here_now", prompt: "Are intelligent aliens living on Earth right now?", choices: [{ id: "likely", label: "Likely" }, { id: "unlikely", label: "Unlikely" }, { id: "unsure", label: "Not sure" }],
    poll: { ...YOUGOV_GB, finding: "14% said it is likely that intelligent aliens are alive on Earth now.", percent: { likely: 14 } },
    read: { href: "/atlas", label: "The claims, and where they come from" } },
  { id: "seen", prompt: "Have you ever seen something you thought was a UFO?", choices: YES_NO,
    poll: { ...GALLUP, finding: "17% said they have seen something they thought was a UFO.", percent: { yes: 17 } },
    read: { href: "/atlas/t/pilot-reports", label: "What pilots have reported" } },
  { id: "contact", prompt: "Will we make contact in the next 50 years?", choices: YES_NO_UNSURE,
    poll: { ...YOUGOV_US, finding: "29% expected contact within 50 years.", percent: { yes: 29 } },
    read: { href: "/atlas/2027", label: "2027 Watch: what is scheduled and what is claimed" } },
  { id: "feel", prompt: "If aliens were proven real tomorrow, how would you feel?", choices: [{ id: "happy", label: "Happy" }, { id: "neither", label: "Neither happy nor unhappy" }, { id: "unhappy", label: "Unhappy" }, { id: "unsure", label: "Not sure" }],
    poll: { ...YOUGOV_GB, finding: "32% would be happy, 7% unhappy, and 47% neither.", percent: { happy: 32, neither: 47, unhappy: 7 } },
    read: { href: "/atlas/t/technosignatures", label: "How scientists are looking" } },
  { id: "trust", prompt: "Who would you trust most to tell you the truth about this?", choices: [{ id: "governments", label: "Governments" }, { id: "scientists", label: "Scientists" }, { id: "witnesses", label: "People who say they saw it" }, { id: "journalists", label: "Independent journalists" }, { id: "own_research", label: "My own research" }, { id: "nobody", label: "Nobody" }],
    read: { href: "/about/editorial", label: "How Alienbook checks what it publishes" } },
  { id: "identity", prompt: "How do you see yourself?", choices: [{ id: "human", label: "Human" }, { id: "starseed", label: "Starseed" }, { id: "hybrid", label: "Hybrid" }, { id: "something_else", label: "Something else" }, { id: "exploring", label: "Still exploring" }],
    note: "Only you can say. Alienbook doesn't confirm or rule out anyone's origin.",
    read: { href: "/atlas/hybrid", label: "Where the idea of hybrids comes from" } },
];

export type Answers = Record<string, string>;

/** Keeps only answers to questions we ask, with choices we offer (what a browser stored can be old or edited). */
export function cleanAnswers(raw: unknown): Answers {
  const out: Answers = {};
  if (!raw || typeof raw !== "object") return out;
  for (const q of QUESTIONS) {
    const v = (raw as Record<string, unknown>)[q.id];
    if (typeof v === "string" && q.choices.some((c) => c.id === v)) out[q.id] = v;
  }
  return out;
}

/** The first question without an answer, or the number of questions when all are answered. */
export const firstOpen = (a: Answers) => { const i = QUESTIONS.findIndex((q) => !a[q.id]); return i < 0 ? QUESTIONS.length : i; };
