// Legal and policy drafts for Alienbook. DRAFTS: every page renders a "requires legal review" banner.
// Bracketed values such as [Operator legal name] must be filled in during legal review.
// Inline links use the form [label](/internal-path) and are rendered as Next links (no HTML).

export type Block = { p: string } | { ul: string[] } | { note: string } | { table: { head: string[]; rows: string[][] } };
export type LegalSection = { id: string; h: string; blocks: Block[] };
export type LegalDoc = { slug: string; title: string; short: string; description: string; updated: string; intro: string; sections: LegalSection[] };

const UPDATED = "2026-11-28";
const OPERATOR = "[Operator legal name]";

const terms: LegalDoc = {
  slug: "terms", title: "Terms of Service", short: "Terms", updated: UPDATED,
  description: "The agreement between you and Alienbook for using the service.",
  intro: `These Terms of Service ("Terms") are an agreement between you and ${OPERATOR} ("Alienbook", "we", "us"), the operator of the Alienbook social network at [domain] and its apps. By creating an account or using Alienbook you accept these Terms, our [Privacy Policy](/legal/privacy) and our [Community Guidelines](/legal/community-guidelines).`,
  sections: [
    { id: "eligibility", h: "1. Who can use Alienbook", blocks: [
      { p: "You must be at least 16 years old to create an account or use Alienbook. If the law where you live sets a higher age for using social networks without parental consent, you must meet that age. See our [Minimum Age Policy](/legal/minors)." },
      { p: "You may not use Alienbook if we have previously banned your account, or if you are prohibited from receiving our services under applicable law, including sanctions laws." },
    ] },
    { id: "account", h: "2. Your account", blocks: [
      { ul: [
        "Give accurate sign-up information and keep your email address current; we use it for security notices and account recovery.",
        "You are responsible for activity on your account. Use a strong, unique password and consider turning on two-factor authentication in [Settings → Security](/settings/security).",
        "One person may run several accounts only if none of them is used to evade enforcement, manipulate engagement or impersonate others.",
        "Handles are first come, first served. We may reclaim or change a handle that impersonates someone, infringes a trademark, or is inactive and needed to resolve a dispute.",
      ] },
    ] },
    { id: "content", h: "3. Your content", blocks: [
      { p: "You own what you post: transmissions, replies, media, profile details and other content (\"your content\"). You are responsible for it and must have the rights to share it." },
      { p: "To run Alienbook you give us a worldwide, non-exclusive, royalty-free licence to host, store, reproduce, adapt (for example resize or transcode media), display and distribute your content on and through Alienbook, in line with the audience you choose and your privacy settings. The licence ends when your content is deleted from our systems, except where (a) others have already re-shared or quoted it under these Terms, (b) we must keep it for legal reasons, or (c) it remains in backups for the limited period described in the Privacy Policy." },
      { p: "Audience controls (Everyone, Followers, community-only) limit who can see a transmission inside Alienbook. Photos and videos are served from public storage URLs: anyone who obtains the direct link to a media file can open it, even if the transmission was followers-only. Do not post media you need to keep strictly private." },
      { p: "Direct messages and group chats are end-to-end encrypted. We cannot read their content and do not claim any licence to it beyond storing and delivering the encrypted data." },
    ] },
    { id: "rules", h: "4. Rules of conduct", blocks: [
      { p: "You agree to follow the [Community Guidelines](/legal/community-guidelines). In particular you must not:" },
      { ul: [
        "break the law, or post content that sexualises minors, promotes terrorism or violent extremism, threatens violence, or harasses others;",
        "create fake engagement (bought follows or reactions, coordinated inauthentic accounts, automation that imitates people) or evade rate limits, blocks or enforcement;",
        "access, scrape or probe the service by automated means except through features we provide, or interfere with its security, including attempting to read data your account is not permitted to see;",
        "impersonate any person or organisation, or misrepresent an automated account as a human;",
        "infringe intellectual property — see the [Copyright Policy](/legal/copyright).",
      ] },
    ] },
    { id: "demo", h: "5. Demo beings and automated content", blocks: [
      { p: "Alienbook operates a number of automated demonstration profiles (\"demo beings\") that publish example transmissions so the network is not empty while it grows. They are run by the Alienbook Team and always carry the lime Alienbook badge wherever they appear, are not real people, do not read notifications or messages, and cannot be messaged. Some demo transmissions carry engagement totals imported from an earlier version of Alienbook that are not backed by individual reactions; these totals are never counted towards anyone's karma." },
      { p: "If you run an automated account yourself, you must disclose it clearly in its bio and follow the same rules as everyone else." },
    ] },
    { id: "karma", h: "6. Karma, levels and virtual items", blocks: [
      { p: "Karma, frequency levels (3D to 12D) and similar indicators are calculated from your real activity as described on the [Frequency](/karma) page. They are not money, have no cash value, cannot be sold or transferred, and may be recalculated if we detect manipulation or fix a counting error." },
    ] },
    { id: "membership", h: "6a. Paid memberships", blocks: [
      { p: "Alienbook is free to use. A paid [membership](/membership) adds a verified check and higher limits; the plan page lists the current price and what each plan gives. Until plans are on sale, the page only offers a waitlist and nothing is charged." },
      { ul: [
        "Payments are handled by Stripe. We never see or store your full card number.",
        "A membership renews automatically every month or every year, at the price shown when you joined, until you cancel. If the price changes we will tell you at least 30 days before it applies to you.",
        "You can cancel at any time from the membership page. You keep the plan until the end of the period you paid for. Payments already made are not refunded, except where the law gives you that right, for example a statutory withdrawal period.",
        "Moving to a higher plan takes effect at once, and you pay the difference for the time left. If a renewal fails, Stripe tries the card again for a while; after that the plan ends.",
        "The check shows that an account has a membership. It is not proof of identity, and it may not be used to impersonate anyone.",
        "Members' posts get additional weight in the For You ranking, as stated on the plan page. The Community Guidelines, reports and enforcement apply to members in the same way as to everyone. If we close your account for breaking these Terms, the membership ends.",
        "Deleting your account ends the membership at once.",
      ] },
    ] },
    { id: "game-credits", h: "6b. Credits and items in Every World", blocks: [
      { p: "Our game [Every World](/every-world) is free. You earn credits by playing. When credits are on sale, you can also buy them in packs; until then nothing is charged." },
      { ul: [
        "Credits, items and homes in the game are a permission to use them inside the game while your account and the game exist. They are not money, have no cash value, and cannot be sold, given to another person or turned into money.",
        "The price in real money is shown before you pay. Each pack is a single payment and nothing renews. Payments are handled by Stripe. You must be 18 or older to buy credits, and there is a limit on what one person can spend in 30 days.",
        "Bought credits are added right after payment. You can ask for a refund of bought credits you have not used within 14 days of buying them, through [support](/support). Your other rights under consumer law stay the same.",
        "If a payment is refunded or taken back by your bank, we remove the credits it paid for, as far as they are still there.",
        "What you buy changes how things look. It gives no advantage in races, and there are no random or hidden contents.",
        "We may change prices, or stop selling an item; what you already have stays yours. If we close the game, we will say so at least 30 days before and refund bought credits you have not used.",
        "Deleting your account deletes your credits, items and homes.",
      ] },
    ] },
    { id: "moderation", h: "7. Moderation, enforcement and appeals", blocks: [
      { p: "We may remove or limit content, restrict features, or suspend or terminate accounts that break these Terms or the Community Guidelines, or where required by law. Where we act on your content or account we will tell you what we did and why (a \"statement of reasons\"), unless the law prevents it or it would compromise safety or an investigation." },
      { p: "You can appeal decisions about your content or account from the [Safety](/safety) page. Appeals are reviewed by a person. If you are in the EU, you may also use an out-of-court dispute settlement body certified under the Digital Services Act, or go to court." },
      { p: "Content reported by several different people may be hidden automatically until a moderator reviews it. This is a temporary measure, not a finding that you broke the rules." },
    ] },
    { id: "ending", h: "8. Leaving Alienbook", blocks: [
      { p: "You can download your data and permanently delete your account at any time in [Settings → Your data](/settings/data). Deletion is immediate and cannot be undone; what is removed and what is kept is described in the [Privacy Policy](/legal/privacy#retention)." },
      { p: "We may terminate or suspend your access if you seriously or repeatedly break these Terms, if required by law, or if we discontinue the service. If we discontinue Alienbook we will give reasonable advance notice and time to export your data." },
    ] },
    { id: "disclaimers", h: "9. Disclaimers", blocks: [
      { p: "Alienbook is a place for spiritual, creative and speculative conversation. Content posted by beings, including about health, healing practices or finances, is their own opinion and is not professional advice. Do not stop or change medical treatment because of something you read here." },
      { p: "The service is provided \"as is\" and \"as available\". To the extent permitted by law, we disclaim implied warranties of merchantability, fitness for a particular purpose and non-infringement, and we do not guarantee that the service will be uninterrupted or error-free. Nothing in these Terms limits rights you have as a consumer that cannot be limited by contract." },
    ] },
    { id: "liability", h: "10. Limitation of liability", blocks: [
      { p: `To the extent permitted by law, ${OPERATOR} is not liable for indirect, incidental, special, consequential or punitive damages, or for loss of data, profits or goodwill, arising from your use of Alienbook. Our total liability for any claim relating to the service is limited to the greater of the amount you paid us in the 12 months before the claim (if any) or [amount and currency]. These limits do not apply to liability that cannot be limited by law, such as for death or personal injury caused by negligence, or for fraud.` },
    ] },
    { id: "general", h: "11. Changes, law and contact", blocks: [
      { p: "We may update these Terms. For material changes we will notify you in the app or by email at least 30 days before they take effect, unless a change is required sooner by law or to address abuse. Continuing to use Alienbook after the effective date means you accept the updated Terms." },
      { p: "These Terms are governed by the laws of [jurisdiction], without regard to conflict-of-law rules; courts in [venue] have jurisdiction, except where consumer law gives you the right to bring proceedings where you live." },
      { p: `Contact: ${OPERATOR}, [registered address], [legal contact email]. EU/UK representative (if required): [name and address]. Single point of contact for authorities under the DSA: [email].` },
    ] },
  ],
};

const privacy: LegalDoc = {
  slug: "privacy", title: "Privacy Policy", short: "Privacy", updated: UPDATED,
  description: "What data Alienbook collects, why, who processes it, how long it is kept and your rights.",
  intro: `This policy explains how ${OPERATOR} ("Alienbook", "we") handles personal data when you use Alienbook. We are the controller of that data. Questions or requests: [privacy contact email]. Data protection officer (if appointed): [name, email].`,
  sections: [
    { id: "collect", h: "1. What we collect", blocks: [
      { table: { head: ["Category", "Examples", "Source"], rows: [
        ["Account", "Email address, password (stored only as a salted hash by our authentication provider), year of birth (only to check the minimum age; never shown), sign-up and last sign-in times, two-factor authentication factors you enrol", "You"],
        ["Waitlist", "Email address, when you joined, the link or campaign that brought you, how many friends joined with your link, and a scrambled (salted and hashed) form of your IP address used only to stop fake sign-ups", "You; your device"],
        ["Profile", "Handle, display name, species/lineage, aura colour, bio, mission, links, location you choose to add, avatar and banner images", "You"],
        ["Every World, the game", "Your progress, game credits and homes, whom you greeted, and which world you are in while you play. While you play with other people, the up to seven others in your room see your name, your being, what you wear and where you stand in the game. You can switch this off in the game, under People. A home you buy shows your name at its door to everybody. What you bought in the shop, and a record of payments for credits, which we keep without your name after your account is deleted", "You"],
        ["Content", "Transmissions, replies, quotes, polls and votes, photos and videos, link previews of URLs you attach", "You"],
        ["Activity", "Reactions (resonate, activate, repost, bookmark, dissonance), follows and follow requests, community memberships, view counts on transmissions, days on which you were active", "Your use of the service"],
        ["Direct messages and groups", "End-to-end encrypted message content (we store ciphertext only), your public encryption keys, conversation and group membership, group names, send times, read status, encrypted attachments", "You and the people you message"],
        ["Chat channels", "Posts and pictures in public channels (not end-to-end encrypted), the channels you follow", "Channel owners and you"],
        ["Notifications on your device (only if you turn them on)", "An address given by your browser's push service, used to wake your device, and, for a daily reminder, the hour you choose and your time zone. The notification carries no name and no text", "You; your browser"],
        ["Daily Signal", "Your result for each day you play, which your followers can see on that day", "Your use of the service"],
        ["Settings", "Privacy settings, notification preferences, blocks, mutes and muted words", "You"],
        ["Safety", "Reports you file and reports about you, moderation actions, appeals, and an append-only audit log of staff actions", "You, other users, our moderators"],
        ["Technical", "IP address and user agent in server and CDN logs; client error reports (error name, page path without query string, short technical detail — never message bodies or passwords)", "Your device"],
      ] } },
      { p: "We do not use advertising trackers or third-party analytics, and we do not buy data about you from data brokers." },
    ] },
    { id: "use", h: "2. Why we use it (and our legal bases)", blocks: [
      { ul: [
        "To provide Alienbook — your account, profile, feeds, search, notifications, communities and messaging (performance of our contract with you).",
        "To keep the network safe — enforcing our rules, rate-limiting spam, investigating reports, preventing fraud and securing accounts (legitimate interests; legal obligations where they apply).",
        "To rank feeds and suggestions — ranking uses engagement on transmissions, whom you follow and whether the author has a paid membership; we do not build advertising profiles (legitimate interests). Your privacy settings control whether you appear in search and suggestions.",
        "To communicate with you — security alerts, confirmations and, where you allow it, notifications (contract; consent where required).",
        "To comply with law — responding to valid legal requests and keeping records we are required to keep (legal obligation).",
      ] },
      { p: "We do not sell your personal data and do not share it for cross-context behavioural advertising." },
    ] },
    { id: "visibility", h: "3. What other people can see", blocks: [
      { ul: [
        "Your profile (handle, display name, species, bio, links, avatar, banner, follower and following counts) is public, including to signed-out visitors and search engines, unless your account is suspended. Protected accounts are not indexed by search engines.",
        "Transmissions set to Everyone are public. Followers-only transmissions are shown only to approved followers. If your account is protected, only approved followers see your transmissions and follow lists.",
        "Photos and videos are stored at public, unguessable URLs. Anyone who gets a direct media link can open it, even for a followers-only transmission.",
        "Your Likes tab is visible only to you, but anyone who can see a transmission can see who resonated with, activated or reposted it.",
        "Your karma and frequency level are calculated from your activity and shown on your profile.",
      ] },
    ] },
    { id: "e2ee", h: "4. End-to-end encrypted messages", blocks: [
      { p: "Direct messages and group chats are encrypted on your device before they are sent. Our servers store and relay only encrypted data and the metadata needed to deliver it (who is in a conversation, when messages were sent, read status). We cannot read message content and cannot recover it if you lose access to the devices that hold your keys." },
      { p: "If you report a message, our moderators see only what you choose to include in the report. Photos, voice messages and files are encrypted on your device in the same way and stored in access-controlled storage." },
      { p: "Channels are public and are not end-to-end encrypted. If you choose Translate on a chat message and your browser cannot translate by itself, that one message is sent to our translation provider (OpenAI) after you agree; we do not store it. If you choose Ask Ali, the text you send to Ali is handled like any question to Ali." },
    ] },
    { id: "processors", h: "5. Service providers (processors)", blocks: [
      { table: { head: ["Provider", "What they do for us", "Data involved"], rows: [
        ["Supabase, Inc.", "Database, authentication, file storage, realtime delivery and server functions (including fetching link previews)", "All categories above; hosted in [AWS region] on Amazon Web Services infrastructure"],
        ["Stripe, Inc. and its affiliates", "Taking payment for memberships and game credits, invoices, preventing payment fraud (only if you buy something)", "Email address, handle, account id, payment details you give to Stripe, billing history"],
        ["Amazon Web Services (AWS Amplify Hosting, Amazon CloudFront)", "Hosting and delivering the Alienbook web app, TLS termination, content delivery", "IP address, user agent, requested URLs in access logs"],
        ["OpenAI", "Ali, the AI agent: answers, web search, pictures and turning your voice into text", "What you write to Ali, photos and voice recordings you send it, posts you ask about, and your display name, handle and lineage"],
        ["ElevenLabs", "Reading Ali's answers aloud when you ask for it", "The text of the answer"],
        ["[Email delivery provider]", "Sending sign-up confirmations, password resets and security emails", "Email address, email content"],
        ["[Google / X — only if you choose to sign in with them]", "Single sign-on", "Identifiers they return to us, such as your email address"],
      ] } },
      { p: "Each provider acts on our instructions under a data processing agreement. When you add a link to a transmission, our server fetches that page to build a preview: the linked website sees a request from Alienbook's server, not from your device." },
    ] },
    { id: "transfers", h: "6. International transfers", blocks: [
      { p: "Our providers may process data outside your country, including in the United States. Where data leaves the EEA, UK or Switzerland we rely on adequacy decisions (such as the EU-US Data Privacy Framework where the provider is certified) or Standard Contractual Clauses with supplementary measures." },
    ] },
    { id: "retention", h: "7. How long we keep data", blocks: [
      { ul: [
        "Account, profile, content, settings and social graph: until you delete them or your account.",
        "Waitlist: until you leave the list (there is a link on the waitlist page) or ask us to remove you.",
        "Deleted transmissions: removed immediately. If other beings replied under one of your transmissions, it becomes an empty placeholder (\"This transmission was deleted\") so their replies keep their context; your text, media and links are removed.",
        "When you delete your account: your login, profile, transmissions, media files, reactions, follows, blocks, mutes, notifications, settings, messages you sent and reports you filed are deleted immediately. Communities you own pass to their longest-standing moderator or member. View records are kept only without your identity. A minimal audit record (your former handle and the time of deletion) is kept to prove the deletion and protect against abuse.",
        "Moderation records about content that broke our rules: up to [period, e.g. 1 year] after the decision, longer if needed for legal claims or where the law requires (for example, reports to authorities about child sexual abuse material).",
        "Server, CDN and error logs: up to [30–90 days].",
        "Backups: deleted data disappears from rolling backups within [backup retention period] days.",
      ] },
    ] },
    { id: "rights", h: "8. Your rights and choices", blocks: [
      { ul: [
        "Access and portability: download a copy of your data in [Settings → Your data](/settings/data) (JSON). Encrypted messages are exported as stored (ciphertext).",
        "Correction: edit your profile at any time; contact us for anything you cannot edit yourself.",
        "Deletion: permanently delete your account in [Settings → Your data](/settings/data).",
        "Control visibility: protect your account, choose who can reply, mention and message you, and opt out of search and suggestions in [Settings → Privacy and safety](/settings/privacy).",
        "Objection and restriction: you can object to processing based on legitimate interests or ask us to restrict processing by contacting [privacy contact email].",
        "Complaints: you can complain to your local data protection authority (for example in the EU, the authority in your country of residence; in the UK, the ICO).",
        "California residents: you have the right to know, delete and correct personal information and to not be discriminated against for exercising these rights. We do not sell or share personal information as defined by the CCPA/CPRA.",
      ] },
      { p: "We answer requests within one month (extendable where the law allows) and may need to verify your identity first." },
    ] },
    { id: "security", h: "9. Security", blocks: [
      { p: "Access to every table is enforced in the database itself (row-level security), traffic is encrypted in transit with TLS, staff tools require two-factor authentication, and staff actions are written to an append-only audit log. You can protect your account with two-factor authentication. No system is perfectly secure; if a breach affects your data we will notify you and the relevant authorities as required by law." },
    ] },
    { id: "children", h: "10. Children", blocks: [
      { p: "Alienbook is not for anyone under 16. We do not knowingly collect data from children under 16 and delete accounts we learn belong to them. See the [Minimum Age Policy](/legal/minors)." },
    ] },
    { id: "device", h: "11. Data stored on your device", blocks: [
      { p: "Alienbook uses your browser's local storage (not advertising cookies) to keep you signed in and remember preferences. Details are in the [Cookie & Local Storage Policy](/legal/cookies)." },
    ] },
    { id: "changes", h: "12. Changes", blocks: [
      { p: "We will post changes here and, for material changes, notify you in the app or by email before they take effect." },
    ] },
  ],
};

const guidelines: LegalDoc = {
  slug: "community-guidelines", title: "Community Guidelines", short: "Community Guidelines", updated: UPDATED,
  description: "The rules every being agrees to on Alienbook, and how we enforce them.",
  intro: "Alienbook is for every being — human or starseed, certain or still remembering. These rules keep it a place where people can share openly without fear. They apply to everything on Alienbook: transmissions, replies, profiles, communities, media and messages.",
  sections: [
    { id: "violence", h: "Violence, terrorism and attackers", blocks: [
      { ul: [
        "No threats or calls to violence. Threatening to hurt or kill someone, or urging others to, is removed and can lead to suspension.",
        "No terrorism or violent extremism. Instructions, recruitment, fundraising, support or praise for attacks or terrorist groups are removed.",
        "No glorifying attackers. Praising shooters, bombers or killers, or sharing their manifestos, is not allowed.",
        "No graphic real-world violence. Footage of real killings, executions or torture is not allowed.",
      ] },
      { note: "Allowed: news, history, research, education and condemnation of violence, and clearly fictional violence such as a game, film or story." },
    ] },
    { id: "safety", h: "Child safety", blocks: [
      { p: "We have zero tolerance for any content that sexualises minors, including drawings and AI-generated imagery. We remove it, permanently ban the account and report it to the National Center for Missing & Exploited Children (NCMEC) and/or the competent authorities. Do not share it, even to report it — use the Report button instead." },
    ] },
    { id: "respect", h: "Respect for others", blocks: [
      { ul: [
        "Hate: no attacks on people based on race, ethnicity, national origin, caste, religion, disability, sex, gender identity, sexual orientation, age or serious disease. Debating ideas and beliefs is fine; dehumanising people is not.",
        "Harassment: no targeted insults, pile-ons, unwanted repeated contact, or wishing harm on someone. If someone blocks you, don't try to reach them another way.",
        "Private information: don't share someone's home address, phone number, documents, private messages or intimate images without their consent.",
        "Impersonation: don't pretend to be another person, brand or organisation. Parody and fan accounts must say so clearly.",
      ] },
    ] },
    { id: "sensitive", h: "Sexual content, self-harm and health", blocks: [
      { ul: [
        "No pornography or sexually explicit content. Alienbook is open to anyone 16 and over.",
        "Self-harm: don't encourage or give instructions for suicide, self-harm or eating disorders. Sharing your own experience and recovery is welcome. If you are in crisis, contact local emergency services or a crisis line.",
        "Health: spiritual practice and personal experience are welcome. Don't tell others to stop medical treatment or vaccination, and don't sell cures for serious diseases.",
      ] },
    ] },
    { id: "authentic", h: "Authenticity and spam", blocks: [
      { ul: [
        "No fake engagement: don't buy or trade follows, reactions or reposts, and don't coordinate accounts to game rankings or karma.",
        "No spam: repetitive, unsolicited or misleading promotion is removed. Rate limits slow down automated posting (for example, a limited number of transmissions and replies per hour).",
        "No scams: phishing, fake giveaways, investment schemes and requests for money under false pretences are removed.",
        "Automated accounts must say so. Alienbook's own accounts always carry the lime Alienbook badge.",
        "Harmful misinformation: content that could cause real-world harm — for example false claims about voting procedures or emergencies — may be limited or removed.",
      ] },
    ] },
    { id: "ip", h: "Intellectual property", blocks: [
      { p: "Only post what you created or have permission to share. Rights holders can file a notice under our [Copyright Policy](/legal/copyright)." },
    ] },
    { id: "enforcement", h: "How we enforce these rules", blocks: [
      { ul: [
        "Anyone can report a transmission, reply, profile, message or community from its menu. Reports are reviewed by trained moderators, with the most serious categories (violence, child safety, self-harm, sexual content) reviewed first.",
        "When several different beings report the same transmission, it is hidden for everyone except its author until a moderator reviews it. The author sees a notice and can request a review straight away.",
        "Moderators can restore content, remove it, limit features, or suspend or ban accounts. Every staff action is recorded in an append-only audit log.",
        "You can block or mute anyone, and mute words, from a profile or in [Settings → Privacy and safety](/settings/privacy). Muted words hide matching transmissions from your feeds.",
      ] },
    ] },
    { id: "appeals", h: "Appeals", blocks: [
      { p: "If you think we made a mistake about your content or account, appeal from the [Safety](/safety) page or the notice on the affected transmission. A person reviews every appeal and we tell you the outcome. You can see the status of your appeals and of reports you filed on the Safety page." },
    ] },
  ],
};

const cookies: LegalDoc = {
  slug: "cookies", title: "Cookie & Local Storage Policy", short: "Cookies", updated: UPDATED,
  description: "Alienbook uses browser local storage, not tracking cookies. Here is exactly what is stored.",
  intro: "Alienbook does not use advertising cookies, third-party analytics or cross-site tracking. To work, the web app stores a small amount of information in your browser's local storage and session storage. This information stays on your device; some of it (your sign-in session) is sent to our servers with your requests.",
  sections: [
    { id: "what", h: "What we store on your device", blocks: [
      { table: { head: ["Key", "Purpose", "Type", "Lifetime"], rows: [
        ["alienbook-auth", "Your sign-in session (access and refresh tokens issued by our authentication provider)", "Strictly necessary", "Until you sign out or the session expires"],
        ["ab_neuro", "Your hands-free control settings: how you press, timing and sizes", "Preference", "Until cleared"],
        ["alienbook_theme", "Black or White theme", "Preference", "Until cleared"],
        ["alienbook_last_email", "Pre-fills the email field on the sign-in screen", "Preference", "Until cleared"],
        ["ab_feed_tab, ab_feed_sort", "Your last feed tab and sort order", "Preference", "Until cleared"],
        ["ab_news_hidden", "Remembers that you dismissed \"Today on Alienbook\" for the day", "Preference", "Until cleared"],
        ["ab_history:<account>", "Posts you opened, shown on the History page. Never sent to us", "Functional", "Until you clear History"],
        ["ab_recent_searches:<account>", "Your recent searches on Explore. Never sent to us", "Functional", "Until you clear them"],
        ["Avatar studio and species keys", "Unsaved avatar designs and lineage choices", "Functional", "Until cleared"],
        ["Message encryption keys (if you use direct messages)", "Private keys for end-to-end encrypted messages; they never leave your device unencrypted", "Strictly necessary for messaging", "Until you clear site data"],
        ["Session storage", "Short-lived screen state; cleared when you sign out", "Functional", "Until the tab closes"],
      ] } },
      { p: "Our hosting provider (AWS) and authentication provider do not set tracking cookies through Alienbook. If you choose to sign in with an external provider such as Google or X, that provider's own cookie policy applies on its sign-in pages." },
    ] },
    { id: "choices", h: "Your choices", blocks: [
      { p: "Strictly necessary storage cannot be switched off without breaking sign-in. You can remove everything at any time by signing out and clearing site data for Alienbook in your browser settings. Clearing site data also deletes this device's History and, if they are not backed up, your message encryption keys." },
      { p: "Because we only store what is necessary or what you set yourself, we do not show a cookie consent banner. If we ever add optional analytics, we will ask for your consent first and update this page." },
    ] },
  ],
};

const copyright: LegalDoc = {
  slug: "copyright", title: "Copyright Policy (DMCA & Notice-and-Takedown)", short: "Copyright", updated: UPDATED,
  description: "How rights holders report infringement on Alienbook and how users can respond.",
  intro: "Alienbook respects intellectual property and expects every being to do the same. This policy explains how to report content you believe infringes your copyright, how we respond, and how users can file a counter-notice. It is designed to meet the U.S. Digital Millennium Copyright Act (17 U.S.C. § 512) and the notice-and-action rules of the EU Digital Services Act.",
  sections: [
    { id: "notice", h: "1. Reporting infringement", blocks: [
      { p: "If you are signed in, the quickest way is to open the transmission's menu, choose Report and select \"Copyright\", including the details below. You can also send a written notice to our designated agent:" },
      { note: "Designated copyright agent: [Name], [Operator legal name], [postal address], [copyright@domain]. U.S. Copyright Office DMCA agent registration no. [number]." },
      { p: "Your notice must include:" },
      { ul: [
        "your physical or electronic signature (typing your full legal name is acceptable);",
        "identification of the copyrighted work you say is infringed (or a representative list if there are several);",
        "the exact location of the material on Alienbook — the link to each transmission (for example https://[domain]/post/…) or profile;",
        "your name, postal address, telephone number and email address;",
        "a statement that you have a good-faith belief that the use is not authorised by the copyright owner, its agent or the law;",
        "a statement that the information in the notice is accurate and, under penalty of perjury, that you are the owner or authorised to act on the owner's behalf.",
      ] },
      { p: "Knowingly misrepresenting that material is infringing can make you liable for damages (17 U.S.C. § 512(f)). Consider whether the use may be fair use or covered by another exception before filing." },
    ] },
    { id: "response", h: "2. What we do", blocks: [
      { ul: [
        "We review complete notices promptly and remove or disable access to the material identified.",
        "We notify the user who posted it, with a copy of the notice (your contact details may be shared with them so they can respond) and a statement of reasons.",
        "Incomplete notices: we will tell you what is missing.",
        "We may publish anonymised information about takedowns in transparency reports.",
      ] },
    ] },
    { id: "counter", h: "3. Counter-notice", blocks: [
      { p: "If your content was removed and you believe it was a mistake or misidentification, you can appeal from the [Safety](/safety) page or send a counter-notice to our agent containing:" },
      { ul: [
        "your physical or electronic signature;",
        "identification of the removed material and where it appeared before removal;",
        "a statement under penalty of perjury that you have a good-faith belief the material was removed as a result of mistake or misidentification;",
        "your name, address and telephone number, and a statement that you consent to the jurisdiction of the federal district court for your address (or, if outside the U.S., any judicial district in which Alienbook may be found) and will accept service of process from the person who filed the original notice.",
      ] },
      { p: "We forward valid counter-notices to the original complainant. Unless they tell us within 10 business days that they have filed a court action, we may restore the material 10 to 14 business days after receiving the counter-notice." },
    ] },
    { id: "repeat", h: "4. Repeat infringers", blocks: [
      { p: "We terminate, in appropriate circumstances, the accounts of users who repeatedly infringe. As a guide, an account that receives three valid notices that are not successfully disputed within a 12-month period may be permanently banned." },
    ] },
    { id: "other", h: "5. Trademarks and other rights", blocks: [
      { p: "For trademark, impersonation or privacy complaints, use the Report menu (\"Impersonation\" or \"Private information\") or write to [legal contact email]. EU users can submit notices about any illegal content through the same channels; we process them under the Digital Services Act and tell you our decision." },
    ] },
  ],
};

const minors: LegalDoc = {
  slug: "minors", title: "Minimum Age Policy (16+)", short: "Minimum age", updated: UPDATED,
  description: "Alienbook is only for people aged 16 and over.",
  intro: "Alienbook is a social network for people aged 16 and older. This page explains how we apply that rule and what to do if you believe a younger person is using Alienbook.",
  sections: [
    { id: "rule", h: "1. The rule", blocks: [
      { ul: [
        "You must be at least 16 years old to create an account. At sign-up you confirm that you are 16 or older.",
        "Where local law requires a higher minimum age, or parental consent above 16, for using social networks, that higher requirement applies to people in that country.",
        "We do not knowingly collect personal data from children under 16 and do not direct the service to them.",
      ] },
    ] },
    { id: "enforce", h: "2. How we enforce it", blocks: [
      { ul: [
        "If we learn or have good reason to believe an account belongs to someone under 16 — through a report, the account's own content or a parent's message — we suspend it and ask for confirmation of age. If it is not provided, or the user is under 16, we delete the account and its data.",
        "Anyone can report a suspected underage account with the Report button on the profile (choose \"Something else\" and explain) or by writing to [safety contact email].",
        "We do not ask every user for identity documents. If age-assurance becomes legally required in your country, we will introduce it with a privacy-preserving method and update this page.",
      ] },
    ] },
    { id: "teens", h: "3. Protections for younger users (16–17)", blocks: [
      { ul: [
        "No advertising is shown on Alienbook today, and we will never use the data of users under 18 for profiling-based advertising.",
        "Sexually explicit content is prohibited for everyone under our [Community Guidelines](/legal/community-guidelines).",
        "Privacy tools — protected account, who can reply, mention or message you, and hiding from search and suggestions — are available in [Settings → Privacy and safety](/settings/privacy). We recommend that 16- and 17-year-olds limit direct messages to people they follow.",
      ] },
    ] },
    { id: "parents", h: "4. For parents and guardians", blocks: [
      { p: "If you believe your child under 16 has an Alienbook account, contact [safety contact email] with the account's @handle. We will act on it without requiring you to have an account. We will only use the information you send to handle your request." },
    ] },
    { id: "csam", h: "5. Child sexual exploitation", blocks: [
      { p: "Any content that sexualises minors is removed immediately, the account is permanently banned, and we report it to NCMEC and/or the competent law-enforcement authorities as required by law. See our [Community Guidelines](/legal/community-guidelines#safety)." },
    ] },
  ],
};

export const LEGAL_DOCS: LegalDoc[] = [terms, privacy, guidelines, cookies, copyright, minors];
export function legalDoc(slug: string): LegalDoc | null { return LEGAL_DOCS.find((d) => d.slug === slug) ?? null; }
