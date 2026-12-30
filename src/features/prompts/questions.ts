// The question of the day: the same one for everybody on the same (UTC) day. An answer is an ordinary public post that
// carries the question's hashtag, so the answers collect in one place and need no table of their own.
export type Question = { q: string; tag: string };

export const HELLO: Question = { q: "Say hello. Who are you and what do you love?", tag: "HelloAlienbook" };

export const QUESTIONS: Question[] = [
  { q: "What made you smile today?", tag: "MadeMeSmile" },
  { q: "What is one thing you learned this week?", tag: "LearnedThisWeek" },
  { q: "Show us the view from where you are right now.", tag: "MyViewNow" },
  { q: "Who helped you when you needed it?", tag: "HelpedMe" },
  { q: "What song is stuck in your head?", tag: "SongInMyHead" },
  { q: "What small habit changed your life?", tag: "SmallHabit" },
  { q: "What did you cook or eat today?", tag: "OnMyPlate" },
  { q: "What are you grateful for this morning?", tag: "GratefulFor" },
  { q: "What were you scared of and did anyway?", tag: "DidItAnyway" },
  { q: "Post a photo that never got the love it deserved.", tag: "UnseenPhoto" },
  { q: "What advice would you give yourself five years ago?", tag: "ToYoungerMe" },
  { q: "What book or film stayed with you?", tag: "StayedWithMe" },
  { q: "What are you working on right now?", tag: "WorkingOn" },
  { q: "Where in the world do you feel most at home?", tag: "FeelsLikeHome" },
  { q: "What is the kindest thing a stranger did for you?", tag: "KindStranger" },
  { q: "What do you want to be better at by next year?", tag: "GettingBetter" },
  { q: "Introduce the animal in your life.", tag: "MeetMyAnimal" },
  { q: "What do you know now that school never taught you?", tag: "NotFromSchool" },
  { q: "What did you change your mind about?", tag: "ChangedMyMind" },
  { q: "What place should everyone see once?", tag: "SeeItOnce" },
  { q: "How do you calm down after a hard day?", tag: "AfterAHardDay" },
  { q: "What did you make with your own hands?", tag: "MadeByHand" },
  { q: "What question would you ask someone from another world?", tag: "AskAnotherWorld" },
  { q: "What small win are you proud of this week?", tag: "SmallWin" },
  { q: "What is your favourite sound?", tag: "FavouriteSound" },
  { q: "What tradition does your family keep?", tag: "FamilyTradition" },
  { q: "Look up. What does the sky look like where you are?", tag: "MySkyNow" },
  { q: "What failure taught you the most?", tag: "BestFailure" },
  { q: "What are you looking forward to?", tag: "LookingForward" },
  { q: "Who would you like to thank today?", tag: "ThankYouTo" },
  { q: "What is something you do differently from everyone you know?", tag: "MyOwnWay" },
];

const DAY = 86_400_000;
/** The question for a moment in time. */
export const questionOf = (at: number | Date = Date.now()): Question => QUESTIONS[Math.floor(+at / DAY) % QUESTIONS.length];

const byTag = new Map([HELLO, ...QUESTIONS].map((x) => [x.tag.toLowerCase(), x]));
/** A post that ends with a question's hashtag answers it: the question and the text without the hashtag. */
export function answerOf(content: string | null | undefined): { question: Question; text: string } | null {
  const m = /(?:^|\s)#([A-Za-z]+)\s*$/.exec(content ?? "");
  const question = m ? byTag.get(m[1].toLowerCase()) : undefined;
  return question && m ? { question, text: (content ?? "").slice(0, m.index).trimEnd() } : null;
}
export const answersHref = (x: Question) => `/explore?q=${encodeURIComponent("#" + x.tag)}`;
