// The broad subjects every community belongs to. Alienbook is for talking about anything, so this list covers everyday life
// first and the sky as one subject among the others. The slugs are also a check on communities.subject
// (supabase/migrations/20270102100000_every_subject.sql); tests/unit/subjects.test.ts keeps the two lists the same.
import type { RoomKey } from "@/features/communities/rooms";

export type Subject = {
  slug: string; name: string;
  /** One line under the name, also the page's description in a search engine. */
  say: string;
  /** The picture from public/rooms, or an icon on a colour where no picture fits. */
  pic: RoomKey | null; icon?: "globe" | "gamepad" | "film" | "cap"; bg: string;
  /** What the Create dialog suggests: a description and three names. */
  desc: string; names: [string, string, string];
};

export const SUBJECTS: Subject[] = [
  { slug: "world", name: "News & world", say: "What is happening, and what people where it happens say about it.", pic: null, icon: "globe", bg: "#2f6df6", desc: "News from one place or one field, with the source, and room to talk about it.", names: ["Local Voices", "The Morning Read", "World Table"] },
  { slug: "technology", name: "AI & technology", say: "AI, apps, phones and the tools we use every day.", pic: "tech", bg: "#2a56f1", desc: "Tools, apps and machines: what works, what does not, and how to fix it.", names: ["Useful Tools", "The Help Desk", "Built With AI"] },
  { slug: "science", name: "Science", say: "How things work, explained by people who love explaining.", pic: "record", bg: "#22abed", desc: "Questions about how the world works, and answers with a source.", names: ["How It Works", "Open Lab", "Small Discoveries"] },
  { slug: "space-ufos", name: "Space & UFOs", say: "The night sky, sightings, files and the search for life.", pic: "sky", bg: "#110d41", desc: "What is up there, what people saw, and what it turned out to be.", names: ["Night Shift", "Back Garden Astronomy", "The Open File"] },
  { slug: "history", name: "History & mysteries", say: "Old places, old texts and the questions they left.", pic: "ancient", bg: "#ec8f1e", desc: "People, places and objects from the past, and what we really know about them.", names: ["Old Maps", "The Lost Chapter", "My Town Then"] },
  { slug: "work-money", name: "Work & money", say: "Jobs, business and money, with honest numbers.", pic: "work", bg: "#0b9265", desc: "What we do for a living, what we are building, and what we learned the hard way.", names: ["First Customers", "The Job Hunt", "Honest Numbers"] },
  { slug: "health-mind", name: "Health & mind", say: "Sleep, breath, habits and how we are really doing.", pic: "practice", bg: "#09aa98", desc: "Habits and practices, and how they went for us. Not a place for medical advice.", names: ["Better Sleep", "Ten Quiet Minutes", "One Day at a Time"] },
  { slug: "sport", name: "Sport & fitness", say: "Teams, training and the match last night.", pic: "sport", bg: "#0ab96d", desc: "For people who play, train or watch. Share your week and your team.", names: ["Sunday Runners", "The Away End", "Back in Shape"] },
  { slug: "games", name: "Games", say: "Video games, board games and who wants to play.", pic: null, icon: "gamepad", bg: "#7a3cf0", desc: "What we play, tips that helped, and people to play with.", names: ["One More Round", "Table for Four", "Old Consoles"] },
  { slug: "film-tv", name: "Film & TV", say: "What to watch tonight, and what it meant.", pic: null, icon: "film", bg: "#e0355f", desc: "Films and series worth talking about. Mark your spoilers.", names: ["Watch This Tonight", "The Long Take", "Season Finale"] },
  { slug: "music", name: "Music", say: "Songs, concerts and the people who play them.", pic: "music", bg: "#f43c7d", desc: "Share what you listen to, what you play, and the story behind it.", names: ["On Repeat", "Bedroom Producers", "Front Row"] },
  { slug: "books", name: "Books & writing", say: "What we read, what we write and what stayed with us.", pic: "books", bg: "#1c37ed", desc: "For readers and writers. Say what you read and what it did to you.", names: ["Last Page", "First Drafts", "One Book a Month"] },
  { slug: "art-photo", name: "Art & photography", say: "Things people made, and how they made them.", pic: "art", bg: "#7249f3", desc: "Show your work, say how you made it, and ask for honest notes.", names: ["Work in Progress", "Phone Photographers", "The Sketchbook"] },
  { slug: "food", name: "Food & cooking", say: "Recipes, restaurants and what is for dinner.", pic: "food", bg: "#f36734", desc: "What we cook, how we cook it, and where to eat.", names: ["Three Ingredients", "My Grandmother's Recipe", "Street Food"] },
  { slug: "travel", name: "Travel & places", say: "Where to go, told by people who live there.", pic: "travel", bg: "#3191f2", desc: "Tips from people who live there or just came back.", names: ["One Day in My City", "Cheap Tickets", "Slow Roads"] },
  { slug: "nature-animals", name: "Nature & animals", say: "Pets, gardens, forests and the sea.", pic: "pets", bg: "#f3833d", desc: "The animals we live with and the places that are still wild.", names: ["Balcony Garden", "Rescue Dogs", "Trail Notes"] },
  { slug: "home-family", name: "Home & family", say: "Parents, children, repairs and everything between.", pic: "home", bg: "#f39bae", desc: "For the people who keep a home running. Ask anything, be kind.", names: ["First Year Parents", "Fix It Yourself", "Small Homes"] },
  { slug: "love-friendship", name: "Love & friendship", say: "Meeting people, staying close and letting go.", pic: "love", bg: "#6e0fdc", desc: "Real talk about love and friendship. Keep private details private.", names: ["Second Dates", "Old Friends", "Starting Over"] },
  { slug: "learning", name: "Learning & languages", say: "Languages, studies and skills, learned together.", pic: null, icon: "cap", bg: "#0f8f8a", desc: "Learn one thing together, share what helped, and practise with others.", names: ["Speak With Me", "Study Hour", "Beginners Welcome"] },
  { slug: "everyday", name: "Everyday life", say: "Questions, stories and small wins that fit nowhere else.", pic: "talk", bg: "#f3bd2d", desc: "Questions and stories from ordinary days.", names: ["Good News Only", "Ask Anyone", "Small Wins"] },
];
const BY = new Map(SUBJECTS.map((s) => [s.slug, s]));
export const subjectOf = (slug?: string | null): Subject | null => (slug ? BY.get(slug) ?? null : null);
export const subjectHref = (slug: string) => `/topics/${slug}`;
export const startHref = (slug?: string) => `/communities?create=1${slug ? `&subject=${slug}` : ""}`;
export type SubjectCounts = Record<string, { communities: number; posts: number }>;
