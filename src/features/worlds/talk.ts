// What people in the street say. All of it is written by hand, in their own voice: jokes for the road, things they know,
// things they want, and what they think of you. What is on record about a real case comes from the evidence in `evidence.ts`.
import type { WorldKey } from "./data";
import { EXHIBITS, type Exhibit } from "./evidence";
import type { Did, Soul, Trait } from "./minds";

export type Scene = { world: WorldKey; night: boolean; wet: boolean; /** You do not look human. */ alien: boolean; /** Roll the dice. */ r: () => number };
const one = <T,>(l: readonly T[], r: () => number) => l[Math.floor(r() * l.length)];

// ——— thrown at you as you pass ———
const IDLE: Record<Trait, readonly string[]> = {
  joker: [
    "I told my boss I saw a UFO. He said I still have to come in.", "My horoscope said I would meet someone tall. It did not say from where.", "I have been abducted twice. The second time I brought a sandwich.", "They came forty light-years and nobody brought snacks.",
    "I asked one of them for the meaning of life. It asked me where the bathroom was.", "My cat has been staring at that corner for three days. I pay rent for that corner.", "I put a tinfoil hat on my router. Now it only gets old shows.", "If they can cross a galaxy, they can use a turn signal.", "I asked for a raise and they asked for proof of life.", "I gave my seat on the bus to a hologram. Felt good.", "My smart fridge wants to go home. It will not say where that is.",
  ],
  knower: [
    "People look up for answers. Half of them are in a library basement.", "Ask me what I read last night. Go on, ask me.", "There is a difference between unknown and unknowable. I have a chart.", "I keep two folders. One says proven. It is the thin one.",
    "You know what gets me? The paperwork. There is always paperwork.", "A good question is worth more than ten sure answers.", "Read the original. Everybody quotes it, nobody opens it.", "The best witnesses say: I do not know what it was.",
  ],
  gossip: [
    "You did not hear this from me. Well, you did, but still.", "The neighbor in 4B floats. Nobody says anything.", "They say the Federation counts the streetlights. Every night.", "Somebody on my floor gets mail from Andromeda. Priority mail.",
    "My cousin dated a Reptilian. Very warm. Loved a heated floor.", "I know who leaves that light on up there. I am not saying. Ask me twice.", "Two agents, one bagel, no words for an hour. Something is going on.", "The baker closes at noon and comes back at one, taller.",
  ],
  grump: [
    "Saucers over the parking lot again. I pay for that spot.", "In my day a light in the sky was a street lamp.", "Everybody wants to contact the stars. Nobody calls their mother.", "Crop circles. You know who cleans that up? Farmers.", "Telepathy. Great. Now they can interrupt me without even talking.", "Move along. This is a sidewalk, not a landing strip.", "A hovering car. And it still blocks the driveway.", "They beamed up my neighbor. They could have taken his drums.",
  ],
  dreamer: [
    "Do you ever feel like the sky is holding its breath?", "I was born on the wrong planet. Or the right one, on the wrong day.", "One day I will take the night bus, and it will just keep going up.", "I left my window open for them. So far, only pigeons.", "Somewhere out there, someone is late for work on a planet with two suns.", "If you stand still, you can feel the whole city turn.", "I write letters to the moon. It has never said no.",
  ],
  sweet: [
    "Nice to see you out here.", "Be kind to somebody today. It costs nothing and it confuses people.", "I baked too much again. Nobody is allowed to be sad about that.", "Whatever you are, you are welcome on this street.", "Drink some water. That goes for every species.", "You look like you carry a lot. I hope somebody helps you carry it.", "I left soup at the door of the new family. They have six arms. Big soup.",
  ],
};
const VISITOR = [
  "Your moon is so large. Is it always watching?", "I tried the thing you call brunch. I understand everything now.", "You keep wolves in your houses and call them baby. Brave.", "I have been on hold with your tax office for one of my years.", "Why does this city sleep standing up?",
  "I came to study your leaders. I stayed for the pretzels.", "On my world, shoes are a rumor.", "Do not pet the pigeons. They file reports.", "I have three hearts and this hill hurts all of them.", "You have one sun and you hide from it under paste. Wonderful.",
  "I learned your language from a toaster manual. Please stand clear while hot.", "I asked for directions and a man told me his whole life. Is that the custom?",
] as const;
const NIGHT = ["Look up. No, not there. There.", "Night shift. Just me, the moon and whatever that was.", "The city hums at night. I used to think it was the lights.", "That star moved. I am going home.", "Nothing good happens after midnight. Great things do, though."] as const;
const RAIN = ["Of course it rains. I just washed the saucer.", "My umbrella is in the other dimension.", "Rain on Draxis is made of glass. I will take this.", "Nice weather for the Aquatics."] as const;
const KERB = ["The light is red. Even for you.", "I once waited here so long I made a friend.", "Forty light-years, and they still wait for the little man to turn green.", "Go on, walk on red. The pigeons are watching."] as const;
const THANKS = ["Thank you! You stopped. I will tell my mother.", "A driver who stops. Now I have seen everything.", "Bless your brakes!", "You are a good one."] as const;
const NEAR = ["Hey! I am walking here, and so are my ancestors!", "Sidewalk! That was a sidewalk!", "Who gave you a license? Which planet?", "My whole life just passed me. It was mostly laundry.", "Learn to drive that thing!", "I have a dentist appointment and I plan to make it!"] as const;
const DOWN = ["Ow. I felt that in a past life.", "I am fine. Everybody look away.", "I am writing a letter about this.", "That is going in my diary.", "Was that necessary? Be honest."] as const;
const LOOKS = ["Nice costume. It is a costume, right?", "Act normal. It is looking at us.", "Excuse me, are you with the tour?", "Your eyes are the size of my apartment.", "I am not staring. I am admiring.", "My kid has a poster of you. Or your uncle."] as const;
const CHASE = ["Patrol! Everybody look innocent!", "Run! Or do not. I am not your lawyer.", "I saw nothing, and I saw it very clearly.", "They went that way! No, the other that way!", "This is why I take the train."] as const;
const SHIP = ["Did you see that? Tell me you saw that!", "Low flying. Very low. My hat!", "Is that the new model?", "Somebody film it. And hold the phone straight this time."] as const;
const CALLS = [
  ["Hi, yes, I am on my way.", "No, a real one. With lights.", "Mom. Mom. It waved."], ["I cannot come in today.", "What kind of sick? The floating kind."], ["So I said, if you can read minds, guess what I want for dinner.", "Noodles. It was noodles."],
  ["You are breaking up.", "No, the call. Well. Also us."], ["I left the car on the roof.", "I did not leave it there. It was left there."], ["He says he is from Lyra.", "I know. They all say that."], ["Yes, I would like to report a hole in the sky.", "Medium. Medium to large."],
] as const;
/** Two people who stop for a word with each other. */
const DUETS: readonly (readonly string[])[] = [
  ["Do you believe in aliens?", "I am one.", "So that is a yes?"], ["I found a door in my basement.", "Everybody has a door in their basement.", "Mine is warm."], ["How was the trip?", "Long. Forty light-years, one armrest."],
  ["You look tired.", "I was awake in two places."], ["They say there is a city under the ice.", "They say there is parking downtown. I believe the ice."], ["Did you feed the cat?", "We do not have a cat.", "Then who did I feed?"],
  ["I am thinking of moving to Mars.", "For the quiet?", "For the rent."], ["What is that thing in the sky?", "A weather balloon.", "It is honking."], ["My therapist is telepathic.", "Does it help?", "It is fast."], ["Is the Federation here to help us?", "They brought forms.", "So, no."],
  ["I dreamed about a pyramid again.", "What did it want?", "An elevator."],
  ["I think my neighbor is from Orion.", "Loud?", "No. Quiet. That is how I know."], ["Do you trust the Federation?", "I trust their uniforms.", "They do have nice buttons."], ["I saw your brother yesterday.", "I do not have a brother.", "He said you would say that."],
  ["If you could go anywhere?", "Home.", "You live right there.", "Not that one."], ["They found water on Mars.", "I found water in my kitchen ceiling.", "Are you going to study it?"], ["My dog barked at the sky all night.", "What did the sky say?", "It left."],
  ["Is it true you were on board?", "Only for a minute.", "How was it?", "Carpet. Everywhere."], ["What time is it?", "Here, or there?", "Forget I asked."], ["I am learning telepathy.", "I know.", "Show-off."], ["Did you read the report?", "Most of it was black lines.", "Best part, those lines."], ["You still have my ladder.", "You still have my time machine.", "I gave that back tomorrow."],
];
/** A talk or a call you have not just heard. */
const fresh = (l: readonly (readonly string[])[], r: () => number, said: readonly string[]) => { let q = one(l, r); for (let i = 0; i < 8 && said.includes(q[0]); i++) q = one(l, r); return q; };
export const duet = (r: () => number, said: readonly string[] = []) => fresh(DUETS, r, said);
export const call = (r: () => number, said: readonly string[] = []) => fresh(CALLS, r, said);
/** Everybody has a day: work in the light, home in the dark. */
const DAY = (job: string) => [`On my way to work. Somebody has to be the ${job}.`, `Ten minutes of sun, then I am a ${job} again.`, `Ask any ${job}: Mondays are not from this planet.`], EVENING = (job: string) => [`Done for today. Nobody claps for the ${job}.`, `Home, shoes off, and no more ${job} until tomorrow.`];
export type Cue = "idle" | "kerb" | "thanks" | "near" | "down" | "chase" | "ship" | "bad" | "friend" | "report";
/** One short line for a moment. `did` is what they remember. */
export function bark(cue: Cue, q: Soul, s: Scene, did: Did | null = null): string {
  const r = s.r; if (cue === "kerb") return one(KERB, r); if (cue === "thanks") return one(THANKS, r); if (cue === "near") return one(NEAR, r); if (cue === "down") return one(DOWN, r); if (cue === "chase") return one(CHASE, r); if (cue === "ship") return one(SHIP, r);
  if (cue === "report") return one(["I am calling the patrol!", "I saw that! I am calling it in!", "Hello? Yes. It is happening again."], r);
  if (cue === "bad") return one(did === "car" ? ["That is the one who took my car!", "I still take the bus because of you."] : did === "lifted" ? ["Oh no. The one who makes me fly.", "My feet stay on the ground today. Understood?"] : did === "blast" ? ["Not you. My ears still ring.", "I just got my hair flat again."] : ["You. I remember you.", "I know that face. My knee knows it too.", "Cross the street. It is that one again."], r);
  if (cue === "friend") return one(["Hey! There you are!", "My favorite stranger!", "You again! Good.", "Look who it is!"], r);
  const k = r(); if (!q.alien && k > 0.87) return one((s.night ? EVENING : DAY)(q.job), r); if (q.alien && k < 0.6) return one(VISITOR, r); if (s.alien && !q.alien && k < 0.22) return one(LOOKS, r); if (s.wet && k < 0.45) return one(RAIN, r); if (s.night && k < 0.5) return one(NIGHT, r); return one(IDLE[q.trait], r);
}

// ——— when you stop and talk ———
const since = (days: number) => (days === 0 ? "earlier today" : days === 1 ? "yesterday" : days < 7 ? `${days} days ago` : "a while ago");
const SELF: Partial<Record<Did, (d: number) => string>> = {
  hit: (d) => `You ran into me ${since(d)}. With a car. I landed on a hot dog stand.`, lifted: (d) => `You picked me up ${since(d)}. With your mind. I left my stomach up there.`, car: (d) => `That was my car ${since(d)}. I had just cleaned it.`, blast: (d) => `You blew me across the street ${since(d)}. I still find leaves in my pockets.`,
  saw: (d) => `I saw what you did ${since(d)}. I have not decided if I am talking to you.`, kind: (d) => `You said something nice to me ${since(d)}. I have been telling everybody.`, helped: (d) => `You helped me out ${since(d)}. I do not forget that.`, waited: () => "You are the one who stops for people. They should put you on a stamp.", sorry: (d) => `You said sorry ${since(d)}. I am working on believing it.`,
};
const HEARD: Partial<Record<Did, string>> = {
  hit: "Are you the one who drives on the sidewalk? People talk.", lifted: "My neighbor says you throw people. Keep your hands where I can see them. Your mind, too.", car: "Somebody is taking cars around here. You would not know anything about that.", blast: "There was a bang down the street. Everyone describes somebody a lot like you.", saw: "There are stories about you going around.",
  helped: "You are the one who helps people. The whole block knows.", kind: "I heard you are all right. That is high praise here.", waited: "They say you stop for people at the crossing. I did not believe it.",
};
const HELLO: Record<Trait, readonly string[]> = {
  joker: ["Take me to your leader. No? Worth a try.", "Before you ask: yes, this is my real face."], knower: ["You look like somebody who asks questions. Good.", "Sit down. Well, stand. I have something for you."], gossip: ["Come closer. Not that close.", "You did not see me, and I have a lot to tell you."],
  grump: ["What now?", "If you are selling something, I am from another galaxy."], dreamer: ["I had a feeling somebody would stop.", "Have we met? In a dream, maybe?"], sweet: ["Hello, you. How is your day?", "Oh good, a friendly face. I think it is a face."],
};
/** The first thing somebody says when you walk up to them. */
export function greet(q: Soul, o: { like: number; why: "self" | "heard" | "none"; did: Did | null; met: number; days: number }, s: Scene): string {
  if (o.why === "self" && o.did && SELF[o.did]) return SELF[o.did]!(o.days); if (o.why === "self" && o.met > 0) return o.days === 0 ? one(["Back already? I like that.", "You again. Did I drop something?"], s.r) : `I remember you. We talked ${since(o.days)}.`;
  if (o.why === "heard" && o.did && HEARD[o.did]) return HEARD[o.did]!; return one(HELLO[q.trait], s.r);
}
/** Too angry to talk. */
export const refuse = (r: () => number) => one(["No. Not after what you did.", "I have nothing to say to you. Except that.", "Say you are sorry first. And mean it."], r);
export const thank = (again: boolean, r: () => number) => (again ? one(["You already said that. Say it again tomorrow.", "Once a day is enough. I blush easily."], r) : one(["Well. That made my week.", "Nobody has said that to me since the eclipse.", "Now I have to be nice to somebody too. That is how it works."], r));
export const forgive = (like: number, r: () => number) => (like > -15 ? one(["All right. We are fine. Watch where you are going.", "Accepted. My knee accepts it too."], r) : one(["That helps a little. A little.", "I hear you. Give it time."], r));
export const NICE = ["Great style", "You have kind eyes", "I like your walk"] as const;

// ——— what they know ———
export type Fact = { text: string; /** Where to read on. */ exhibit: Exhibit; /** It stands in this very world. */ here: boolean };
/** Something that is on record, and what people say beyond that. First the things you have not seen yet, and the ones near by. */
export function fact(w: WorldKey, seen: (e: Exhibit) => boolean, r: () => number, last: string | null = null): Fact {
  const ok = EXHIBITS.filter((e) => e.key !== last), near = ok.filter((e) => e.world === w && !seen(e)), all = near.length && r() < 0.75 ? near : ok, e = one(all, r), cut = (t: string) => t.match(/^.*?[.!?](?=\s[A-Z]|$)/)?.[0] ?? t;
  return { text: r() < 0.5 ? `${e.title}. On record: ${cut(e.record)}` : `${e.title}. People say: ${cut(e.claim)}`, exhibit: e, here: e.world === w };
}
const WIND = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"] as const;
/** The name of a direction. North is up on the map, which is minus z. */
export const wind = (dx: number, dz: number) => WIND[Math.round(((Math.atan2(dx, -dz) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
export const glowing = (m: number, dir: string) => `I keep seeing a green glow about ${Math.max(20, Math.round(m / 10) * 10)} meters ${dir} of here. I called somebody about it. They said there is no such number.`;

// ——— what they want ———
const THINGS = [["a lunch box that hums", "It hums in B flat. Do not hum back."], ["a cactus in a raincoat", "It is not from here. Be polite to it."], ["a box marked NOT A BOX", "Do not ask. I asked. I still hear the answer."], ["my grandmother's radio", "It only gets one station, and the station is in 1961."], ["a jar of moon dust", "It is probably flour. Probably."], ["a very calm goldfish", "He has seen things. Drive gently."], ["a cake that says SORRY ABOUT THE ROOF", "It is a long story. It is a short roof."], ["a map with one street too many", "Somebody over there is waiting for that street."]] as const;
export type Favour = { thing: string; line: string };
export const favour = (r: () => number): Favour => { const [thing, line] = one(THINGS, r); return { thing, line }; };
export const BUSY = "You already have a job to do. Finish it, then come back to me.";
