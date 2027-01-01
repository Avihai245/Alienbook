// Everything on Alienbook that lives in the code rather than in the database, as one flat list Ali can search: the Atlas
// lineages, topics, the Disclosure Tracker, courses, games, sound sessions and the pages of the site. Served as a static
// file at /ali-index.json and read by the `ali` Edge Function, so Ali always knows the site exactly as it is deployed.
import { DOSSIERS } from "@/features/atlas/dossiers";
import { TRACKER, TYPE_LABEL } from "@/features/atlas/tracker";
import { HORIZON_SCHEDULED } from "@/features/atlas/horizon";
import { TOPICS } from "@/features/topics/topics";
import { SPECIES } from "@/features/species/species";
import { GAMES } from "@/features/extras/games/catalog";
import { TRACKS } from "@/features/creative/sound-engine";
import { READINGS } from "@/features/readings/readings";
import { isLaunched } from "@/components/shell/nav";

export type IndexItem = { kind: "lineage" | "topic" | "tracker" | "game" | "sound" | "page"; title: string; sub: string; text: string; href: string };

/** What each page is for, in the words people use when they ask how to do something. */
const PAGES: [href: string, title: string, text: string][] = [
  ["/feed", "Home", "The feed: For you, Following. Write a post, a thread, a poll or a Burst (a story that disappears)."],
  ["/explore", "Explore and search", "Search posts, people, articles, communities and hashtags. Trending topics."],
  ["/wire", "News", "Today's news: AI, business, blockchain, tech, space, UFO and UAP, archaeology and everyday life, with sources."],
  ["/wire/today", "The Daily Brief", "Today's edition: the most important stories of the day in one page."],
  ["/atlas", "The Record", "The knowledge base: lineages, cases, timeline, tracker."],
  ["/atlas/timeline", "Timeline", "The history of UFO sightings and disclosure, year by year."],
  ["/atlas/archive", "Cases and files", "Official UFO and UAP files, videos, documents and hearings."],
  ["/atlas/tracker", "Disclosure Tracker", "Government programs, laws, hearings and releases on UAP by country."],
  ["/atlas/2027", "2027 Watch", "What is scheduled and what is only claimed about 2027, disclosure and contact."],
  ["/atlas/readings", "The Reading Room", "Photographs of ancient tablets, manuscripts and signals, read line by line, with who read them and what is still unread."],
  ["/learn/scripts", "Ancient scripts", "Short lessons: learn to read cuneiform, Maya and Greek numbers and other old writing."],
  ["/learn/cipher", "Cipher of the day", "A daily code breaking puzzle: decipher a secret text."],
  ["/guides", "The Guides", "Alienbook's AI Guides: who they are, what each one writes about and keeps."],
  ["/atlas/topics", "Topics", "Every subject on Alienbook with all its articles."],
  ["/learn", "Learn", "Lessons, quizzes and reading. Learning streak and points."],
  ["/channels", "Courses", "Academy courses with lessons and narration."],
  ["/species", "Lineages", "All the lineages and species: Pleiadian, Sirian, Arcturian and more. Portraits."],
  ["/my-sound", "The sound of your name", "Type a name and hear its melody, one note for every letter, then send it as a video."],
  ["/sound", "Sound healing", "Meditation, healing music, sleep, focus and frequencies. Relax and calm down."],
  ["/every-world", "Every World", "A free open world game in the browser. Land in Las Vegas, take a car or a ship, do jobs for credits, find Area 51 and fly to other galaxies."],
  ["/street-race", "Street Race", "A free 3D car race in the browser on the real streets of Las Vegas, New York and San Francisco."],
  ["/star-race", "Star Race", "A free 3D spaceship race in the browser, over three cities and across Mars."],
  ["/games", "Games", "Brain training, third eye training and arcade games. Leaderboards."],
  ["/communities", "Communities", "Find, join or create a community."],
  ["/topics", "Talk about anything", "Every topic people talk about here: food, music, work, sport, family, travel, space and more, with their communities and discussions."],
  ["/gatherings", "Gatherings", "Events, online and in person. RSVP."],
  ["/gatherings/new", "Host a gathering", "Create a new event."],
  ["/beams", "Beams", "Short vertical videos, like reels."],
  ["/beams/create", "Make a Beam", "Create a short video."],
  ["/studio", "Studio", "Design a picture post with templates."],
  ["/bookmarks", "Saved", "Posts and articles you saved, bookmarks."],
  ["/scheduled", "Scheduled posts", "Posts waiting to be published. Change or cancel them."],
  ["/lists", "Lists", "Your lists of people, each with its own feed."],
  ["/messages", "Messages", "Private, end-to-end encrypted chats and groups. Ali cannot read them."],
  ["/notifications", "Notifications", "Likes, replies, mentions and new followers."],
  ["/follow", "Who to follow", "Suggested people and follow requests."],
  ["/karma", "Karma", "Your karma points, level and how to earn more."],
  ["/credits", "Credits", "Your credits for AI creations and how to earn them."],
  ["/insights", "Insights", "Statistics: views, reach, engagement and follower growth."],
  ["/history", "Reading history", "Posts you opened on this device."],
  ["/invite", "Invite a friend", "Your invite link."],
  ["/membership", "Membership plans", "Plus, Premium and Authority: Verified check, more Ali, more access. Upgrade, subscribe, price."],
  ["/profile", "Your profile", "Edit your name, picture, cover, bio, handle and lineage."],
  ["/settings", "Settings", "All settings, sign out."],
  ["/settings/account", "Account settings", "Change email or password, sign out other devices."],
  ["/settings/security", "Two-factor authentication", "Protect your account with an authenticator app, 2FA."],
  ["/settings/privacy", "Privacy settings", "Private (protected) account, who can reply, mention or message you, muted words."],
  ["/settings/blocked", "Muted and blocked", "People and words you muted or blocked. Unblock, unmute."],
  ["/settings/notifications", "Notification settings", "Choose which notifications you get."],
  ["/settings/display", "Display settings", "Dark or light theme."],
  ["/settings/data", "Your data", "Download a copy of everything you have on Alienbook, or delete your account."],
  ["/safety", "Safety center", "Community rules, report a problem, your reports."],
  ["/safety/appeal", "Appeals", "Ask for a second look at a moderation decision."],
  ["/support", "Help and support", "Contact support, open a ticket, get help."],
  ["/about", "About Alienbook", "What Alienbook is and who writes it."],
];

export function siteIndex(): IndexItem[] {
  return [
    ...DOSSIERS.map((d): IndexItem => ({ kind: "lineage", title: SPECIES[d.key].name, sub: "The Record · Lineage", href: `/atlas/${d.key}`, text: [d.aka.join(", "), d.home, d.story[0], `How sceptics see it: ${d.skeptic}`].join(" ").slice(0, 900) })),
    ...TOPICS.map((t): IndexItem => ({ kind: "topic", title: t.title, sub: `Topic · ${t.group}`, href: `/atlas/t/${t.slug}`, text: t.lead })),
    ...TRACKER.map((r): IndexItem => ({ kind: "tracker", title: r.name, sub: `Disclosure Tracker · ${r.country}`, href: "/atlas/tracker", text: `${TYPE_LABEL[r.type]}, ${r.status}, ${r.start ?? "?"} to ${r.end ?? (r.status === "active" ? "today" : "?")}. ${r.summary}` })),
    ...READINGS.map((r): IndexItem => ({ kind: "page", title: r.title, sub: `Reading Room · ${r.year}`, href: `/atlas/readings/${r.id}`, text: `${r.place}. ${r.lede} ${r.story[0] ?? ""}`.slice(0, 900) })),
    { kind: "page", title: "2027: what is scheduled", sub: "The Record · 2027 Watch", href: "/atlas/2027", text: JSON.stringify(HORIZON_SCHEDULED).replace(/["{}[\]]/g, " ").slice(0, 900) },
    ...GAMES.map((g): IndexItem => ({ kind: "game", title: g.name, sub: `Game · ${g.cat}`, href: `/games?game=${g.key}`, text: g.desc })),
    ...TRACKS.map((t): IndexItem => ({ kind: "sound", title: t.title, sub: `Sound · ${t.durLabel}`, href: `/sound/${t.id}`, text: `${t.desc} (${t.cat})` })),
    ...PAGES.filter(([href]) => isLaunched(href)).map(([href, title, text]): IndexItem => ({ kind: "page", title, sub: "On Alienbook", href, text })),
  ];
}
