# Slice B: Communities, Soul Match, Shop, Creators, Invite, Membership, Games, Frequency, Academy, Avatar, Species, Post detail, Profile, 404, Transmission cards

Source: `zip/alienboook/project/Alienbook v2.dc.html`, markup lines 1579–2932, script lines 2933–5897. Also covers `TransmissionCardV2.dc.html` and `TransmissionCard.dc.html`. Read only. Nothing was executed.
Helper globals named here (`ABSM`, `ABG`, `NW`, `ABVoice`, `ABSafety`, `AB.*`) are documented in depth by another slice. This file only records how these screens call them.

## Legend

| Tag | Meaning |
|---|---|
| **REAL-DATA** | Reads or writes the DB layer (`AB.supabase.from(...)` → `ABLocal` fake Supabase in IndexedDB/localStorage). In production this becomes the real backend. |
| **LOCAL-ONLY** | Lives only in `localStorage`/`sessionStorage` or component state. It is lost on another device. |
| **MOCK** | Fabricated, hard-coded or hash-derived numbers or content shown as if real. |
| **DEAD** | No handler, a no-op, or a handler whose result is never used. |

## 0. Global facts that affect every screen in this slice

- **Routing**: hash router. `readPath()` (L3089) reads `location.hash`. Legacy redirects: `/oracle → /ali`, `/onboarding → /avatar`. Query strings are stripped by `routeKey()` (L3165).
- **Known roots** (`built`, L5732): `safety create beams follow calls ali history more ads membership games shop creators invite dating communities dna feed profile post explore bookmarks notifications channels settings messages karma avatar species studio sound spaces creator`. Any other root gives the 404 state (`isOther`, L5829).
- **Shell**: every screen is a `<main class="... min-h-screen border-ab-line md:border-x">` in a fluid center column (`colCls` = `flex w-full min-w-0 flex-1 flex-col`). The right rail renders only on `/` and `/feed`. Sticky sub-headers use `sticky top-[53px] z-20 ... bg-ab-bg/80 backdrop-blur-xl md:top-0`. That is 53px under the mobile top bar and 0 on desktop.
- **Standard tab bar** (used by many screens): `relative flex h-[53px] flex-1 items-center justify-center text-[15px]`. The active tab is `font-bold text-ab-text` with an accent underline `absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-ab-accent`. Inactive tabs are `font-medium text-ab-muted`.
- **Theme tokens** (`ab-theme.css`): dark mode uses `--ab-bg #000`, `--ab-surf #0f0f10`, `--ab-surf2 #1c1c1e`, `--ab-line #262628`, `--ab-line2 #3a3a3d`, `--ab-text #f5f5f5`, `--ab-text2 #c7c7cc`, `--ab-muted #a1a1a8`, `--ab-accent/--ab-ink #d3f82b`, `--ab-onaccent #04110e` and `--ab-danger #ff4d5e`. Light mode uses `#f5f2ea` for bg and `#5a6e00` for ink. The font is the system stack. Pills are `rounded-full`. Typical headings are `text-[26px]`–`[34px] font-extrabold tracking-[-0.02em]`.
- **Demo auto-login** (`ab-localdb.js` L825): on first load with no session, the client creates and signs in `founder@alienbook.app`. It sets `ab_bonus=2000000` stars, `ab_verified=true`, `ab_premium="gold"` and `profiles.verified=true`, `premium="gold"`, `species="hybrid"`. **The default prototype experience is a verified Gold founder with 2M stars.** Do not replicate this.
- **No RPCs** are used anywhere in this slice. Everything is `from(table).select/insert/update/delete`. Tables touched: `profiles`, `transmissions`, `reactions`, `follows`, `communities`, `community_members`, `dating_profiles`, `dating_swipes`, `channels`, `channel_members`. Storage bucket: `profile-images`.
- **Toasts**: `this.toast(text, desc)` (L3274) renders through the "Toaster v2" (L2921–2930).

---

## 1. Cross-cutting concepts (the requested "special attention" items)

### 1.1 The 5 DB reactions vs what the UI exposes

DB model: table `reactions(id, user_id, transmission_id, type, created_at)`. The fake DB keeps `<type>_count` columns on `transmissions` in sync on insert and delete (`ab-localdb.js` L56). Columns: `resonate_count, activate_count, transmit_count, codex_count, dissonance_count`. The toggle is `AB.data.toggleReaction(id, kind)` (`ab-runtime.js` L305): select existing, then delete or insert. It only runs for UUID post ids and a signed-in user.

| DB type | UI meaning in v2 | Card control | Icon / color | UI copy | Counter shown | Status |
|---|---|---|---|---|---|---|
| `resonate` | **Like** | Heart button (aria "Like") | Lucide `Heart`, active `#f91880` (pink), fill when on | Toast "Liked on this device" (guest); picker title "Resonate · N"; karma "Resonate with a post +1"; notification " resonated with your transmission" | `resonate_count` → `post.likes` → heart count | REAL-DATA (plus a local mirror `alienbook_resonated`) |
| `transmit` | **Repost** (yes, Transmit = repost) | Repeat2 button → menu "Repost / Undo repost", "Quote" | `Repeat2`, active `#00ba7c` (green) | Toasts "Energy released ✦ +1 Karmic Flow" (others' post), "↩ Transmission reposted to your feed" (own), "Repost removed"; notification " reposted your transmission" | `transmit_count` → `post.reposts`, adjusted by local state | REAL-DATA (plus `alienbook_reposted`) |
| `codex` | **Bookmark / save** (yes, Codex = bookmark) | Bookmark button | `Bookmark`, fill `var(--ab-accent)` when saved | "Added to your Bookmarks" / "Removed from your Bookmarks" | None | REAL-DATA when signed in, plus `alienbook_bookmarks` (guests save locally with no guard) |
| `activate` | **No UI.** Seeded counts only. | — | — | — | Never displayed | DEAD (data only) |
| `dissonance` | **Implicit downvote.** There is no button to cast it. | — | — | — | Not shown | DEAD in the UI. Used in ranking: `karma(p)=likes−dissonances` (L2994), `risingScore` (L2996), ranker (L4932/4940) |

- **Name collision**: on the course page, "**Codex**" is also a button that downloads the course as a `.txt` file (L2241, L3627). It is unrelated to bookmarks.
- **Cosmic reaction glyphs** (`src/lib/reactions.ts.src`) appear in a hover popover on the heart: `resonate ✦ #d3f82b "Resonate"`, `ignite 🔥 #FF7A1A "Ignite"`, `awe 🌌 #7a5cff "Awe"`, `laugh 😆 #FFD700 "Laugh"`.
  - The chosen glyph is **LOCAL-ONLY** (`ab_post_reactions_v2`).
  - Picking any glyph writes a single DB `resonate`. Switching glyph after resonating only changes the local value.
  - The per-glyph breakdown (`reactionBreakdown`) is **MOCK**. It is a deterministic hash split of the like total: roughly 52/24/15/9%.

### 1.2 Stars ✦ ("Starseeds") currency
- The UI calls the currency **stars ✦** or **Galactic credits**. The word "Starseeds" appears only in the fake toast `"+10 Starseeds"` after posting (L3306, L5144; nothing is credited) and in the unused legacy `src/data/alienbook.json`.
- **Balance formula**, duplicated in 4 places (L3578, L5421, L5447, `ab-soulmatch.js` L14): `max(0, 50 + localStorage.ab_bonus + karma − localStorage.ab_stars_spent)`. It is **LOCAL-ONLY and not a ledger**. Karma counts 1:1 toward the balance, so losing karma lowers it.
- **Earned (actually credited)**:
  - 50 welcome.
  - Karma (§1.3), 1 star per karma point.
  - "Buy credits" packs. These add to `ab_bonus` for free (no billing).
  - Founder auto-grant of 2,000,000.
- **Spent**:
  - Shop items: 50–2,200 (`ab_stars_spent`).
  - Academy channel unlocks: 100–500.
  - Soul Match Boost: 50.
  - Soul Match gifts: 5/15/25/40/80.
- **Promised but never credited (DEAD)**:
  - Missions +120/+80/+200 ✦.
  - Invite goal "Awaken 5 to earn 500 ✦".
  - Membership "500/1,500/5,000 bonus ✦ every cycle".
  - "+10 Starseeds" toasts.

### 1.3 Frequency / karma levels (`ab-newworld.js` L7–82)

| Level key | Dim label | Name | Min karma | Color | Hz | Line |
|---|---|---|---|---|---|---|
| 3d | 3D | Dormant | 0 | #8b8f98 | 174 | The signal is quiet. Every act of giving raises it. |
| 4d | 4D | Awakening | 50 | #7ec8e3 | 285 | You have begun to notice the field around you. |
| 5d | 5D | Heart Coherence | 200 | #43c96a | 396 | Your actions and intentions move as one. |
| 6d | 6D | Seer | 500 | #b79cff | 528 | You perceive patterns others walk past. |
| 7d | 7D | Guardian | 1000 | #e8c547 | 639 | You hold space for others to rise. |
| 9d | 9D | Architect | 2000 | #ff8a5c | 741 | You build structures the collective stands on. |
| 12d | 12D | Source | 4000 | #d3f82b | 963 | Your frequency raises the planet's. |

- **Weights** (`NW.WEIGHTS`): post 4, reply 2, reactionGiven 1, share 2, lesson 15, practice 5, game points as earned, resonanceReceived 0.5, replyReceived 1, follower 2.
- **Server part** (`NW.fetchKarma`): counts of own top-level `transmissions`, own replies, own `reactions` rows (**all types**, so bookmarks and reposts count as "resonance given"), `follows` where following_id = me, the sum of `resonate_count` on my last 500 posts, and replies received on my first 200 posts.
- **Local part**: `localStorage.alienbook_karma_local` holds `{lesson, practice, share, gamePts}`. It is LOCAL-ONLY and trivially farmable.
- **Karmic current**: `flow = (received+1)/(given+learning+1)·100`. States: >120 **Taking** (#e8c547), <80 **Giving** (#7ec8e3), otherwise **Balanced** (#d3f82b).
- **Dimension tiers 3/5/7/12**: there is no such tier system. The only dimensions are the ladder above (3D, 4D, 5D, 6D, 7D, 9D, 12D). Avatar Studio reads `profile.dimension_tier` and falls back to "5D", but nothing ever writes it. A legacy event is titled "7th Dimension Council".
- **Rank**: not present. Only positional ranks exist (games leaderboard #, Academy Top 10, trending #). The legacy `alienbook.json` has `ranks: Seeder/Voyager/Council`, but v2 does not use it.
- **Flair**: not present anywhere.
- **Burst posts (`is_burst`/`expires_at`)**: not present for posts. `expires_at` exists only for chat messages (another slice). Stories expire after 24h locally.

### 1.4 Species / lineages: two palettes coexist
- **`NW.ALL`** (22 lineages; used by Soul Match, Academy filters, the species library and games) as `key | name | color`:
  - pleiadian #7ec8e3
  - sirian #00bcd4
  - arcturian #5c6bc0
  - lyran #ffa000
  - reptilian #388e3c
  - andromedan #9e9e9e
  - orion #e64a19
  - mantis #827717
  - human #8D6E63
  - grey "Zeta Grey" #8ea0a8
  - nordic #c8b46a
  - tall_white #e0e6f0
  - yahyel #b39ddb
  - essassani #f48fb1
  - hybrid #ce93d8
  - blue_avian #42a5f5
  - felinoid #ff8f00
  - draconian #6a1b1b
  - insectoid #4e342e
  - aquatic #0288d1
  - time_traveler #00e5ff
  - interdimensional #7c4dff
- **`AB.identity`** (`src/lib/speciesIdentity.ts`, 12 identities; used by the **card's species dot and label** and the profile chip):
  - human #6EA8FF
  - reptilian #43C96A
  - hybrid #FF2EBE
  - pleiadian #B79CFF
  - arcturian #6C7BFF
  - sirian #d3f82b
  - andromedan #A9B4FF
  - zeta "Zeta Reticulan" #7EE0FF
  - draconian #FF5C5C
  - insectoid #A3D94A
  - lyran #FFD700
  - other #B0A8C9
  - Resolved by handle override, then the species name, then a handle heuristic.
- **Tribes** (`src/lib/tribes.ts`): shown in the card header as the tribe name.
  - "All Frequencies"
  - "Pleiadian Collective"
  - "Reptilian Council"
  - "Sirian Waters"
  - "Lyran Pride"
  - "Arcturian Matrix"
  - "Andromedan Void"
  - "Orion Warriors"
  - "Mantis Healers"
  - "Human Awakening"
  - The hard-coded member counts (2.4M, 486K…) are MOCK and are not shown on the card.
- **Production must pick one canonical species list and palette.**

### 1.5 Verified and member badges
- **Blue check**: Lucide `BadgeCheck`, `fill="#1d9bf0"`, white stroke, glow `drop-shadow(0 0 5px rgba(29,155,240,.75))`. It is 19px on cards and 22px on the profile.
  - Source: `profiles.verified` (via `loadPremiumMap` → `x.verifiedMap`, L4489) or local `ab_verified` for "me" (`isVf`, L4864).
  - Avatar ring when verified: `0 0 0 2px var(--ab-bg), 0 0 0 4px #1d9bf0, 0 0 14px rgba(29,155,240,.45)`.
- **Member glyph** after the name, from `profiles.premium`: `star` → ✦ #d3f82b, `pro` → 💎 #4a9eff, `gold` → 👑 #FFD700.
- **Soul Match photo verification** is a separate flag, `dating_profiles.sm_verified`, with the same blue badge.
- There is no "Gold check for organizations" (promised in the Authority plan).
- There is **no "demo"/"seeded"/"sample" badge** on any card, even though most content is seeded.

### 1.6 All price lists in the prototype (all fake; "Billing connects later")

| Surface | Tiers / prices | Where |
|---|---|---|
| `/membership` (current UI) | **Plus** $4.99/mo or $3.99/mo annual ("Billed $47.88 yearly · save 20%"); **Premium** $11.99 or $9.49 ($113.88/yr, save 21%) "Most popular"; **Authority** $39 or $32 ($384.00/yr, save 18%) | L4652–4660 |
| Legacy membership `TIERS` (still drives the compare table, shop label, creators requirements, community limits, glyphs) | Wanderer Free · Star Being $4.99 ✦ · Council Member $9.99 💎 · Galactic Authority $19.99 👑 | L4535–4543 |
| Soul Match plans | Free $0 · Plus $9.99/month · Gold $19.99/month ("Demo checkout. Nothing is charged.") | `ab-soulmatch.js` L66–70 |
| Star credit packs | ✦1,000 $4.99 "Starter"; ✦5,500 $24.99 "10% bonus" "Popular"; ✦12,000 $49.99 "20% bonus"; ✦26,000 $99.99 "30% bonus" "Best value" | L5448–5450 |
| Legacy `alienbook.json` (unused) | Seeder/Nova $4.99/Council $9.99; energyPacks 500/$4.99, 1500/$12.99, 4000/$24.99 Starseeds | `src/data/alienbook.json` |

### 1.7 URL scheme

| Pattern | Meaning |
|---|---|
| `#/profile` | My profile. Uses `AB.auth.profile.handle`. If signed out, shows the "Your profile lives here" state. |
| `#/profile/:handle` | Another being. The handle has no `@` and is case-insensitive (`profiles.handle ILIKE :handle`, L3174). Cards generate lowercased handles. |
| `#/post/:id` | Post detail (UUID). Share URLs are `location.origin + location.pathname + "#/post/" + id`. |
| `#/communities`, `#/communities/:slug` | Communities |
| `#/channels`, `#/channels/:channelId`, `#/channels/:channelId/:lessonId` | Academy, course, lesson |
| `#/auth?ref=:handle` | Invite link. The `ref` value is **never read** (DEAD). |
| `https://alienbook.io/@handle` | Copied by the Avatar Studio "Share" button. It is a different scheme from the router and does not work. |

---

## 2. Screens

### 2.1 `/communities`: Communities home
1. **Route / purpose**: `#/communities` with no slug (`isCommHome`). Discover, search, join and create communities.
2. **Layout / visual**
   - `<main class="@container ...">`. Sticky header: title "Communities" (20px bold) and sub "Gather your tribe. Grow it with every post.", plus a right-aligned accent pill "Create" (`h-10 rounded-full bg-ab-accent px-5`, Plus icon).
   - Tabs: **Trending / New / Yours**.
   - Search pill: `h-10 rounded-full bg-ab-line`, focus border accent, placeholder "Search communities".
   - Grid: `grid gap-4 p-4 @xl:grid-cols-2`. Card: `rounded-2xl border bg-ab-surf hover:border-ab-accent`.
     - Photo area `h-44`: Unsplash image via `NW.photo()`, scale 1.06 on hover over 700ms, gradient `from-black/85`.
     - Top-right chip "N active now" with a green pulse dot `#00ba7c`.
     - Bottom-left badge 48px `rounded-xl` with the initial, colored `c.color` on `#0a0a0a`, beside the name (20px extrabold white).
     - Body: 2-line description, 4 stacked 28px avatars and "N posts"; "N members" plus "+N this week" in accent ink; Join/Joined pill.
   - States:
     - Loading spinner (`h-7 w-7 animate-spin border-[3px]`).
     - Empty: "Nothing here yet / Start the first one. Every community begins with one voice. / Create a community". The same copy is used for the "Yours" tab; `emptyMine` is computed but unused.
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Create (header / empty CTA) | If signed out: toast "Sign in to create a community" and go to `/auth`. Otherwise opens the Community studio modal (§2.2b). | LOCAL-ONLY (opens modal) |
| Tabs | Trending sorts by `score = 2·joins7d + posts7d + 3·log10(1+likes) + 2·log10(1+members)`; New sorts by `created_at` desc; Yours shows joined or owned | REAL-DATA (computed client-side) |
| Search | Substring match on name and description, client-side | REAL-DATA (client filter) |
| Card (link) | `#/communities/:slug` | — |
| Join / Joined | `commJoin`: inserts `community_members{id, community_id, user_id, role:"member", joined_at}`; "Joined" **leaves immediately with no confirm** (delete). Toasts "Joined X ✦" / "Left X". | REAL-DATA |
| "N active now" | `max(3, round(members·0.08) + slug.length%7)` | MOCK |
| Stacked faces | 4 fabricated names via `ABNAMES` hashed from the slug. They are not members. | MOCK |
| Cover photo | Unsplash hotlink chosen by keyword | MOCK (external) |

4. **Data**:
   - `communities.*` (limit 1000) and `community_members.*` (limit **50,000**), both loaded fully to the client (`loadComms`, L5009).
   - Posts per community: `transmissions` where `content ILIKE '%#c_<slug>%'`, or tag overlap with `communities.tags` (`postsOf`, L5016).
   - Community fields: `id, slug, name, description, tags[], color, cover, category, welcome, visibility, owner_id, owner_handle, rules (newline text), seeded, created_at`.
   - Seeds: 38 seeded communities (`seedComms`, `seedCommsBoost`) with 40–300 seeded members each.
5. **Gaps**: no pagination or server search; membership counts are computed by loading every membership row; the `#c_slug` content hack replaces a real `community_id` FK; mock presence and faces; no server-side join rules (private communities can be joined); no confirm on leave.
6. **Lines**: markup 1579–1601; script `cset`/`loadComms`/`loadCommPosts` 5008–5010, `commVM` 5011–5083 (cards 5019–5023, tabs 5072), `commJoin` 5084–5086.

### 2.2 `/communities/:slug`: Community page
1. **Route / purpose**: `isCommPage` when the slug matches a loaded row. A hub with a composer, feed, members, growth plan and rules.
2. **Layout / visual**
   - **Hero**:
     - Background from `coverBg(cover,color)` with 6 presets (aurora, nebula, grid, waves, sunrise, void) built from radial and linear gradients, plus `<ab-art kind=aurora|nebula|geometry|waves|rings|cosmos>` with `mix-blend-screen`.
     - Back button `h-9 w-9 rounded-full bg-black/60`.
     - Badge 64px `rounded-2xl` 28px; H1 32px (`@xl` 40px) white extrabold; description `max-w-[520px]` white/80.
     - `#tag` chips (`border-white/25`).
     - "N members · N posts · by @owner"; Join community (accent) / Joined (outline white).
   - **Body**: `grid @3xl:grid-cols-[1fr_280px]`.
     - Left: composer textarea (3 rows, 600 chars, "Share with this community") with hint "Posts also reach your followers and rank higher for members." and a Post button. Then a pinned "Welcome" box (Pin icon, accent/6% bg), then posts as `TransmissionCardV2`.
     - Aside: "Grow this community" card (Invite people / Copy invite link / Share to my feed); Members (up to 12, 40px avatars, earliest joiners); owner-only Growth plan (n of 4 with a progress bar); Rules (ordered list); owner-only "Delete community" (danger text).
   - **States**:
     - `noPosts`: "Be the first to post / Start the conversation and invite others to follow."
     - **Missing**: "Community not found / Browse communities" (`isCommMissing`, only after load).
     - **While loading** a slug page **nothing renders**; there is no spinner.
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Join / Joined | `commJoin` insert or delete `community_members` | REAL-DATA |
| Composer + Post | Sign-in guard. Auto-joins if needed, then `createTransmission({content: text + "\n\n#c_<slug> #<firstTag>", visibility:"public"})`. `shareMain` toggle exists in VM but has no UI, and both branches are "public". Then `earn("share")` (+2 local karma) and `loadFeed()`. | REAL-DATA (+LOCAL karma) |
| Post cards | Full TransmissionCardV2 (§3). The `#c_slug` token is stripped from displayed text. | see §3 |
| Invite people | Opens the share sheet (`openShare`, §4) with the community link | LOCAL-ONLY (share UI) |
| Copy invite link | Clipboard `…#/communities/<slug>`, toast "Invite link copied" | LOCAL-ONLY |
| Share to my feed | `createTransmission("Join me in X on Alienbook. <desc>\n\n<link> #c_<slug>")`. **Does not set** `ab_comm_shared_<id>`, so the growth item never completes from this button. | REAL-DATA (bug) |
| Members avatars | Link `#/profile/:handle` (resolved against `state.profiles`) | REAL-DATA |
| Growth plan | Items: "Post a welcome message" (posts>0); "Invite three people" (members≥4); "Share it to your feed" (local flag `ab_comm_shared_<id>`, set only at creation when "Announce" is on); "Post once a week" (≥2 posts in 7 days) | REAL-DATA + LOCAL-ONLY |
| Delete community | Owner only, **checked in the UI only**. Deletes `communities` and `community_members`; leaves posts orphaned. No confirm. | REAL-DATA (no auth check) |

4. **Data**:
   - `communities` and `community_members` as above.
   - Posts: `transmissions` select `id, author_id, content, frequency_tag, parent_id, visibility, resonate_count, transmit_count, dissonance_count, media_urls, created_at, profiles:author_id(display_name, handle, species)`, `parent_id IS NULL`, `content ILIKE %#c_slug%`, ordered `created_at desc`, limit 120. Then `hydratePolls`.
   - Merged with in-memory feed posts that carry matching tags.
5. **Gaps**: no roles or moderators; no post removal by the owner; "Invite only" visibility is stored but not enforced in listing or join; no loading state; no confirm on delete; no cascade to posts.
6. **Lines**: markup 1602–1633; script 5024–5070 (`page`), 5010.

#### 2.2b Community studio modal (create wizard)
- Markup 2837–2871; script `cmv.f` 5076–5081.
- Container: `fixed inset-0 z-[90]`, bottom sheet on mobile (`rounded-t-3xl`), centered `sm:rounded-3xl max-w-xl max-h-[94vh]`.
- Header: "Community studio · <step>" in 12px uppercase tracking 0.2em ink, and a 4-segment step bar (`h-1.5 rounded-full`).
- **Step 1 "Idea"**:
  - Plan note: `limitNote` is "You can create N more…" or "You have reached your limit… Upgrade for more."
  - **11 categories**: Awakening, Healing, Sound, Dreams, Astrology, Nature, Learning, Love and dating, Business, Humor, Local. Each prefills tags and description and offers 3 name ideas plus a "<Lineage> <Cat> Circle" idea.
  - Name: 40 chars, ≥3 required, with slug preview `alienbook/communities/<slug>` (slug max 28 chars).
  - Description: 200 chars, ≥10 required.
  - Tags: 60 chars, split on space, comma or `#`, max 5.
- **Step 2 "Look"**: live preview, 6 covers, 8 colors (`#d3f82b #4a9eff #FF44A8 #FFD700 #9c7bff #00bcd4 #ff7a45 #4ade80`).
- **Step 3 "Culture"**:
  - 8 rule presets as toggles. Defaults on: "Be kind and respectful", "Share from your own experience".
  - Welcome message: 400 chars, auto-generated default.
  - Who can join: Public ("Anyone can find and join") or Invite only ("Only people with the link").
- **Step 4 "Launch"**: preview card ("1 member · N rules"), plus toggles "Post the welcome message" (default on) and "Announce to my followers" (default on).
- **Step 5 "Live"**: "<Name> is live", link box (mono), Copy / Send (share sheet) / WhatsApp (`wa.me`), and "Open my community".
- **Create** (REAL-DATA):
  - Slug uniqueness is checked client-side only; on clash: "That name is taken. Try another." and back to step 1.
  - Inserts `communities` and the owner `community_members` row.
  - Optionally creates the welcome post and the announcement post (both public, tagged `#c_slug`).
  - Then `earn("share")`.
- **Plan limit**: `{star:3, pro:10, gold:999}[x.premium] || 1`, client-side only. This **contradicts** the copy: the compare table says Star 1 / Council 5 / Authority Unlimited, and the Council perk says "up to 5".
- Validation messages: only the slug clash. Disabled Continue and Launch buttons show `disabled:opacity-40`.

### 2.3 `/dating`: Soul Match
1. **Route / purpose**: `isDating`. A dating app built on avatars ("You appear as your avatar"), lineage and distance. It is heavily extended by `window.ABSM` (`ab-soulmatch.js`; documented elsewhere).
2. **Layout / visual**
   - Sticky header: "Soul Match" / "Find love by frequency, lineage and place."
   - Right side (signed in with a profile): Crown pill (current tier name → plans sheet), Zap pill (Boost: "Boost" / "N min left" / "50 ✦" / "Free Boost ready"), ShieldCheck (Safety center; red dot when a check-in is overdue), and a Lock glyph titled "End-to-end encrypted".
   - **6 tabs** (from ABSM): Discover (Heart), Moments (Newspaper), Circles (Users), Likes you (Sparkles, count badge), Matches (MessageCircleHeart, count badge), Profile (UserRound).
   - Deck column `max-w-[460px]`. Card is `rounded-3xl`:
     - `aspect-[3/4]`, background aura radial in the species color, a 66%-height circular avatar with a species-color glow ring.
     - LIKE and NOPE stamps in `#d3f82b` and `#ff4d5e`.
     - Compat ring (conic `pct·3.6deg`) and a "Likes you" chip.
     - Name and age 30px extrabold with a verified badge.
     - Species (colored), city · km ("Nearby" when <2 km), online status.
     - Interest chips; shared interests are accent-highlighted.
     - Below: bio, "Play voice intro", prompt cards with "Reply and like", "Looking for: …", reason chips.
   - Action row: `sticky bottom-20 md:bottom-6`.
     - Undo: 44px, `#e6b84a`, disabled when there is nothing to undo.
     - Pass: 64px, danger X.
     - Super: 48px, `#4a9eff` Star.
     - Like: 64px accent Heart.
     - Hint text: "Swipe, or use ← pass · ↑ super · → like. N super left today."
   - **States**:
     - Loading spinner.
     - `needsAuth`: "Meet your match" with Sign in.
     - `needSetup`: the setup form.
     - `noCur`: "You've seen everyone nearby… / Adjust filters".
     - Likes empty: "No new likes yet…"; locked for free users (blurred grid plus "Get verified").
     - Matches empty: "No matches yet…".
   - Match modal (L2872–2883): "Resonance / It's a match", avatar, "<Lineage> · you both liked each other", "Break the ice" opener chips, "Send an encrypted message", "Keep swiping".
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Setup form | Age (2 digits, ≥18), I am (Woman/Man/Non-binary), Show me (Women/Men/Everyone), location ("Use my location" via geolocation rounded to 0.01°, or a city chip from `NW.CITIES`), intent (`NW.INTENTS`: Relationship, Soul connection, Friends first, Casual, Open to anything), interests (max 6), optional prompt plus answer (120), bio (160 with counter), an 18+ checkbox, and "Go live in Soul Match". Inserts a `dating_profiles` row. | REAL-DATA (age is self-attested only) |
| Swipe (drag ±110px) / buttons / keys | `flyCard` → `dtSwipe`: free users get 40 likes/day and 1 super/day; premium (`x.verified ‖ x.premium ‖ ABSM tier≠free`) gets unlimited likes and 5 supers. Counters are kept in `ab_dt_day`. Over the limit: toast and redirect to **`/membership`** (not Soul Match plans). Inserts `dating_swipes{from_id,to_id,kind:"like"/"super"/"pass"}`. | REAL-DATA + LOCAL-ONLY (limits) |
| Auto-match | `dtSim`: 34% of seeded profiles "like you back" automatically; supers on seeded profiles match 70% of the time. A fake reciprocal `like` row is inserted. | **MOCK** |
| Undo | Deletes the last own swipe. Unlimited and free. | REAL-DATA |
| Filters | Distance (25/100/500/5,000 km/Anywhere), age range (18–99, default 21–60), intention, lineage chips (first 22), "Verified only", Reset. Advanced ("Plus" lock): sort, Online now, Has voice intro, Shared interests, Interested in. | LOCAL-ONLY (state) |
| Card menu | Full profile (peek sheet), Send a gift, Report, Block | see below |
| Peek sheet | Tabs About / Moments N / Photos and videos N; pass, super, like; Message (matches only), Gift, Report, Block; "Open full profile page" → `#/profile/:handle`. Synthetic users have no profile row, so this shows "This account doesn't exist". | mixed |
| Boost | 30 minutes; costs 50 ✦, or free monthly (Plus) or weekly (Gold) | LOCAL-ONLY |
| Plans sheet | Free/Plus/Gold, "Demo checkout. Nothing is charged." Pick sets the local tier. | LOCAL-ONLY / MOCK payment |
| Safety center | Trusted contact (name, phone; "Stays on this device"); date check-ins with "I'm safe" and remove; overdue alert `sms:` link; hide from people I follow; tips; blocked list with Unblock | LOCAL-ONLY |
| Report sheet | 7 reasons (Fake profile or spam, Inappropriate photos or messages, Harassment or hate, Underage, Scam or asking for money, Felt unsafe, Other), details (300), "Block them as well" | **LOCAL-ONLY** (never reaches a moderator) |
| Unmatch sheet | Reasons and optional block. Deletes both directions of `dating_swipes` and adds to the local unmatched list. | REAL-DATA + LOCAL |
| Gift sheet | Rose petal 5, Crystal 15, Star seed 25, Aura candle 40, Comet 80 ✦. Spends local stars; "The gift arrives in your chat". | LOCAL-ONLY |
| Plan a date | Place, `datetime-local`, "Text the details to my trusted contact" (`sms:`). Saved to local check-ins. | LOCAL-ONLY |
| Photo verification | Camera → canvas → `window.FaceDetector` (if available) → sets `dating_profiles.sm_verified=true`. "Nothing is uploaded or stored." | REAL-DATA flag, **client-trusted** |
| Moments tab | Composer (text, image or video) → `uploadMedia` + `createTransmission(text + " #moment", public)`, so moments **also appear in the main feed**. Like, comment and "Like profile" on others; delete own. Seeded moments are synthetic. | REAL-DATA + MOCK |
| Circles tab | Auto-generated per interest and per lineage. Counts come from a synthetic 10,000-member population. Join, post and question-of-the-week are local; circle posts are synthetic. **Unrelated to `/communities`.** | LOCAL-ONLY + MOCK |
| Likes you | Premium sees and acts (like back / pass); free users see a blurred grid and "Get verified" → `/membership` | REAL-DATA + MOCK (sim likes) |
| Matches | Rows with gift, plan date, unmatch, and "Message" (Lock icon) → `dtChat` → creates an E2EE conversation (messages slice); `ABSM.ensure` inserts a `profiles` row for synthetic users | REAL-DATA |
| Profile tab | Summary, Discovery toggle (`dating_profiles.visible`), prompts add/remove (`prompts` jsonb), voice intro record (≤20 s, MediaRecorder, stored as a **base64 data URL** in `voice_intro`), verify, show activity (`show_activity`), hide from contacts, plan, boost, "Delete my Soul Match profile" (delete row, no confirm) | REAL-DATA + LOCAL |
| Online dots / status | `hash(user_id + hour) % 100 < 27` → "Online now", otherwise "Active Nh ago" | **MOCK** |

4. **Data**:
   - `dating_profiles` (limit 2,000) and `dating_swipes` (limit **20,000**) are **loaded entirely to the client**. Every user's age, lat/lon and identity reach every client.
   - Plus `ABSM.window()`: 650 synthetic profiles per day (`sim-N`) from a deterministic 10k population.
   - `follows` graph (limit 5,000) is loaded for mutual-friend compatibility.
   - Fields: `id, user_id, handle, display_name, species, age, city, lat, lon, identity, seeking, intent, interests[], bio, prompt_q, prompt_a, prompts, voice_intro, sm_verified, show_activity, visible, seeded, created_at`.
   - Compat: `NW.dateCompat(me, c, {verified, mutual})` returns `{pct, km, reasons}`.
   - Deck score: `pct + 18·likedMe + 4·new<7d + 3·hasBio + ((likes+1)/(n+3)−0.4)·12 + daily jitter 0–8`.
   - Local store: `ab_sm_<uid>` (tier, boost, blocked, reports, moments likes and comments, joined circles, dates, contact, notes…).
5. **Gaps**:
   - Raw location and age are exposed client-side.
   - Synthetic population, simulated traffic (`ABSM.traffic`: a tick every 22 s) and fake matches.
   - Age verification is a checkbox only.
   - Reports go nowhere.
   - Verification is client-trusted.
   - Payments are fake.
   - Two premium systems (site membership vs Soul Match tier).
   - Moments leak to the public feed.
   - Voice stored inline as base64.
6. **Lines**: markup 1635–1827, match modal 2872–2883; script `dset`…`dtChat` 5308–5343, `datingVM` 5344–5413; `ab-soulmatch.js` (whole file).

### 2.4 `/shop`
1. **Route / purpose**: `isShop`. Spend stars on cosmetic items.
2. **Layout / visual**
   - Header "Shop" / "Cosmic accessories, frames, auras and more".
   - Two cards in `grid-cols-2`:
     - "Your membership": tier glyph box 56px plus tier name in the tier color. Legacy names: Wanderer 🌑 #8b93a7 / Star Being ✦ #d3f82b / Council Member 💎 #4a9eff / Galactic Authority 👑 #FFD700. An "Upgrade" link → `/membership` unless gold.
     - "Star balance" with "Buy credits", and "Owned N".
   - Category chips: All, Accessories, Frames, Effects, Badges, Species, Pets, Artifacts, Auras, Backdrops.
   - Rarity chips with colored dots: Common #9CA3AF, Rare #38BDF8, Epic #A855F7, Legendary #F59E0B, Mythic #FF44A8.
   - Grid `grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4`. Card: `rounded-2xl border` tinted by rarity, rarity chip, `h-24` gradient tile with a 48px emoji, name, tagline, description, price "N ✦", Owned check or "Acquire".
   - Sort: rarity desc, then price asc.
   - States: spinner while loading; "No items match this filter."
   - "Frequency acquired" modal (L2813–2817): gradient tile, rarity, "<Name> was added to your inventory.", Done.
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Category / rarity chips | Client filter | LOCAL-ONLY |
| Acquire | Sign-in guard; "already yours"; "Not enough stars / Earn more by giving…". Otherwise `ab_owned += id` and `ab_stars_spent += price`, then opens the acquired modal. The button shows even when unaffordable (`afford` is unused). | LOCAL-ONLY |
| Buy credits | Opens the credits modal (§2.4b) | — |
| Owned items | **Have no effect anywhere.** Shop ids (`pleiadian-crown`, `sirian-eye-lens`…) do not match Avatar Studio accessory ids (`crown`, `eye-lens`…), and there is no inventory or equip screen. | DEAD |

4. **Data**: `fetch("shop-items.json")`, a static file with 52 items `{id, name, price 50–2,200, category, emoji, rarity, tagline, gradient[2], description}`. Counts: species 8, backdrop 8, accessory 6, pet 6, frame 5, effect 5, badge 5, artifact 5, aura 4.
5. **Gaps**: no server inventory or ledger; purchases do nothing; no item effects pipeline (frames, auras, badges, pets…); no refunds or receipts.
6. **Lines**: markup 1829–1858, modal 2813–2817; script `shset`/`loadShopItems` 5414–5415, `repoVM` shop 5416–5436.

#### 2.4b Credits modal "Get more stars" (L2818–2836; script L5447–5451)
- Content: "Galactic credits" and "Balance N ✦. Stars unlock channels, items and tools."
- 4 packs (§1.6). Buy → sign-in guard → `ab_bonus += n` → toast "+N ✦ added / Billing connects later."
- Footer: "Billing connects later. Credits are added to this device now."
- **LOCAL-ONLY, and the payment is MOCK.** It is opened from Shop, the Academy header and the Academy unlock modal.

### 2.5 `/creators`
1. **Route / purpose**: `isCreators`. A creator-program pitch plus a top-creators board.
2. **Layout / visual**
   - Hero `px-5 py-10 text-center` with a radial accent glow: "Transmit your wisdom. / Earn your stars." (32px; `@xl` 42px) and the subline.
   - 3 path cards in `grid-cols-3`. Each has an icon box `h-11 w-11 rounded-xl`, a title, a body, a "Requires …" chip in the tier color and "Unlock →".
   - "Top creators this cycle / Ranked by resonance received on their transmissions." as a `grid-cols-2` of avatar tiles.
   - Empty: "No transmissions yet. Be the first creator on the board."
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Path cards | "Channel Creator" (Waves, requires "Council Member+", #4a9eff), "Community Builder" (Landmark, "Star Being+", #d3f82b), "Galactic Influencer" (Crown, "Galactic Authority", #FFD700, "10% revenue share"). "Unlock →" goes to `#/membership`, where those tier names **no longer exist**. | DEAD / MOCK claims |
| Top creator tile | Link `#/profile/:handle`. Shows likes sum ("N resonance") and post count from **in-memory feed posts** (`all`: about 70 latest plus own; filtered by feed tab, mutes and blocks). It is not "this cycle". | REAL-DATA (partial sample) |

4. **Data**: `all` posts (`transmissions`, via `loadFeed`).
5. **Gaps**: no creator program backend (revenue share, payouts, channel creation); stale tier names; ranking from a 70-post sample.
6. **Lines**: markup 1860–1873; script 5437–5442.

### 2.6 `/invite`
1. **Route / purpose**: `isInvite`. Referral link and progress.
2. **Layout / visual**
   - Centered `max-w-[520px] py-10`. UserPlus icon tile; H1 "You have been chosen to open the portal" (30px); "Every being you awaken strengthens the grid and earns you stars."
   - Link box (scheme-less) with "Copy link".
   - Share buttons in `grid-cols-3`: WhatsApp / X / Telegram.
   - Progress: "N awakened by you · Awaken 5 to earn 500 ✦" with a bar.
   - Empty: "No one has joined with your link yet. Share it to start your count."
   - List rows "@handle · Awakened by you".
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Copy link | Clipboard `…#/auth?ref=<myHandle or "traveler">`, toast "Portal link copied" | LOCAL-ONLY |
| WhatsApp / X / Telegram | `window.open` intents with text "You have been chosen to open the portal. Join me on Alienbook <link>" | LOCAL-ONLY |
| Awakened count / list | Read from `localStorage.ab_invited`, which is **never written anywhere**, so it is always 0 | DEAD |
| 500 ✦ reward | Never granted | DEAD |

4. **Data**: none (the `ref` param is ignored by auth).
5. **Gaps**: the referral system is entirely missing (attribution at signup, anti-fraud, reward ledger).
6. **Lines**: markup 1875–1890; script 5443–5446.

### 2.7 `/membership`: Verified + Membership ("Premium")
1. **Route / purpose**: `xv.isPremium` (`r0==="membership"`). Sells the blue check and tiers.
2. **Layout / visual**
   - Header "Premium". Hero `max-w-[1100px] pt-10 text-center`: 96px BadgeCheck with a glow; H1 "One membership. Everything on Alienbook." (34px; `@xl` 44px); "The blue check, more reach, Ali at full power and every creator tool."
   - Two preview cards: "Your profile" (MyAvatar lg, name and check, @handle) and "Every post and reply" (MyAvatar md, name, check, "· now", "Ranked higher. Trusted at a glance."). Caption: "This is how you'll look with the blue check."
   - Segmented control: Monthly / "Annual · save up to 20%".
   - Plan grid `grid-cols-1 @3xl:grid-cols-3`. Card `rounded-3xl border p-6`; the popular card gets `border-ab-accent shadow-[0_0_60px_rgba(211,248,43,0.10)]`. Each card has name, "Most popular" chip, price + "/month", billed line, CTA `h-12 rounded-full` (accent if popular, otherwise inverted), and "✓ Your plan" when current. Feature groups:
     - **Plus**: Verified blue check; Higher ranking in For You; Edit posts and write longer posts; 1080p and longer Beams; Host recorded Spaces; Fewer ads.
     - **Premium**: "Everything in Plus, and": Ad-free feed; Preferred @handle; Biggest reply and post boost; Paid communities and subscriptions. "Ali benefits": 4× more Ali messages; AI images and video in chat; Latest Ali models; Two-host lesson podcasts.
     - **Authority**: "Everything in Premium, and": Gold check for organizations; Advanced analytics; $50 monthly ad credit; Priority support.
   - Footnote: "Real perks only. We never inflate followers, views or engagement. Billing connects later." (It contradicts §5 gaps 6 and 7.)
   - **Compare table** "Compare the frequencies" (`table-fixed`). Columns are the **legacy** tiers Wanderer / Star / Council / Authority. Rows:
     - Transmission length 2,200 / 2,000 / 4,000 / 4,000
     - Communities — / 1 / 5 / Unlimited
     - Channels — / — / Yes / Unlimited
     - Media uploads — / Images and video ×3
     - Stars per cycle — / 500 / 1,500 / 5,000 ✦
     - Analytics — / — / Full / Full
     - Live events: gold only
     - Revenue share: gold 10%
   - **FAQ** "Frequencies answered" (accordion, ChevronDown):
     - "Is this real money?" → "Yes. Galactic credits map 1:1 to USD…". This contradicts "Billing connects later".
     - Release membership; downgrade keeps communities locked; free forever; verification vs membership.
   - Footer: "Billing connects later. Choosing a plan turns its benefits on now."
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Monthly / Annual | `x.pmAnnual` | LOCAL-ONLY |
| Get Plus | Sign-in guard → `ab_verified=true`, `verifiedMap[me]=true`, `profiles.update({verified:true})`, toast "Welcome to Plus / Your blue check is live." | REAL-DATA flag, **no payment** |
| Get Premium | `setTier("pro")` → `ab_premium="pro"` and `profiles.update({premium:"pro"})`, toast "Welcome to Council Member" (legacy name). **Does not set `verified`**, despite "Everything in Plus". | REAL-DATA flag, no payment |
| Get Authority | `setTier("gold")`, toast "Welcome to Galactic Authority" | REAL-DATA flag, no payment |
| "Your plan" | Plus is current if verified and tier is wanderer; Premium if `pro`; Authority if `gold`. **There is no UI to cancel or release**: `cancelPremium`, `releaseVerified`, `getVerified`, `xv.tiers` and `verifiedPerks` are computed but unbound. | DEAD (cancel) |
| FAQ rows | Toggle `x.faqOpen` | LOCAL-ONLY |

4. **Data**: `profiles.verified`, `profiles.premium` (`null|star|pro|gold`); `loadPremiumMap` selects `handle, premium, verified` for **all** profiles.
5. **Gaps**:
   - No billing or entitlements server.
   - The client writes its own `verified` and `premium`; RLS must forbid this.
   - Three inconsistent tier vocabularies.
   - Most perks are not implemented: 4,000 chars (compose is capped at 2,200), ad-free, preferred handle, analytics, ad credit, stars per cycle.
   - FAQ claims real money.
6. **Lines**: markup 1892–1949; script TIERS 4535–4543, `setTier` 4545, COMPARE/FAQ/VPERKS 4546–4548, premium VM 4641–4660, `loadPremiumMap` 4489, `isVf` 4864.

### 2.8 `/games`
1. **Route / purpose**: `isGames`. Mini-games that award karma, plus missions, a leaderboard and events.
2. **Layout / visual**
   - Sticky header "Games" / "Play, complete missions and climb the board. Every win raises your frequency." Tabs: **Play / Missions / Leaderboard / Events**.
   - **Play menu**:
     - Hero on `#030405` with radial accent/blue glows and a starfield. Kicker "Alienbook · Game Arena"; H2 "Play to wake / the mind." (38px; md 48px white); copy with the total game count; 3 pillars (Reflex/Memory/Focus).
     - "Play <featured>" CTA. A live `<ab-game demo>` preview with a "Live" chip. The featured game rotates daily among `ABG` games.
     - "All N games" with search and category chips ("All N", Memory, Reflex, Focus, plus ABG categories Logic/Rhythm/Speed).
     - Grid `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3` of `rounded-2xl` cards: live demo or `<ab-cover>`, number "01", reward chip, Play glyph, icon + name, description, "Best: …"/"No score yet".
     - "Show more (N)" adds 12 at a time. "No games match."
   - **Match**: Moves/Pairs header; 4-column grid of 16 cards `aspect-[3/4]` (face-down Dna icon; face-up color dot, 3-letter DNA code, lineage name); finish panel "All pairs matched / N moves · +N karma / Play again / All games".
   - **Trivia**: score, "Question i of 8", progress bar, "Which lineage is this?" with the masked description (▮▮▮▮), 4 options marked Correct/Incorrect, Next / "See result"; finish "N of 8 / +N karma".
   - **Arcade**: header name and live score; `<ab-game id="ab-arcade">`; help text; result "N pts / +N karma / New personal best / Play again".
   - **Pulse**: "Round r of 10 · Score"; moving marker on a band; feedback Missed/Close/Good/Perfect; "Lock signal"; finish "N of 30".
   - **Missions**: 3 link cards with "+N ✦" chip, progress bar and meta.
   - **Leaderboard**: rows with rank (top 3 in ink), avatar, name plus a "YOU" chip, @handle, score; own row highlighted `bg-ab-accent/10`. Spinner while loading; empty "No ranked beings yet. Post a transmission to enter the board."
   - **Events**: cards "COUNCIL EVENT · <when>", title, "N attending", RSVP / "Attending ✓".
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Built-in games (7): Lineage Match, Lineage Trivia, Serpent Grid (snake), Orbit Breaker, Void Runner, Echo Sequence, Signal Pulse; plus **44 `ABG` arcade games** (`ab-arcade.js`) | Client games | LOCAL-ONLY |
| Karma award | Match `max(3, 10 − floor((moves−10)/2))`; Trivia `score + 2 if perfect` (min 1); Pulse `round(score/4)` (min 1, max about 8); Arcade `min(10, floor(score/div))`. All go to `NW.bumpLocal("gamePts")` with toast "+N karma / Game reward". | **LOCAL-ONLY** (farmable) |
| Best scores | `localStorage.alienbook_game_best` | LOCAL-ONLY |
| Missions | q1 "Send 3 transmissions today" (count of own top-level `transmissions` since local midnight); q2 "Boost 5 allies" (count of own `reactions` of **any type** today); q3 "Complete the aura ritual" (local `alienbook_dna_portrait` or creations exist; link `#/avatar`). Rewards +120/+80/+200 ✦ are **never paid**. Cards link to `#/feed`. | REAL-DATA progress, DEAD rewards |
| Leaderboard | `transmissions` (top-level, latest 400) → per author `4 + 0.5·resonate_count` per post, top 25 | REAL-DATA (sampled) |
| Events | 2 hard-coded events ("7th Dimension Council", in 2 cycles, 4,820; "Inter-Galactic Light Fest", in 6 cycles, 19,203). RSVP stored in `alienbook_rsvp` and adds +1 to the count. | MOCK + LOCAL-ONLY |

4. **Data**: `transmissions`, `reactions` (counts); `window.ABG` (`ab-arcade.js`), `<ab-game>`/`<ab-cover>` (`ab-games.js`).
5. **Gaps**: server-side score validation is needed if karma or stars come from games; missions need a rewards ledger and daily reset in the user's timezone; events need a backend; leaderboard needs a real aggregate and time window.
6. **Lines**: markup 1951–2102; script `gset`/`award` 4025–4031, arcade/match/trivia/pulse 4167–4234, `loadBoard` 4235–4240, `loadMissions` 4241–4250, `extraVM` games 4296–4353.

### 2.9 `/karma`: Frequency
1. **Route / purpose**: `isKarma`. A personal karma dashboard and the ascension ladder.
2. **Layout / visual**
   - Header "Frequency".
   - Hero `px-6 pt-10 pb-8`: 124px conic progress ring in the level color with dim label and Hz inside; "Your frequency" / level name / line; big score "N karma"; next label "N karma to 7D · Guardian" (or "You have reached Source frequency"); a level-colored bar.
   - Guest: "Sign in to track your karma" (`#/auth`).
   - Stats in `grid-cols-2`: Transmissions, Replies, Resonance given, Followers.
   - "Karmic current" pill "<State> · <flow>%" in the state color, with the state line. Breakdown rows:
     - **Given**: "Posts ×4 · replies ×2 · resonance ×1 · shares ×2"
     - **Learning**: "N lessons ×15 · N practices ×5"
     - **Received**: "Resonance ×0.5 · replies ×1 · followers ×2"
   - "The ascension ladder / Each frequency opens deeper channels in Alienbook.": 7 rows with a dim badge (colored when reached), name · Hz, line, a "You" chip and min karma.
   - "How karma flows": 9 rows with icon, label and pts: Publish +4, Reply +2, Resonate +1, Share +2, Complete a lesson +15, Win a game +1 to +10, Integrate a practice +5, Gain a follower +2, Receive resonance +0.5.
3. **Interactive elements**: none beyond the guest link. The ladder claim "opens deeper channels" is **DEAD**: `NW.channelLevel` gating is unused.
4. **Data**: `NW.fetchKarma` (§1.3). Refreshed on auth and by `karmaSoon()` 1.2 s after actions.
5. **Gaps**: no server karma aggregate (5 count queries per refresh); local components are farmable; the reaction count includes bookmarks and reposts; levels unlock nothing.
6. **Lines**: markup 2104–2171; script `refreshKarma`/`karmaSoon`/`earn` 3523–3535, `karmaVM` 3543–3562; `ab-newworld.js` 7–82.

### 2.10 `/channels`: Academy (catalog)
1. **Route / purpose**: `isAcademy` (`r0==="channels"` and no course matched, which **includes unknown channel ids**). Courses, lessons and podcasts.
2. **Layout / visual**
   - Header "Alienbook" / "Courses, lessons and podcasts on the cosmos, consciousness and every lineage." with a "✦ N +" stars pill that opens the credits modal.
   - Search: "Search channels, holders, topics…" with a clear button.
   - Filter pills: All, Free, 21 lineages (colored pill when active: border, 22% bg and text in the lineage color), Unlocked.
   - "Sort:" Newest / Lowest cost / For humans.
   - **Browsing view** (no query, filter All):
     - Featured course hero `aspect-[16/10] sm:aspect-[21/9]` ("Featured course", title, teaser, "Start reading/Continue", "N lessons · @holder").
     - Stats trio: "N courses to explore", "N lessons read or listen", "✦ N your stars".
     - "Today's transmission": a daily-rotating free lesson with Sunrise icon, title, course · min, excerpt and "Read or listen →".
     - "Things they didn't teach you": up to 14 first-sentence quotes.
     - "Learning paths": 4 hard-coded paths (Origins, Contact, Awakening, Creator) with steps.
     - "Top 10 this week": outlined huge numerals and 150px posters, "N.NK tuned in".
     - "Continue learning", "Start free".
     - Up to 6 tag rails (≥2 courses each) with "See all".
     - Rails use `snap-x overflow-x-auto`.
   - **Filtered view**: a grid of course cards with a hover CTA, lock overlay "Tune In · ✦ N to unlock", tag dot, title, teaser, "N lessons · @holder", price label (FREE in ink / "Tuned" / "✦ N to unlock" in #FFD700), done label and progress bar.
   - Empty: "No channels match this filter yet. / Show all channels".
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Search / filters / sorts | Client filter. **"Newest" does nothing** (catalog order). | LOCAL-ONLY |
| Course cards / rails / paths / facts / daily | Links | — |
| "Top 10 this week" counts | Static `tuned` numbers in the catalog | MOCK |
| Stars pill | Credits modal | MOCK payment |

4. **Data**:
   - Catalog: **static JS** `AB.channels.CHANNELS` (`src/lib/channels.ts.src` plus `ab-academy-*.js`; about 66 channels, prices 0–500 ✦), with lessons from `AB.lessons` (`channelLessons.ts` plus academy files).
   - Per-user state:
     - `alienbook_progress` (key `channelId/lessonId` → timestamp)
     - `alienbook_enrolled`
     - `ab_unlocked`
     - all LOCAL-ONLY
   - `loadRoute` also queries the DB tables `channels` and `channel_members` (L3189–3197), but the Academy **never uses** them.
5. **Gaps**: content should come from a CMS or DB; progress, enrollments and unlocks must be server-side; "tuned" counts are fake; there is no 404 for bad ids.
6. **Lines**: markup 2173–2219; script `academy` 3564–3612.

### 2.11 `/channels/:id`: Course page
1. **Route / purpose**: `isCourseHome`. Course overview, lesson path and course community.
2. **Layout / visual**
   - Hero `h-[300px]`: bg image with a dark gradient, `<ab-art>` (screen blend), back button, tag in the course `tagColor`, H1 34px white, "Guided by @holder" (link `#/profile/:holder`; these holder accounts may not exist).
   - Teaser.
   - **Locked box** (Lock icon): "This frequency is locked. Tune In with ✦ N, or give 3 transmissions in this frequency to unlock free." and a "Tune In ✦ N" button.
   - **Unlocked row**: "Begin path / Continue / Review path" (accent link to the next unfinished lesson), "Enroll/Enrolled" toggle, "Codex" (Download icon), "N of M complete", progress bar in `tagColor`.
   - Tabs: **Path / Community**.
     - Path: rows with a 36px number circle ("01"; when done, filled with `tagColor` and a check), title, "N min", ChevronRight. When locked, rows link back to the course.
     - Community: composer (MyAvatar, textarea 600 "Share an insight with this path's community", Share), spinner, empty "Be the first voice here / Insights shared from lessons in this path gather in this space.", posts as TransmissionCardV2.
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Tune In ✦ N | Opens the unlock modal (L2803–2812): image header, "Unlock this Frequency", "Ongoing transmissions from @holder, exclusive to tuned beings. Your access never expires.", Price / Your balance / After, "Tune In ✦ N" (disabled if insufficient), "Buy ✦", Cancel. Confirm → `ab_stars_spent += price`, `ab_unlocked += id`, toast, then go to the course. | LOCAL-ONLY |
| "3 transmissions to unlock free" | **Not implemented** | DEAD |
| Enroll | `alienbook_enrolled` toggle, toast | LOCAL-ONLY |
| Codex | Builds a `.txt` of title, "ALIENBOOK · FREQUENCY CHANNEL CODEX", steward and all lessons, downloads `<id>-codex.txt`, toast "Codex downloaded ✦". **Works even for locked courses' lessons in memory**; the button is shown only when unlocked, but the content is client-side anyway. | LOCAL-ONLY |
| Community tab load | `transmissions` top-level with `content ILIKE %#<channelIdNoHyphens[0..24]>%`, latest 40. **No `media_urls`** in the select. | REAL-DATA |
| Share (community) | Sign-in guard → optimistic local post → `createTransmission(text + "\n\n#tag", public)`, `karmaSoon`, toast "Shared with the community / +4 karma" | REAL-DATA |

4. **Data**: static catalog and lessons; `transmissions` by hashtag.
5. **Gaps**: entitlement or gating must be server-side (the content ships to the client today); a real course↔post relation; holder profiles; locked lesson content is exposed.
6. **Lines**: markup 2221–2269, unlock modal 2803–2812; script 3614–3652 (`doUnlock` 3587).

### 2.12 `/channels/:id/:lesson`: Lesson reader
1. **Route / purpose**: `isLesson` (only when the lesson exists **and** the course is unlocked). Long-form reading with an audio "podcast".
2. **Layout / visual**
   - Sticky header: back, course title / "Lesson i of n", 2px progress bar in `tagColor`.
   - Hero `min-h-[340px] max-w-[620px]`: image, `<ab-art>`, glow; tag chip (tagColor at 26% bg, 66% border); huge number "01"; H1 34px (`@xl` 42px); meta "N min read · N words · @holder" and a "Listen/Pause/Resume" pill.
   - **Player card** (`max-w-[620px]`):
     - Play/Pause, "Listen to this lesson" and status, e.g. "Conversation with Maya and Theo · tap play", "Writing and recording the episode…", "Preparing studio voice N%", "Maya is talking · Part 3 of 12", "Paused", "Intro", "Closing".
     - Prev / next paragraph and Stop while active.
     - Format: Conversation / Solo.
     - Voice (Solo only): Woman / Man plus a voice select (browser voices, or ABVoice studio voices).
     - Pills: Sound on/off, engine label ("Browser voice" / "Studio voice" / "ElevenLabs v3"), Music on/off, Follow along, A− / A+ (font scale 0.85–1.6).
     - Speed 0.85× / 1× / 1.15× / 1.3×; progress bar.
   - "In this lesson" takeaways (2–4 first sentences).
   - Optional diagram `<ab-diagram data=L.visual>` with caption.
   - Paragraphs: 18px/30px scaled; first paragraph 19px with a 64px drop cap in `tagColor`. Every sentence chunk is a clickable span (`ab-seg-i-k`) that jumps playback, with karaoke highlight `bg-ab-accent/30`.
   - **4 appended template sections** keyed off the tag ("Go deeper", "Practice for today", "Reflect", "Carry it with you"). This generic text is **not part of the lesson** and is the same across lessons with the same tag.
   - "Integration / What shifted in you while reading?" textarea (600; placeholder "…shared with the path's community, +5 karma"), "Complete lesson · +15" or "Integrated", and "Next lesson / Back to path →".
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Listen / sentence click | `podToggle`. Duo mode writes a two-host script with **AI**: `window.claude.complete(prompt)`, otherwise `POST <alienbook_api_base>/api/podcast-script`, cached in localStorage. Engines: cloud (`ABVoice` → `/api/tts` and `/api/podcast`, ElevenLabs v3), studio (on-device neural TTS), browser (`speechSynthesis`). | External AI/TTS + LOCAL-ONLY prefs (`ab_pod_*`, `ab_read_fs`) |
| Complete lesson | Sets `alienbook_progress[key]`, auto-enrolls, `earn("lesson")` (+15 local) | LOCAL-ONLY |
| Reflection + Complete | `earn("practice")` (+5 local) and `createTransmission(refl + '\n\n— reflecting on "<title>" #tag', public)` | REAL-DATA + LOCAL |
| Next / back | Links | — |

4. **Data**: static lesson `{id, title, body (markdown-ish, *em*), visual?}`.
5. **Gaps**:
   - **Locked or invalid lesson URLs render an empty `<main>`** (no "locked" or 404 state).
   - Progress is local.
   - AI podcast generation and TTS need server endpoints, cost controls and caching.
   - The generic appended sections are padding.
   - No accessibility labels on sentence spans.
6. **Lines**: markup 2271–2323; script 3654–3700, `lessonExtras` 4047–4067, podcast engine 4032–4166.

### 2.13 `/avatar`: Avatar Studio ("Illustrated character" tab)
1. **Route / purpose**: `/avatar` or `/dna`. A two-option bar (`avBar`, L329–330): "**My photo, transformed**" (ScanFace; the default `avTab="photo"`, rendered as `isWizard` → `AvatarStudio.dc.html` at L340, **outside this slice**) and "**Illustrated character**" (Palette). The second option renders `isAvatar` → `<x-import AB.AvatarStudio>` = React component `src/routes/avatar.tsx.src` (L2326–2330).
2. **Layout / visual** (React)
   - `max-w-6xl px-4 py-8`. H1 "Avatar Studio" (`text-gradient-neon`) with "Craft a portrait no one else in the galaxy has. Every dial matters." and a "Unique Me" (Sparkles) randomize button.
   - Two-column `lg:grid-cols-[2fr_3fr]`.
     - Left: a 340px "NFT" card with a conic prism border in the aura color, ALIENBOOK wordmark, edition "GENESIS", serial (FNV hash), rarity (Common / Rare #20f6d3 / Epic #7a5cff / Legendary #FF2EBE / Mythic #FFD700 by count of non-default dials) and a dimension label (`profile.dimension_tier` or "5D").
     - Right: tabs **Body / Expression / Accessories / Backdrop / Markings / Frame**.
     - Body: species, skin variant, eye style, aura color, aura intensity, aura FX.
     - Accessories: 3 slots (head 8, face 6, body 6), each with a star cost. 4 are free (antenna, visor, collar, thirdeye); the rest show a Lock.
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| All dials / Unique Me | `saveAvatarConfig` | LOCAL-ONLY |
| Locked accessory | Toast "Locked — acquire it in the Shop first"; shop button → `#/shop`. Ownership via `ab_owned`, **but the ids never match shop ids**. | DEAD unlock path |
| Save design | Local save and toast with serial and rarity | LOCAL-ONLY |
| Set as profile picture | `html2canvas` (CDN) → PNG → `uploadMedia` to `profile-images` storage → `setPhotoAvatar(url)`, which writes **only** `localStorage.alienbook_dna_portrait` and `alienbook_profile_avatar`. `profiles` is not updated. | REAL-DATA upload + LOCAL-ONLY link |
| Export | PNG download `alienbook-<handle>-<serial>.png` | LOCAL-ONLY |
| Share | Copies `https://alienbook.io/@handle` (wrong scheme) | DEAD-ish |

4. **Data**: storage upload only; species does not write back to `profiles.species`.
5. **Gaps**: avatar config and profile image need server persistence (`profiles.avatar_url` or a config column); shop↔accessory catalog unification; the NFT language implies collectibles that do not exist.
6. **Lines**: markup 2325–2330 (tab bar 329–330); script `avBar`/`isAvatar` L5823; `src/routes/avatar.tsx.src` (723 lines), shims `ab-runtime.js` L168–174.

### 2.14 `/species`: Lineage library
1. **Route / purpose**: `isSpeciesLib`. Upload one reference portrait per lineage. It "becomes the face of every being of that lineage across Alienbook until they sequence their own, and guides the DNA engine's look."
2. **Layout / visual**: sticky header with back (`#/avatar`), "Lineage library" / "N of 22 lineages have a reference portrait"; intro paragraph; hidden file input; grid `grid-cols-2 sm:grid-cols-3 gap-px` on a `bg-ab-line` gutter. Tile: image or "ImagePlus · Add reference", color dot (glow) with name, DNA code chip (e.g. PLE, SIR, RPT), and a remove X.
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Tile | Opens the file picker → `NW.toSquare(img, 512)` → `NW.setRef(key, dataURL)` in localStorage; toast "Reference saved / Every being of this lineage now uses it." | LOCAL-ONLY (claim is false beyond this device) |
| Remove | `NW.setRef(key, null)` | LOCAL-ONLY |

4. **Data**: none server-side.
5. **Gaps**: this is an **admin/CMS function exposed to every user**. It needs an admin role, server storage and moderation of uploaded faces.
6. **Lines**: markup 2332–2355; script `library` 3770–3779; `ab-newworld.js` L118–119.

### 2.15 `/post/:id`: Post detail and comments
1. **Route / purpose**: `isPost`. A single transmission with its reply thread.
2. **Layout / visual**: sticky header with back (`history.back()` or `/feed`) and "Post"; spinner; missing "This post is unavailable / It may have been deleted."; the main card (TransmissionCardV2); a reply bar (MyAvatar, input "Post your reply", 280 chars, Enter to send, "Reply" pill disabled when empty); replies as full TransmissionCardV2 cards (flat list).
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Load | `transmissions` by id (`maybeSingle`), then replies where `parent_id=id` and content NOT LIKE `⟦vote%`, ordered `created_at asc`. **The select omits `media_urls` and `transmit_count`**, so the detail view shows **no images or video** and repost counts read 0. | REAL-DATA (bug) |
| Reply | Sign-in guard → optimistic **prepend** (the list is otherwise ascending, so the order is inconsistent) → `createTransmission({content, parentId})` → `aliMention`: if the text contains `@ali`, `window.claude.complete(...)` generates a reply. The client creates or uses a `profiles` row `handle:"ali"` (verified) and inserts the AI reply. Toast "Your reply was sent". | REAL-DATA + **AI** |
| Card actions | §3 | — |

4. **Data**: `transmissions` (`id, author_id, content, frequency_tag, parent_id, visibility, resonate_count, dissonance_count, created_at, profiles:author_id(display_name, handle, species)`).
5. **Gaps**: no nested threading or parent context when the post itself is a reply ("Replying to…"); no pagination; views are 0 on direct links (views exist only after `loadFeed`); AI replies are client-initiated; the 280 limit differs from 2,200 for posts.
6. **Lines**: markup 2357–2378; script `loadRoute` 3183–3188, `out.detail` 5502–5521, `aliMention` 4422–4431.

### 2.16 `/profile` and `/profile/:handle`
1. **Route / purpose**: `isProfile`. Own or other being's profile (URL scheme §1.7).
2. **Layout / visual**
   - Sticky header `h-[53px]` with back, name / "N posts".
   - Banner `h-[200px]`: `linear-gradient(135deg, <aura_color or species defaultAura>40 0%, #16181c 70%)`. There is no banner upload.
   - Avatar: `AB.AlienSpeciesAvatar` 134px (`max-w-[25%] min-w-[80px]`), `-mt-[15%]`, `border-4 border-black`, with `aura-color`.
   - Action buttons: "Edit profile" (me); Mail icon and Follow / Following (hover "Unfollow", danger tint) for others.
   - Name 20px extrabold with the blue check (22px, glow); @handle; bio; species identity chip (identity color on 10% bg); "Joined Month YYYY" (CalendarDays); "N Following · N Followers".
   - Tabs: **Posts / Replies / Likes**.
   - Empty states:
     - Replies: "No replies yet".
     - Likes: "No likes yet" / "Tap the heart on any post to show it some love…".
     - Posts: "You haven't posted yet" or "@x hasn't posted" / "When they do, their transmissions will show up here."
   - `needsAuth`: "Your profile lives here / Sign in to set up your being… / Sign in".
   - Missing: placeholder banner and avatar, "@handle / This account doesn't exist / Try searching for another."
3. **Interactive elements**

| Element | Behavior | Tag |
|---|---|---|
| Load | `profiles.select("*").ilike("handle", handle).maybeSingle()`. **ILIKE with `_` wildcards**: handles such as `luna_cohen` can match others, and `maybeSingle` errors on several matches, which shows as "doesn't exist". Then counts from `follows` (head counts) **plus `follower_base`/`following_base`** (seeded inflation), and the last 50 `transmissions` by author (posts and replies split). **No `media_urls`/`transmit_count`.** | REAL-DATA + MOCK counts (bug) |
| Follow / Following | Updates the local `alienbook_following` list and adjusts the count optimistically. `componentDidUpdate` → `syncFollowDB` checks and inserts or deletes `follows`, then reloads the graph and counts. | REAL-DATA (async, local-first) |
| Message | `go("/messages")`. It does **not** open a conversation with this user. | DEAD-ish |
| Tabs | Posts and Replies come from the loaded rows. **Likes shows the viewer's own resonated posts from the in-memory feed**, even on someone else's profile. | REAL-DATA (bug) |
| Edit profile | Modal (L2632–2654): Name (50) and Bio (160, "N/160"), Save (disabled while busy) → `profiles.update({display_name, bio})`, updates `AB.auth.profile`, toast "Profile saved" or the error message. Avatar, banner, species, aura and handle cannot be edited here. | REAL-DATA |

4. **Data**: `profiles` (`id, handle, display_name, bio, species, aura_color, created_at, verified, premium, follower_base, following_base, mission` — `mission` is computed but never rendered), `follows`, `transmissions`.
5. **Gaps**: exact case-insensitive handle lookup; real follower counts; Likes tab per profile (`reactions` by `user_id`); pinned post (the menu's "Pin" is fake); media on profile posts; pagination beyond 50; blocked or muted state on the profile; no counts for posts beyond 50 ("N posts" is capped).
6. **Lines**: markup 2379–2459, edit modal 2632–2654; script `loadRoute` 3169–3182, `out.profile` 5474–5501, `out.edit` 5616–5631, `syncFollowDB`/`refreshCounts` 4988–5001, follow diff hook L3019, `vf` merge L5736.

### 2.17 "This page doesn't exist" (404)
1. **Route / purpose**: `isOther` = shell visible, path ≠ `/`, and root not in `built`.
2. **Layout / visual**: `max-w-[380px] px-6 py-20`; "This page doesn't exist" (31px extrabold, `leading-9 tracking-[-0.02em]`); "Try searching for something else." (15px muted); accent pill "Search" (`h-11 px-6`) → `#/explore`.
3. **Interactive elements**: Search link only.
4. **Data**: none.
5. **Gaps**: no 404 for **sub-routes** of known roots. `#/channels/<bad>` shows the catalog, `#/channels/<id>/<bad or locked>` is blank, and `#/games/x` shows games. Only communities ("Community not found"), posts and profiles have their own not-found states.
6. **Lines**: markup 2460–2468; script `built` L5732, `isOther` L5829.

---

## 3. Transmission cards

### 3.1 `TransmissionCardV2.dc.html`: the card used everywhere in v2
- Used at v2 L72, 659, 1052, 1153, 1167, 1398, 1622, 2266, 2367, 2374 and 2444 (11 imports).
- The template has no logic of its own (its `renderVals` returns `{}`). All values come from **`postVM(post)`** (L3402–3521).

**Structure and visual spec**
- Container: `<article class="relative border-b border-ab-line px-4 pt-3 hover:bg-ab-text/[0.02]">`. Content column `min-w-0 max-w-[720px] flex-1`.
- **Context line** (above, `pl-[52px]`, 13px muted):
  - `Orbit` icon and **tribe name** button (`AB.tribes.tribeForSpecies`; click → `/feed`, effectively DEAD).
  - Optional **badge**: "Trending" (TrendingUp icon, `var(--ab-accent)`) when `likes>500` and not mine; or "Star message" (Star, `#e8c547`) when `post.tag === "Star Message"`. **That second branch can never trigger**: `transmissionToPost` sets `tag = frequency_tag` = "StarMessage" (no space). DEAD.
  - Optional **visibility**: Lock icon with "Followers" (visibility `followers`) or "Channel" (any other non-public value).
- **Avatar** 40px circle link → `#/profile/:author`; `AB.AlienSpeciesAvatar(handle, species, identity, aura-color)`; blue double ring when verified.
- **Header line** (15px/20px):
  - display name (bold, link)
  - verified **BadgeCheck** #1d9bf0 19px with glow
  - member glyph (✦ / 💎 / 👑, colored)
  - `@handle` (muted)
  - `·` species dot and identity label (12-identity palette)
  - `·` **liveTime**
- **Time format** (`formatRelative`): `<10s "just now"`, `<60s "Ns"`, `<60m "Nm"`, `<24h "Nh"`, `<7d "Nd"`, `<5w "Nw"`, otherwise `"Mar 4"` (or `"Mar 4, 2024"` in another year). Computed at render; no ticking re-render inside the card.
- **Right of header**: Follow pill (`h-7 bg-ab-text text-ab-bg`) or Following (hover "Unfollow" in danger), hidden on own posts. Then the **More** (MoreHorizontal 34px) menu: 300px popover with the glow shadow `0 0 15px rgba(255,255,255,.2)`.
- **Text**: `whitespace-pre-wrap break-words text-[15px] leading-5`.
  - `#tags` and `@mentions` render as accent-ink links. A mention goes to `#/profile/<lowercased>`; a tag sets the Explore query and goes to `#/explore`.
  - `#c_<slug>` tokens are stripped.
  - Clicking the text opens `/post/:id`, records `ab_history` (last 100) and interest learning (`ab_interest`).
- **Media**:
  - More than one image: `<ab-carousel srcs=JSON>` (`rounded-2xl`).
  - One image: `aspect-[4/3] rounded-2xl border bg-cover`.
  - Video (`.webm/.mp4/.mov` in `media_urls`): `aspect-video` `<ab-video feed="1" fit="cover">`.
  - Double-clicking media likes the post and plays a big white heart animation (global listener L3105–3108).
- **Poll** (when content ends with `⟦poll {"o":[..≤4],"e":endsAtMs}⟧`):
  - Option buttons `h-9 rounded-md`. Before voting they are accent-bordered, bold and centered.
  - After voting or after the end: a bar with width = pct (`rgba(45,212,191,.22)` for mine, `rgba(255,255,255,.06)` for others), a CircleCheck on my option, and the pct.
  - Footer "N votes · Nd left / Nh left / Nm left / Final results".
  - Vote: guests get toast "Tune in to cast your frequency". Otherwise local `alienbook_polls` plus a child `transmissions` row `content:"⟦vote <i>⟧"` (`hydratePolls` dedupes per user), toast "Frequency cast ✦ +1 Karmic Flow" (no such karma exists).
- **Action bar**: `-ml-2 mt-1 flex max-w-[480px] justify-between text-ab-muted`. Hit areas are 34px circles, icons 18px with `sw=1.75`, counts 13px `tabular-nums`. **Counts are hidden when 0**, except views. Click micro-interactions (L3093–3104): pop scale, particle burst and 12 ms vibration for Heart (#f91880), Repeat2 (#00ba7c, spin) and Bookmark (#1d9bf0).

**Every action**

| # | Control | Icon | Behavior | Counter | Tag |
|---|---|---|---|---|---|
| 1 | Reply | `MessageCircle`, hover ink | `go("/post/:id")` | `commentCounts[id]` from `fetchCommentCount` (exact count of child rows excluding votes; only for the first 40 feed posts) | REAL-DATA |
| 2 | Repost menu | `Repeat2` (green when reposted) | Opens a 192px menu: **Repost / Undo repost** (sign-in guard; `alienbook_reposted`; `toggleReaction(id,"transmit")`; `karmaSoon`; toasts §1.1) and **Quote** (`PenLine`; opens compose prefilled `\n\n— @author: "<first line ≤120>"`; no quote link or embed is stored) | `transmit_count` ± local delta vs server set (`srvReposts`) | REAL-DATA |
| 3 | Like / Resonate | `Heart` (pink fill when resonated with the default glyph) or the chosen cosmic glyph (16px) | Click toggles resonate. **Guests can like** ("Liked on this device / Sign in to sync your reactions."; local only). Signed in: `toggleReaction(id,"resonate")`. Optimistic `likes ±1`. | `resonate_count` compact (1.2K / 12K / 1.2M) | REAL-DATA + LOCAL-ONLY |
| 3a | Reaction picker | Hover popover (180 ms leave delay), `rounded-full`, 4 glyph buttons 36px with `hover:scale-125`; tooltip "<Label> · <mock count>" | Sets the local glyph; first pick also writes DB resonate. No touch long-press path: mouse hover only. | MOCK breakdown | LOCAL-ONLY + MOCK |
| 4 | Views | `ChartNoAxesColumn` (not a button) | — | `likes × (22–60 hash multiplier) + hash%40 + local load count` (`post_views_<id>` in localStorage) | **MOCK** |
| 5 | Bookmark (Codex) | `Bookmark`, fill accent when saved | `toggleReaction(id,"codex")` if signed in and UUID; always `alienbook_bookmarks`; toast. No guest guard. | none | REAL-DATA + LOCAL-ONLY |
| 6 | Share menu (240px) | `Share` | **Copy link** (`…#/post/:id`; `earn("share")` +2 local karma; toast "Energy released ✦ +1 Karmic Flow" or "🔗 Link copied — share your frequency"); **Send to a friend** (share sheet §4); **Share to X** (tweet intent with excerpt, "— @author on Alienbook" and url); **WhatsApp** (`wa.me`); **Telegram** (`t.me/share`) | `ab_shares` local counter (sheet only) | LOCAL-ONLY / external intents |
| 7 | More menu (own post) | — | **Edit post** (modal L2656: textarea 2,200, "N left", Cancel/Save → `transmissions.update({content})`; no "edited" marker); **Pin to your profile** (toast only); **Delete** (danger; no confirm; local removal and `transmissions.delete`; reply counts adjusted); divider; **Copy link** | — | REAL-DATA / DEAD (Pin) |
| 8 | More menu (others) | — | **View @a**; **Not interested in this post** (`alienbook_hiddenPosts`); **Mute #firstTag** (`alienbook_mutedTopics`); **Mute / Unmute @a** (`alienbook_muted`); **Block / Unblock @a** (`alienbook_blocked`); divider; **Copy link**; **Report post** (danger; `ABSafety.report` per-device counter `ab_reports`; hides locally; when the count reaches 3 the toast says "Hidden for everyone pending review", which is **false**) | — | **LOCAL-ONLY** (the `blocks` and `mutes` tables exist but are unused) |
| 9 | Follow / Following | — | Sign-in guard, local list, **and** `AB.data.toggleFollow` (toggle semantics) **and** `syncFollowDB` via the state diff. The two DB writers can race and cancel each other. | — | REAL-DATA (race bug) |
| 10 | Inline comments (open only when another view sets `openComments`, e.g. Reels) | — | Composer (MyAvatar 32px, input 280, Enter/Reply → `postComment`: optimistic plus `createTransmission(parentId)` plus `aliMention`; toast "Reply transmitted ✦"); list of `@handle` with an "Author" chip (`bg-ab-accent/15`), `· time`, text; spinner while loading | REAL-DATA |

**Data used by the card**: `transmissionToPost(row)` → `{id, author (lowercased handle, "traveler" fallback), display ("Traveler"), species, aura, emoji, text (poll suffix stripped), tag, likes, dissonances, reposts, createdAt, time, tags[], image, images[], videoUrl, visibility, poll}`.
**Not on the card**: dissonance and activate controls, edited flag, quote embed, demo/seeded badge, location (the composer collects `place` but the card never shows it), scheduled state, sensitive-content blur.

### 3.2 `TransmissionCard.dc.html`: legacy v1 card
- Used **only by the legacy `Alienbook.dc.html`**, not by v2. Same `post` contract, with these differences:
  - Uses the `AB.VerifiedBadge` (13px) and `AB.SpeciesTagByHandle` components instead of the inline check and the identity dot.
  - No identity dot and no tier glyph.
  - Header reads `@handle · time` on one line.
  - Single image only. No carousel, no video.
  - Meta row **below** the content: `visLabel · badge · in <tribe>`.
  - Reaction popover **shows per-glyph counts**.
  - Emoji-prefixed menu labels: "↩ Repost", "✏️ Quote transmission", "🔗 Copy Link", "🐦 Share to X/Twitter", "📱 WhatsApp", "✈️ Telegram". There is no "Send to a friend".
  - Views (`BarChart2`) sit at the end of the bar.
  - Comment composer "Write a reply…" with a "N/280" counter; "Tuning in…" while loading; per-comment "✦ N" resonance counts.
  - Loads the `_ds/industry-…/_ds_bundle.js` design-system bundle.
- Lines 1–167. Prefer V2 for production.

---

## 4. Other overlays inside lines 1579–2932 (shared shell; owned by other slices, listed for completeness)

| Lines | Overlay | Notes |
|---|---|---|
| 2470–2563 | Right rail v2 (feed only) | Search, notifications bell, guest CTA, "Live now" (`live.online` = `simOnline()`, a **MOCK** sine-wave about 10.4k), Frequency mini-card (`karmaVM`), "Get verified" CTA, "Today on Alienbook", "What's happening", "Who to follow", footer "© 2026 Alienbook" |
| 2573–2617 | Story viewer | Local stories (`ab_my_story`, 24 h); reply, like, views, add, delete |
| 2618–2630 | Mobile bottom nav and compose FAB | — |
| 2656 / 2657 | Edit post modal / Safety notice modal | Edit is used by the card (§3.1 #7) |
| 2658–2731 | Create sheet / ComposeModal v2 (poll) | Compose (Quote prefill lands here) |
| 2732–2743 | Call overlay | WebRTC |
| 2744–2787 | New chat / conversation info | Messages |
| 2788–2797 | **Share sheet** (`shareVM` L5227–5238) | "Send to someone" search over `profiles` (`loadPeople`) with recent DM peers first, up to 18 people. Each person → `dtChat(id, "“excerpt”\nurl")`. Actions: Copy link, Post to my feed (opens compose with the link), WhatsApp, X, Telegram. Increments the local `ab_shares`. |
| 2798–2802 | Ali guest modal | "Ali remembers those who stay ✦" |
| 2803–2812 | Academy unlock modal | §2.11 |
| 2813–2836 | Shop acquired and credits modals | §2.4 |
| 2837–2871 | Community studio | §2.2b |
| 2872–2883 | Soul Match "It's a match" | §2.3 |
| 2884–2897 | Ali side panel | AI chat |
| 2900–2919 | GuestFeedGate | "The frequency runs deeper ✦", "Tune In" → `#/auth` |
| 2921–2930 | Toaster v2 | — |

---

## 5. Top 15 production gaps in this slice

1. **No real payments or entitlements.** Membership (Plus/Premium/Authority), Soul Match plans, star packs, boosts, gifts, channel unlocks and shop purchases are client-side flags ("Billing connects later"). The client writes its own `profiles.verified` and `profiles.premium`. Production needs a billing provider, server-side entitlements and RLS that blocks self-granting.
2. **The ✦ star economy is not a ledger.** The balance is recomputed as `50 + ab_bonus + karma − ab_stars_spent` from localStorage, so it is editable, device-bound, and shrinks when karma drops. The founder auto-login seeds 2M stars and Gold. Production needs a server ledger with explicit earn and spend events.
3. **Promised rewards are never paid.** Mission ✦ (+120/+80/+200), the invite goal (500 ✦), membership "stars every cycle", "+10 Starseeds" toasts, "+1 Karmic Flow" toasts, and "3 transmissions unlock a channel free".
4. **Three conflicting tier systems.**
   - /membership: Plus $4.99 / Premium $11.99 / Authority $39.
   - Legacy: Wanderer / Star Being / Council / Galactic Authority. These still drive the compare table, shop label, creators requirements, toasts and community limits.
   - Soul Match: Free / Plus $9.99 / Gold $19.99.
   - Premium does not grant the blue check, and community limits disagree with the copy (code 1/3/10/999 vs copy 1/5/Unlimited).
   - There is no cancel or release UI, and the FAQ claims "real money 1:1 USD".
5. **The reaction model is half-built.** The DB has 5 types, but only resonate (Like), transmit (Repost) and codex (Bookmark) are reachable. Activate has no UI. Dissonance is a hidden downvote used in ranking with no way to cast it. The Ignite/Awe/Laugh glyphs are local-only with a fabricated breakdown. The product must choose the canonical reaction set and its semantics.
6. **Fabricated metrics are shown as real.**
   - Post views: likes × hash.
   - Follower and following counts: plus `follower_base` and `following_base`.
   - Community "active now" and member faces.
   - Academy "tuned in" and Top 10.
   - Event attendees.
   - Soul Match online status, a 10k synthetic population, auto-matches (34%/70%) and simulated traffic.
   - "Live now" online count.
   - Seeded engagement everywhere, with no "demo" badge.
7. **Data over-fetch and privacy leaks.** Every `dating_profiles` row (age, lat/lon, identity), up to 20k `dating_swipes`, 50k `community_members`, 5k `follows`, and all profiles' premium and verified flags are loaded into every client. There is no pagination on any list in this slice.
8. **Moderation and safety are local-only.** Post reports (with a false "hidden for everyone" toast), Soul Match reports, mute, block, not interested and muted topics live in localStorage, although the `blocks` and `mutes` tables exist. Soul Match photo verification is client-trusted (FaceDetector). Age is self-attested. Moments leak into the public feed. Voice intros are stored as base64 in the row.
9. **Query bugs drop data.**
   - Profile, post-detail and course-community selects omit `media_urls` and `transmit_count`, so there is no media and repost counts read 0.
   - Profile lookup uses an unescaped `ILIKE`, so `_` acts as a wildcard and can produce wrong or missing profiles.
   - The profile Likes tab shows the viewer's own likes.
   - Profile posts are capped at 50.
   - Optimistic replies are prepended to an ascending list.
10. **Follow has a double-write race.** The card calls `toggleFollow` and the `syncFollowDB` diff hook also writes. The following list is local-first in `alienbook_following`. The profile "Message" button opens the inbox, not a conversation with that user.
11. **Communities lack structure and authorization.** Posts link to communities by a `#c_<slug>` content substring instead of a `community_id`. "Invite only" is not enforced. Owner delete is checked in the UI only and leaves posts behind, with no confirm. There are no roles or moderation. The growth-plan item "Share to feed" never completes from its button. The slug page has no loading state.
12. **Academy gating and progress are client-side.** Full lesson bodies ship in static JS, so locked content is exposed (Codex can export it). Unlocks, enrollments and progress are in localStorage. The DB `channels` and `channel_members` are queried but unused. Karma-level gating is unused. "Newest" sort is a no-op. Locked or invalid lesson URLs render a blank page.
13. **AI and external dependencies need server endpoints and cost control.**
    - Podcast script via `window.claude.complete` or `/api/podcast-script`.
    - TTS `/api/tts` and `/api/podcast` (ElevenLabs v3) plus on-device studio voice.
    - `@ali` auto-replies are generated client-side and inserted as a verified "ali" profile the client creates.
    - Unsplash hotlinks, the `html2canvas` CDN, `FaceDetector` and `MediaRecorder`.
14. **Dead or broken flows.**
    - Invite referrals: `?ref` is ignored and `ab_invited` is never written.
    - Shop items do nothing: ids do not match Avatar Studio accessories and there is no inventory.
    - Avatar "Set as profile picture" only saves locally (storage upload, no `profiles` update).
    - Avatar "Share" uses a wrong `alienbook.io/@handle` URL.
    - The lineage library is an admin tool open to all and stored per device.
    - The "Star message" badge never matches (tag "StarMessage").
    - "Pin to your profile" is toast-only.
    - Creators "Unlock →" points to non-existent tiers.
    - Karma levels "open deeper channels" but unlock nothing.
15. **Karma and games are farmable and loosely defined.** Lessons, practices, shares and all game points are local increments. "Resonance given" counts bookmarks and reposts. Missions use the device's local midnight. The leaderboard samples the last 400 posts. Best scores and RSVPs are local. Events are hard-coded. Concepts the brief expected — dimension tiers 3/5/7/12, Rank, Flair, Burst posts — **do not exist** in this prototype (only the 3D–12D karma ladder and an unused `profile.dimension_tier`). They must be specified from scratch if they are wanted.
