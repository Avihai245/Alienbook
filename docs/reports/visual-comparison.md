# Visual comparison: Claude Design prototype vs production app

Independent UI/UX review, 2026-11-28. Reviewer did not build the app. No source code was changed.

- **Prototype**: `Alienbook v2.dc.html` served at `http://127.0.0.1:8765/Alienbook%20v2.dc.html#/<route>`, rendered with local CDN copies. It auto-signs-in the fake `founder` (verified, Gold, 2,000,050 stars) and seeds fake data.
- **App**: `http://localhost:3000` (Next.js dev server) on the local Supabase stack, signed in as `alice@test.local` unless noted. Some states used `bob@test.local` (enrolled in a course) or a guest.
- **Screenshots**: `/tmp/claude-0/-home-user-Alienbook/15fb86f3-03f3-547f-a13d-3a054c13686e/scratchpad/shots/review-ui/`. Each screen has `<screen>-proto-1440.png`, `<screen>-app-1440.png`, `<screen>-proto-390.png` and `<screen>-app-390.png`. The two overlays `shell-drawer` and `notif-dropdown` were captured at 390 only. Full-page captures are named `*-1440-full.png`.
- **Side-by-side images**: in `…/shots/review-ui/pairs/`. Each `pair-<screen>-<w>.png` has the prototype on the left and the app on the right. The `g390-*.png` files are 6-screen grids at 390.
- **Extra app states**: `course-bob-app-*`, `lesson-bob-app-*` (enrolled learner), `feed-guest-app-*` (signed out) and `404-app-1440-bg-hidden.png` (the 404 page with the background layer hidden, to prove the content exists).
- **Scripts** (scratchpad, not in the repo): `rv/proto-rv2.js`, `rv/app-rv2.js`, `rv/pair.py`, `rv/grid.py`.

## How to read this report

Each deviation is tagged with one of two classes:

- **INTENDED**: fabricated data or fake features were removed, an honest "unavailable" state was added, or the change is for security. These follow `docs/00-discovery.md` §4 and the "fabricated data" sections of the inventories.
- **UNINTENDED**: a bug or a loss of fidelity.

Each deviation also names the app file to change. Priorities are P1 (visible bug or missing component), P2 (noticeable deviation) and P3 (polish).

### Things that are not deviations

**Prototype harness artifacts**
- The harness blocks remote images (Unsplash covers and faces). The prototype therefore shows letter monograms and dark covers.
- The prototype runs as `founder`, so it shows 2,000,050 stars, Gold and blue checks.

**App dev-mode artifact**
- The black "N" circle at the bottom-left of every app screenshot is the Next.js dev indicator. It sometimes overlaps the theme toggle or the first tab. It does not exist in production builds.

**A rendering quirk in the prototype**
- The prototype's `<helmet>` CSS contains the unlayered rule `ab-icon{display:inline-block;width:1.25em;height:1.25em}`. It beats the Tailwind v4 utilities, which are in `@layer utilities`.
- As a result, prototype icons render at 1.25 × the font size, whatever their `h-[26px]`/`hidden` classes say:
  - rail icons render at 24px, not 26px;
  - bottom-tab icons render at 20px, not 26px;
  - the Feather icon still shows on the xl "Post" button.
- The app follows the class strings literally. Where this produces a visible difference, it is listed as P3. The prototype's *rendered* look is the design.

---

## Summary of verdicts

| # | Screen | Verdict | Key point |
|---|---|---|---|
| 1 | Shell: nav rail (1440) | MINOR DEVIATION | Icon sizes and the xl Post button; profile chip menu added |
| 2 | Shell: mobile header + drawer | MINOR DEVIATION | Drawer adds name, theme toggle and Log out |
| 3 | Shell: bottom tabs + compose FAB | MINOR DEVIATION | Tab icons 26px vs rendered 20px |
| 4 | Shell: desktop FAB stack (Ali + Chat) | **MISSING** | Not implemented |
| 5 | Shell: notifications dropdown | MINOR DEVIATION | Typed icons and clickable rows (improvement) |
| 6 | Shell: splash "RAISE YOUR FREQUENCY" | **MISSING** | Not implemented |
| 7 | Feed | MINOR DEVIATION | Composer toolbar hidden; suggestion carousel, nudges and "why" labels missing; right rail restyled |
| 8 | Post card | MINOR DEVIATION | Badge icon and colors; Reply behavior; micro-interactions missing |
| 9 | Create sheet | MATCH | — |
| 10 | Composer (inline + modal) | MINOR DEVIATION | Toolbar only on focus; Editor/Beam/Schedule/Place tools missing |
| 11 | Post detail | MINOR DEVIATION | Extra metadata row; demo counters made prominent |
| 12 | Profile (own) | MINOR DEVIATION | Media tab, level chip, links (additions) |
| 13 | Profile (other) | MINOR DEVIATION | Demo label, `…` menu; real counts |
| 14 | Explore | **MAJOR DEVIATION** | Search and tabs moved above the hero; most Discover sections replaced |
| 15 | Notifications | MINOR DEVIATION | All/Mentions tabs added |
| 16 | Bookmarks | MINOR DEVIATION | Header count fixed; tombstone card shows badges |
| 17 | Messages | MINOR DEVIATION | Device-key setup pane; no Groups |
| 18 | Settings | MINOR DEVIATION | Much fuller; content capped at 720px |
| 19 | Communities home | MINOR DEVIATION | Topic chips added; mock presence removed |
| 20 | Community page | MINOR DEVIATION | Posts/Members tabs, members-only composer |
| 21 | Academy catalog | MINOR DEVIATION | Learning paths and Top 10 missing |
| 22 | Course | MINOR DEVIATION | A free course is shown as locked until "Start course" |
| 23 | Lesson | MINOR DEVIATION | Podcast player replaced by a "coming soon" card |
| 24 | Avatar: photo tab | **MAJOR DEVIATION** (intended) | AI portrait studio replaced by an unavailable state |
| 25 | Avatar: illustrated tab | MATCH | — |
| 26 | Studio | **MAJOR DEVIATION** | DNA "Avatar" studio re-scoped as a staging "Being Studio" |
| 27 | Create (Post Studio) | MATCH | — |
| 28 | Beams | MINOR DEVIATION | Fake kin removed; no Remix |
| 29 | Beams create | MATCH | — |
| 30 | Sound | MATCH | — |
| 31 | Spaces | **MAJOR DEVIATION** (intended) | Fake live rooms replaced by "coming soon" |
| 32 | Games | MATCH | — |
| 33 | Karma | MINOR DEVIATION | "Learning" row dropped |
| 34 | Shop | **MAJOR DEVIATION** | Different catalog taxonomy and tile design |
| 35 | Creators | MINOR DEVIATION | Honest copy; ranked by followers |
| 36 | Creator Studio | MINOR DEVIATION | Real analytics; programs "Not available yet" |
| 37 | Invite | MATCH | — |
| 38 | Membership | MINOR DEVIATION | Waitlist state (intended) |
| 39 | Dating (Soul Match) | MINOR DEVIATION | Super like, Boost, Safety center, Moments and Circles removed |
| 40 | Ali | MINOR DEVIATION | Not connected (intended); wrong Ali mark |
| 41 | Ads | MINOR DEVIATION | Private beta (intended) |
| 42 | Safety | MINOR DEVIATION | Server moderation copy (intended) |
| 43 | More | MATCH | — |
| 44 | Species (Lineage library) | **MAJOR DEVIATION** (intended) | Admin upload tool became a read-only library |
| 45 | History | MATCH | — |
| 46 | Follow | MINOR DEVIATION | Who to follow / Requests tabs |
| 47 | Calls | **MAJOR DEVIATION** (intended) | "Coming soon" |
| 48 | 404 | **MAJOR DEVIATION (bug)** | Blank black page with no shell |
| 49 | Auth | MINOR DEVIATION | OAuth removed (intended); Forgot password added |

**Counts:**

| Verdict | Screens |
|---|---|
| MATCH | 9 |
| MINOR DEVIATION | 30 |
| MAJOR DEVIATION | 8 |
| MISSING | 2 |
| **Total** | **49** |

Of the 8 major deviations:
- 4 are intended: avatar photo tab, Spaces, Species and Calls.
- 2 are mixed (some changes intended, some not): Studio and Explore.
- 2 are **unintended**: the 404 bug and the Shop restyle.

### Global checks

**Black / White theme**
- Checked on feed, profile (other) and communities, at 1440 and 390 (`light-*-{proto,app}-*.png`).
- Tokens are identical: `#f5f2ea` background, `#fbf9f3` surface and `#5a6e00` ink.
- The rail and auth toggles match. The drawer gains a toggle, which is an improvement.
- One improvement: the profile avatar ring uses `border-ab-bg`. The prototype hard-codes `border-black`, which shows as a black ring in White.
- **Verdict: MATCH.**

**No horizontal scroll at 390**
- `scrollWidth` was measured on all 47 app routes and overlays at 390: **0 overflow**.
- The prototype itself overflows on `/explore` at 390 (426 > 390). The app fixed this.
- One related note: the Explore tab bar at 390 scrolls horizontally inside itself ("Communities" is cut off) with no fade cue. See P3.

**Console**
- No page errors on any app screen in the final run.
- The only console error was the expected 404 resource on the 404 route.

---

## Per-screen findings

### 1–6. Shell (`src/components/shell/AppShell.tsx`, `nav.ts`, `NotificationsDropdown.tsx`)

**Nav rail (1440): MINOR DEVIATION**

These match: item order, labels and icons (NAV_V2), 19px labels, bold label and 2.5 stroke when active, the `ab-grad` Post button, the theme segment and the profile chip.

| Deviation | Class | Priority |
|---|---|---|
| Rail icons are 26px. The prototype renders them at 24px (see the quirk above), so every row is 2px taller (52 vs 50) and the Post button and theme toggle sit about 28px lower. | UNINTENDED | P3 |
| At xl the design shows the Feather icon **and** "Post" (the quirk keeps the `xl:hidden` icon visible). The app shows "Post" only. | UNINTENDED | P3 |
| Notifications gets an unread badge in the rail. The prototype only badges Chat. | INTENDED improvement | — |
| The profile chip opens a menu (View profile / Settings / Log out). The `MoreHorizontal` in the prototype was dead. | INTENDED improvement | — |

**Mobile header + drawer (390): MINOR DEVIATION** (`pairs/pair-shell-drawer-390.png`)

- The header (avatar, logo, bell with badge) matches.
- The drawer adds the display name and @handle, a Black/White toggle and "Log out" above Settings. These are useful, but they are not in the design. INTENDED, no fix needed.

**Bottom tabs + compose FAB: MINOR DEVIATION**

| Deviation | Class | Priority |
|---|---|---|
| Tab icons render at 26px. The prototype renders them at 20px, so the app's bar looks heavier. Use `h-5 w-5`, or `size={20}` on `NavIcon` in the tab bar. | UNINTENDED | P3 |
| The FAB has `aria-label="Post"` (design: "New post") and a different shadow (`0 8px 24px` vs `0 4px 14px rgba(0,0,0,.5)`). | UNINTENDED | P3 |
| The FAB is also hidden on `/beams`, `/create` and `/studio`. | INTENDED (commit 8534224) | — |

**Desktop FAB stack: MISSING** (P1, UNINTENDED)

- The design (M:2745-2748) shows two 48px circles on every non-feed route at md+, and on the feed at md→lg. Class: `fixed bottom-24 right-4 z-40 flex-col gap-2 md:bottom-6`.
  - **Ali** opens the Ali panel.
  - **Chat** links to `/messages`.
- They are visible in every prototype 1440 screenshot (bottom-right). The app has nothing there.
- Ali is "not connected", so the Ali circle can simply link to `/ali`.
- Fix in `src/components/shell/AppShell.tsx`.

**Notifications dropdown: MINOR DEVIATION**

- Same container, shadow and header ("Notifications" / "Mark all read").
- Rows now have per-type icons and are clickable. In the prototype every row had the same Sparkles icon and rows were dead. INTENDED improvement.

**Splash: MISSING** (P3, UNINTENDED)

- The prototype shows a 1.75s splash on first feed load: `#030405`, the logo, "Alienbook" and "RAISE YOUR FREQUENCY" (M:2836).
- The app has the keyframes (`ab-splash` in `src/app/globals.css`) but no component. It is optional polish.

### 7. Feed (`src/features/feed/FeedView.tsx`, `RightRail.tsx`, `BurstRail.tsx`, `TopicsRow.tsx`): MINOR DEVIATION

These match:
- the column structure (88/275 rail, fluid center with `md:border-x`, 340/380 right rail only on the feed);
- the sticky For you / Following tabs with the lime 56px underline;
- the sort pill and menu (now persisted, an improvement);
- the Topics row;
- the empty and loading states (skeleton instead of spinner, which is acceptable).

**Center column:**

| Deviation | Class | Priority |
|---|---|---|
| **The inline composer hides its toolbar and the Post pill until focus.** In the design only the audience pill depends on `c.expanded`; the toolbar row and Post are always visible (M:948-1019). The collapsed app composer is a bare line of placeholder text. | UNINTENDED | P2 |
| **"Beings tuned to your frequency" carousel missing.** The design inserts it before item 4: 168px cards, 68px avatar, reason line, Follow. Real data exists (`suggestBeings`). | UNINTENDED | P1 |
| **Nudge card** (prompt plus Post/Photo/Beam, at index 2 and 14) and **"why" labels** ("Rising fast right now", "Because you like #x") are missing. | UNINTENDED | P2 |
| In-feed ads are missing. | INTENDED (ads are in private beta; `/ads` says nothing is served) | — |
| Stories: the rail shows only real Bursts ("Your burst" instead of "Your story"). Others' "stories" (repackaged posts) are gone. | INTENDED | — |
| Stories: the desktop prev/next chevrons (36px circles, M:897-903) are missing. | UNINTENDED | P3 |

**Right rail** (`RightRail.tsx`):

| Deviation | Class | Priority |
|---|---|---|
| **Live now**: the design is a *square* box (`border p-4`, no `rounded-2xl`) with a 15px extrabold title, the ping dot left of the title and an "N online" count. The app uses a 20px title, a rounded box and the dot on the right. The real count ("N here now") replacing the fake ~10.4k is INTENDED; the restyle is not. | Restyle UNINTENDED; count INTENDED | P3 |
| **Your frequency**: the design is a 48px ring, a 13px "Your frequency" label, a 17px level name, the score right-aligned, an `h-1` bar and a "N karma to next" line. The app uses a 20px heading, a 56px ring and the score inline. | UNINTENDED | P3 |
| **Today on Alienbook**: the 20px author avatar in the meta line is missing. | UNINTENDED | P3 |
| **What's happening**: the rank prefix "1 · Trending" is missing. Tag links now carry the query, which fixes a prototype bug. | Prefix UNINTENDED; links INTENDED | P3 |
| **Who to follow**: the ink reason line and verified glyph are missing. "Show more" was added. | UNINTENDED | P3 |
| **Guest card**: "Create account" uses `bg-ab-text text-ab-bg`. The design uses the accent: `bg-ab-accent text-ab-onaccent`. | UNINTENDED | P3 |
| Get verified copy ("coming soon, join the waitlist"). | INTENDED | — |
| Footer adds Terms and links to `/legal/*`. | INTENDED | — |

### 8. Post card (`src/features/posts/TransmissionCard.tsx`): MINOR DEVIATION

These match:
- article padding and hover;
- the 52px-indented context row (Orbit plus tribe);
- the 40px avatar, the 15px header and the 15/20 text with ink links;
- 4:3 media with `rounded-2xl`;
- the action bar (`-ml-2 max-w-[480px]`, 34px hit areas, 18px icons, 13px tabular counts);
- the repost menu (Repost/Quote), the reaction picker glyphs, the 240px share menu and the 300px more menu with the glow shadow.

| Deviation | Class | Priority |
|---|---|---|
| "Trending" badge uses `Flame` in `#ff7a1a`. Design: `TrendingUp` in `var(--ab-accent)`. | UNINTENDED | P3 |
| "Star message" uses `var(--ab-ink)`. Design: `Star` in `#e8c547`. | UNINTENDED | P3 |
| **Reply** opens the compose modal. The design navigates to `/post/:id`. Acceptable, but it differs. | UNINTENDED (interaction) | P3 |
| Micro-interactions missing: the pop scale, particle burst and `vibrate(12)` on Heart/Repeat2/Bookmark, and the big white heart on a media double-click (the app only likes on double-click, with no animation). | UNINTENDED | P3 |
| Added: Demo chip, "· Edited", Burst badge, "Activate this transmission" in the more menu, reposted-by row, link previews, moderation notice. | INTENDED | — |
| The tier glyph and blue check never show. | INTENDED (no client-set premium or verification) | — |
| Deleted posts (seen in Bookmarks) still show the context row with the tribe and the "Star message" badge above "This transmission was deleted by its author". Hide the context row when `post.deleted`. | UNINTENDED | P3 |
| **Demo engagement shown as real numbers.** Demo posts carry stored counters from the daily automation; for example post `23f80ce8…` shows 12,847 resonance while `reactions` has 0 rows for it. Cards show "12K" and the post detail shows "12,847 Resonance" in bold. The author does carry the Demo chip, but CONVENTIONS rule 1 ("If a number is not in the database, don't show a number") is only met on a technicality. Either show counts from real rows, or mark demo counts visually (muted, with a "demo" tooltip). | UNINTENDED (honesty) | P2 |

### 9–10. Create sheet and Composer

**Create sheet: MATCH** (`src/components/shell/CreateSheet.tsx`)

- Same markup and classes: 6 tiles with the same icons, labels and subs; bottom sheet on mobile, centered at md.
- "Photo / Video" now works off-feed, which fixes a prototype bug.

**Composer: MINOR DEVIATION** (`src/features/posts/Composer.tsx`, `ComposeModal.tsx`)

| Deviation | Class | Priority |
|---|---|---|
| Inline: toolbar and Post only appear when `expanded` (line ~217). See Feed. | UNINTENDED | P2 |
| Toolbar is missing **WandSparkles → `/create`** and **Clapperboard → `/beams/create`**. | UNINTENDED | P2 |
| Toolbar is missing **CalendarClock (schedule)** and **MapPin (place)**. Server scheduling does not exist, so hiding schedule is acceptable. Place is plain text and could stay. | Schedule INTENDED; Place UNINTENDED | P3 |
| Audience pill renders **above** the textarea. The design puts it after the textarea and media. | UNINTENDED | P3 |
| Modal: the dead "Drafts" label is gone. | INTENDED | — |
| Modal: gains the audience picker, image preview, Frequency picker and Burst toggle. These fix prototype gaps. | INTENDED | — |

### 11. Post detail (`src/features/thread/PostDetail.tsx`): MINOR DEVIATION

- Same sticky "Post" header with back, and the same main card.
- The app adds an X-style metadata block: full timestamp and counts ("5,891 Transmits · 12,847 Resonance · 2,103 Activations · 2,743 Codex saves").
  - This is acceptable as an addition.
  - **But it amplifies the demo-counter issue** (P2, see the post card).
- The reply bar becomes a full composer with tools. INTENDED.
- Media and repost counts now load. This fixes a prototype bug.

### 12–13. Profile (`src/features/profiles/ProfileView.tsx`): MINOR DEVIATION (own and other)

These match: the 53px BackHeader with name and post count, the 200px banner gradient, the 134px avatar at `-mt-[15%]` with a 4px border, the 20px extrabold name, the chips row, the Following/Followers line, and the tab underline.

| Deviation | Class |
|---|---|
| A **Media** tab is added. **Likes** shows only on your own profile. | INTENDED (privacy; fixes a prototype bug) |
| "Demo being · automated" chip, level chip (5D · Heart Coherence), mission line, location and links, and a "…" menu (copy, mute, block, report). | INTENDED |
| Message button hidden for demo profiles. | INTENDED |
| Follower counts are real (26, not 284K). | INTENDED |
| No blue check. | INTENDED |
| Banner gradient is `aura55 → surf2 → badge33`. The design is `aura40 → #16181c 70%`, which in White renders a dark band (visible in `light-profile-proto`). | INTENDED improvement for the White theme |

### 14. Explore (`src/features/discovery/ExploreView.tsx`, `DiscoverHome.tsx`): MAJOR DEVIATION

| Deviation | Class | Priority |
|---|---|---|
| **The search pill and tabs sit above the hero.** In the design `/explore` opens on the full-bleed Discover hero, and the search block is the one that sits below. The app's tabs are Top / Latest / Beings / Media / Communities, versus browse tabs For you / Trending / Photos / Videos (search tabs: Top / People / Latest). | UNINTENDED (layout order) | P2 |
| Hero kept (H1, gradient words, CTAs, trust chips, marquee). Changes: the orbit uses species avatars around an "ALIENBOOK" core instead of planets; "N beings online now" removed; the stat strip uses words ("Lineages / 3D→12D / Karma") instead of counts; "Start today's practice" (which went to the 404 page) becomes "See your frequency". | INTENDED (no fake numbers; bug fix) | — |
| Removed sections: **New World / collective light** (fake 1.4M counter), **Circles and gatherings** (invented events). | INTENDED | — |
| **Paths for the new world**, **Challenges anyone can start** (local compose prefills), **"Every lineage, as a being"** wall (22 tiles → `/avatar`), the **Channels rail**, **Knowledge rails** and **Featured lessons** are gone. They are static content or local actions, not fabrications. Replaced by real-data sections: What's happening, Beings to follow, What beings are sharing, New communities, Karma is the engine, Your first steps, Every lineage belongs here. | UNINTENDED (loss of fidelity; Academy rails could use the real 12 courses) | P2 |
| The new sections reuse the design's section pattern (eyebrow 13px uppercase ink, H2 30/38px extrabold, `px-5 py-12 sm:px-8`). The design language is respected. | — | — |

### 15. Notifications (`src/features/discovery/NotificationsView.tsx`): MINOR DEVIATION

- Same header, CheckCheck button, row and unread tint.
- Type icons are now correct (resonate shows a pink heart; this fixes the prototype's type mismatch).
- All / Mentions tabs and deep links were added. INTENDED.

### 16. Bookmarks (`src/features/discovery/BookmarksView.tsx`): MINOR DEVIATION

- Header subtitle shows "1 saved transmission" instead of "@founder". INTENDED bug fix.
- "Clear all" in danger red matches.
- Empty state copy matches.
- Tombstone context row: see the post card (P3).

### 17. Messages (`src/features/messaging/MessagesApp.tsx`, `ConversationList.tsx`): MINOR DEVIATION

| Deviation | Class | Priority |
|---|---|---|
| List pane (Chat header, search pill, chips, E2EE note, "Welcome to your inbox" + New chat) matches. | — | — |
| On a device with no key, the right pane shows **"Set up encryption on this device"** instead of "Select a message". A warning card "This device can't read your messages yet" is added to the list. | INTENDED (real E2EE key management) | — |
| The "Groups" filter chip and the group/community chat kinds are removed ("Only one-to-one chats exist", `NewChatDialog.tsx`). This is a scope cut that `00-discovery.md` §4 does not record. | UNINTENDED (undocumented) | P3: document it, or restore the chip once groups exist |

### 18. Settings (`src/features/settings/SettingsHome.tsx`, `ui.tsx`): MINOR DEVIATION

- Section titles (20px extrabold), rows (`gap-4 px-4 py-3`, 20px muted icon) and the red Sign out match.
- Sections added: Account and security, 2FA, Privacy and safety, Mute and block, and others. INTENDED (fills the prototype stub).
- Content is capped at `max-w-[720px]`. At 1440 the rows and chevrons stop mid-column. The design rows span the full column, like every other screen. UNINTENDED, P3.

### 19–20. Communities (`src/features/communities/CommunitiesHome.tsx`, `CommunityPage.tsx`)

**Home: MINOR DEVIATION**

- Header with "Create" pill, Trending/New/Yours tabs, search pill and the 2-column card grid all match.
- Cards match: `h-44` art header with gradient, 48px initial badge, 20px name, description, avatars, "N members · +N this week", Join pill.
- Topic chips row, "Private" and "Owner" chips added. INTENDED.
- "N active now" and fabricated faces removed. INTENDED.
- Generated art replaces the Unsplash photos. INTENDED (no hotlinks).

**Page: MINOR DEVIATION**

- The hero matches: back button, 64px badge, 40px H1, tags, "N members · N posts · by @owner", Join.
- The aside matches: Grow this community, Members, Rules.
- Added: **Posts / Members tabs**, a pinned post, and "Join to post in this community" for non-members. The prototype auto-joined on post. INTENDED (membership-gated posting).

### 21–23. Academy (`src/features/academy/AcademyHome.tsx`, `CoursePage.tsx`, `LessonReader.tsx`)

**Catalog: MINOR DEVIATION**

- These match: header plus stars pill, search, lineage filter pills, Sort, the featured hero, the stats trio, Today's transmission, "Things they didn't teach you", "Start free" and the tag rails.
- The stats are real (12 courses, 55 lessons, lessons completed). INTENDED.
- **Top 10 this week** removed (fake "tuned in" counts). INTENDED.
- **Learning paths** (4 hard-coded paths) removed. Those paths reference courses that are not in the 12-course catalog, so this is partly intended. A paths section built from the real courses would restore the design. P3.

**Course: MINOR DEVIATION**

- For an enrolled learner (`course-bob-app-1440.png`) the page is a near-perfect **MATCH**: hero, "Guided by", Continue / ✓Enrolled / Codex, "1 of 4 complete", tagColor progress bar, Path/Community tabs, numbered rows with a done check.
- **For a free course that has not been started**, the app shows a lock box ("This course is free. Start it to read the lessons…" plus "Start course"), **lock icons on every lesson row**, and lesson URLs render **"This lesson is locked"**.
  - In the design, free courses are open immediately ("Begin path / Enroll / Codex", rows link to the lessons). Only paid courses show the lock box.
  - Showing locks on a course the catalog labels **FREE** contradicts the design.
  - UNINTENDED, P2. Fix in `CoursePage.tsx`: auto-start, or allow reading, when `price === 0`.

**Lesson: MINOR DEVIATION** (compare with `lesson-bob-app-1440.png`)

- These match: sticky header with "Lesson i of n" and the 2px tagColor progress bar, the hero (tag chip, huge "01", 34/42px H1, meta), "In this lesson", and the reader typography.
- The **podcast player card** (Listen, Conversation/Solo, Sound / Studio voice / Music / Follow along, A−/A+, speed 0.85–1.3×) and the hero "Listen" pill are replaced by an "Audio narration coming soon" card with text size only.
  - Conversation mode needs an AI script, and Studio/ElevenLabs need a TTS server. Removing those is INTENDED.
  - The **Solo + Browser voice** engine is `speechSynthesis`, which runs entirely in the browser with no key. Its removal is UNINTENDED (P2).
- The generic appended "Go deeper / Practice / Reflect" sections were dropped (323 → 133 words). INTENDED.

### 24–25. Avatar (`src/features/avatar/AvatarPage.tsx`, `AvatarStudio.tsx`)

**Photo tab: MAJOR DEVIATION** (INTENDED per §4 "DNA portraits")

- The design's default tab is "My photo, transformed": the AvatarStudio photo flow with consent, upload or selfie, lineage and "DNA Morph · on-device".
- The app defaults to "Illustrated character". Its photo tab shows "AI portraits aren't available yet", with the design's 31px empty-state typography and accent CTAs.
- Note: the prototype's default provider (DNA Morph) is **on-device**, using MediaPipe from jsdelivr. The app's copy says the feature "needs a secure image-generation service", which is accurate only for the AI providers. Consider rewording: "on-device transform is not shipped".

**Illustrated tab: MATCH**

- Same NFT card, aura ring, edition and serial chips, "Unique Me" and Body/Expression/… tabs.
- "Lineages" button added.

### 26. Studio (`src/features/creative/BeingStudio.tsx`): MAJOR DEVIATION

- The design's `/studio` is the "Avatar" control panel:
  - Profile photo / Video tabs;
  - Face → Lineage → Create steps;
  - 84px live `dna-morph` lineage tiles;
  - "Add your face to begin";
  - a canvas hero "Become your avatar" with an example morph and the lineage gallery.
- The app re-scopes it as "Being Studio": Photo / Video tabs, Being → Scene → Share, eight `ab-stage` scenes, accent swatches and an on-device export.
- The panel styling is consistent (`rounded-2xl border bg-ab-surf`, step pills, accent footer).
- The reason given is that the AI DNA rewrite is not deployed (INTENDED per §4). The on-device lineage morph and the "Become your avatar" canvas hero were not ported (UNINTENDED, P3).

### 27, 29. Create and Beams create: MATCH

- `/create` (`PostStudio.tsx`): same dashed dropzone, copy and buttons. "Up to 4 per post · photos 10 MB, video 50 MB" replaces "Up to 10". INTENDED (server limits).
- `/beams/create` (`BeamStudio.tsx`): same header, step bar, Upload/Record, template search, chips and 9:16 template cards. Copy differs slightly.

### 28. Beams (`src/features/creative/BeamsFeed.tsx`): MINOR DEVIATION

- Same black full-height snap feed, For you / Following pills (white active), mute and Create, 44px rail buttons and caption block.
- Only real video beams are shown (2 in the local DB). The fake "kin" beams with fake likes are removed. INTENDED.
- **Remix** (→ `/beams/create`) is missing from the action rail. Repost was added. UNINTENDED, P3.

### 30. Sound (`SoundHealing.tsx`): MATCH

Same hero, Play pill, "Today's frequency" and the mood tiles grid.

### 31. Spaces (`Spaces.tsx`): MAJOR DEVIATION (INTENDED)

- The header, "Host your own Space" card and the Go live / Record / Schedule row are kept, but disabled.
- The fake live rooms (invented hosts and listener counts) are replaced by "Spaces are coming soon" with an icon, honest copy and CTAs to Sound Healing and Beams.
- Record and Schedule were local-only in the prototype. Disabling them is a choice; it is consistent with §4.

### 32. Games (`src/features/extras/games/GamesScreen.tsx`): MATCH

- Same tabs, arena hero, pillars, featured-game CTA, live preview, "All 59 games", search, category chips and the numbered card grid.
- Small differences: "DEMO" instead of "LIVE" on the preview chip, category chips instead of "Up to +10 karma" on cards, and the featured game rotates daily.

### 33. Karma (`src/features/discovery/KarmaView.tsx`): MINOR DEVIATION

- Same ring hero, karma bar, 4-stat grid, Karmic current, ladder and "How karma flows".
- The **"Learning"** row (lessons ×15 · practices ×5) is dropped from Karmic current. If lesson completions count server-side (`lesson_progress`), show them. P3.

### 34. Shop (`src/features/extras/shop/ShopScreen.tsx`): MAJOR DEVIATION

| Deviation | Class | Priority |
|---|---|---|
| Category taxonomy changed: Ships/Mechs/Furniture/Backdrops/FX/Frames ("for your space"). Design: Accessories/Frames/Effects/Badges/Species/Pets/Artifacts/Auras/Backdrops ("cosmic accessories, frames, auras and more"). | Product change, not in §4 | P2: confirm or align |
| Card tile: radial rarity tint. Design: an `h-24` two-color item gradient with a 48px emoji. | UNINTENDED | P2 |
| CTA: an outlined "🔒 N more" chip when unaffordable. Design: an accent "Acquire" pill. | Partly INTENDED (honest affordability) | — |
| Shop / Inventory tabs and "Get more Starseeds" link added. | INTENDED (real inventory and ledger) | — |
| Membership card "Wanderer · Free" with "Plans" instead of "Upgrade". | INTENDED | — |

### 35–37. Creators, Creator Studio, Invite

**Creators (`CreatorsDirectory.tsx`): MINOR DEVIATION**

- Same hero and 3 path cards.
- "Find your beings", "Program coming soon" and "Studio →" replace the fake reward and tier claims. INTENDED.
- Top creators are ranked by followers, with species chips and a "Real beings only" toggle. INTENDED.

**Creator Studio (`CreatorStudio.tsx`): MINOR DEVIATION**

- The 8 tool tiles match.
- "Your activity" shows real analytics (views, reactions, replies, followers and charts) instead of session-only zeros. INTENDED.
- Programs are "Not available yet". INTENDED.

**Invite (`InviteScreen.tsx`): MATCH**

The reward copy is honest ("Invite a Starseed: +75 ✦ each week"). INTENDED.

### 38. Membership (`MembershipScreen.tsx`): MINOR DEVIATION (INTENDED)

- Same hero, preview cards, Monthly/Annual toggle, 3 plan cards ("Most popular" glow), compare table and FAQ accordion.
- Added: a "Plans aren't on sale yet" banner, "Coming soon" chips, waitlist CTAs and "Preview only. Your profile does not show a check." The design language is respected.

### 39. Dating / Soul Match (`src/features/extras/dating/SoulMatch.tsx`): MINOR DEVIATION

- The prototype captured the setup form; the app captured the deck (alice already has a profile).
- Header, deck column (`max-w-[460px]`), card (aura avatar, name and age, species, city, chips, prompt) and the sticky action row all match the design spec.

| Deviation | Class | Priority |
|---|---|---|
| Tabs reduced from 6 to 4. **Moments** (leaked into the public feed) and **Circles** (synthetic 10k population) removed. | INTENDED | — |
| Header Crown (plans) and Zap (Boost) pills removed. | INTENDED (payments) | — |
| **ShieldCheck Safety center** (trusted contact, date check-ins) removed. | UNINTENDED (local safety feature) | P3 |
| **Super like** (blue star; free 1/day in the design) removed from the action row. | UNINTENDED | P3 |

### 40. Ali (`src/features/extras/ali/AliScreen.tsx`): MINOR DEVIATION

- An "Ali is not connected yet" card, a disabled input and the chips replace the live assistant. History, Private and New chat are removed. INTENDED (§4).
- **The hero uses `AliMark` (the white alien face).** The design uses the lime `<ab-ali>` glyph (52px), which is the same glyph as the nav (`AliGlyph`). The "Meet Ali" card and the Creator Studio "Ali" tile have the same mismatch. UNINTENDED, P3.

### 41–42. Ads and Safety

**Ads (`AdsManager.tsx`): MINOR DEVIATION** (INTENDED)

- Same header, "New campaign" and Overview/Campaigns/Create tabs.
- Private-beta banner added. "In review" replaces "Active". "Nothing billed" replaces the fake spend.
- Goal cards are laid out 2×2 instead of 3+1.

**Safety: MINOR DEVIATION** (INTENDED)

- The rules grid and numbered steps match.
- The steps describe server moderation, and a "Read the full Community Guidelines" link is added.
- The admin moderation panel moved to `/admin`.

### 43–47. More, Species, History, Follow, Calls

**More (`MoreView.tsx`): MATCH**

The same 17 links in the same order, plus legal links.

**Species (`src/features/avatar/SpeciesLibrary.tsx`): MAJOR DEVIATION** (INTENDED, security)

- The design's per-user upload tool for lineage reference portraits was an admin/CMS function exposed to everyone.
- The app turns it into a read-only library: species art, traits, member counts and "Design" links.
- The grid style (`gap-px` on a `bg-ab-line` gutter, colored dot and name, DNA code chip) is kept.

**History: MATCH**

A "Saved on this device only" notice was added.

**Follow (`FollowView.tsx`): MINOR DEVIATION**

Who to follow / Requests tabs, Demo chips and bios were added.

**Calls (`src/features/messaging/CallsScreen.tsx`): MAJOR DEVIATION** (INTENDED)

- "Voice and video calls are coming soon" with "Open Chat" replaces Recent and "Start a call".
- The dev tip shown to users ("open a second tab…") is gone, which is good.

### 48. 404: MAJOR DEVIATION, **bug** (P1)

The app's `/this-does-not-exist` renders a **completely black page** at 1440 and 390.

- There is no shell (no nav rail, no bottom tabs) and no visible text.
- The server does send the content: the HTML contains "This page doesn't exist", and `404-app-1440-bg-hidden.png` shows it once the background layer is hidden.

Cause:
- `src/app/layout.tsx` renders `<div aria-hidden className="pointer-events-none fixed inset-0 z-0 bg-ab-bg" />`.
- The root `src/app/not-found.tsx` renders a **non-positioned** `<main>` outside `AppShell` (which provides `relative z-10`).
- The fixed z-0 layer therefore paints over it.

Also:
- Unmatched URLs use the root `not-found.tsx`, not `src/app/(app)/not-found.tsx`, so the 404 never gets the shell. The design renders 404 inside the shell (M:2460-2468).
- `src/app/error.tsx` has the same non-positioned `<main>`. Any uncaught render error would also show a blank page. This was inferred from the code and not reproduced.

Not-found states inside the shell work: "This post is unavailable" and "Community not found".

### 49. Auth (`src/features/auth/AuthScreen.tsx`): MINOR DEVIATION

- Same centered 400px layout, 44px logo, 40px "Welcome back", inputs, accent "Sign in", "Email me a sign-in link", Neural Link button and the fixed Black/White toggle.
- Google and X buttons removed (not wired; dead in the prototype). INTENDED.
- "Forgot password?" and "New to Alienbook? Create an account" added. INTENDED.
- The subtitle copy differs ("Sign in to continue your transmission." vs "Sign in to see what your people are sharing."). P3.

---

## Components from the ZIP that are missing entirely

| Component | Design ref | Status |
|---|---|---|
| Desktop FAB stack (Ali + Chat circles) | M:2745-2748 | Missing (P1) |
| Feed "Beings tuned to your frequency" carousel | S:5728, M:1025 | Missing (P1) |
| Feed nudge card ("prompt + Post/Photo/Beam") | M:1026-1028 | Missing (P2) |
| Feed "why" label above posts | M:1046 | Missing (P2) |
| Composer toolbar: Editor, Beam, Place | M:1004-1010 | Missing (P2/P3) |
| Lesson podcast player (Solo + browser voice) | M:2271-2323 | Replaced by "coming soon" (P2) |
| Explore Discover static sections: Paths, Challenges, Lineage wall, Channels rail, Knowledge rails, Featured lessons | M:707-891 | Missing (P2) |
| Academy "Learning paths" | M:2173-2219 | Missing (P3) |
| Share sheet (recent DM peers, "Post to my feed") | M:2788-2797 | Partly: a search-only "Send to a friend" dialog (P3) |
| Story rail desktop chevrons | M:898-899 | Missing (P3) |
| Micro-interactions (pop/burst/vibrate, double-click big heart) | S:3093-3107 | Missing (P3) |
| Splash screen | M:2836 | Missing (P3) |
| Beams "Remix" action | M:1455-1490 | Missing (P3) |
| Soul Match Super like and Safety center | M:1635-1827 | Missing (P3) |
| Intentionally not built (OK) | — | Ali floating panel and guest modal, calls overlay, Spaces rooms, fake kin beams, in-feed ads, Circles and collective light, Top 10, Boost/Plans, PublicHome, Guest gate |

## Dead buttons and links noticed in the app

1. **404 route** renders blank (see #48).
2. **Course lesson rows on a free, not-yet-started course** link back to the course and show locks. The `/channels/<id>/<lesson>` URL says "This lesson is locked" even though the catalog labels the course FREE.
3. **Spaces "Start a Space" / Go live / Record / Schedule** are rendered disabled. INTENDED, and correctly styled as disabled.
4. No other dead controls were found in the screens reviewed. The prototype's dead items (Drafts, Pin toast, Text only, the `#new-world` link, the `@founder` subtitle, trending links without the tag, the Profile "Message" going to the inbox) are all fixed or removed in the app.

---

## Prioritized fix list

### P1: visible bug or missing component

1. **Make the 404 visible and put it in the shell.**
   - Files: `src/app/not-found.tsx` and `src/app/layout.tsx`.
   - Add `relative z-10` to the `<main>`. Better: add a catch-all `src/app/(app)/[...missing]/page.tsx` that calls `notFound()`, so `(app)/not-found.tsx` renders inside `AppShell` as in the design.
2. **Global error page is invisible.**
   - File: `src/app/error.tsx`.
   - Add `relative z-10` to the `<main>`, matching the auth screen's main.
3. **Add the desktop FAB stack.**
   - File: `src/components/shell/AppShell.tsx`.
   - Add two 48px circles (`border border-ab-line bg-ab-bg shadow-[0_6px_24px_rgba(0,0,0,0.35)]`) in `fixed bottom-24 right-4 z-40 hidden flex-col gap-2 md:bottom-6 md:flex` (plus `lg:hidden` on `/feed`, hidden on `/messages`). Ali links to `/ali`; Chat links to `/messages`.
4. **Add the "Beings tuned to your frequency" carousel.**
   - File: `src/features/feed/FeedView.tsx`.
   - Insert it before the 4th card on For you, using `suggestBeings(10)`: 168px `rounded-2xl border bg-ab-surf p-4` cards, 68px avatar, reason line, Follow.

### P2: noticeable deviation

5. **Inline composer toolbar.**
   - File: `src/features/posts/Composer.tsx`.
   - Render the toolbar and Post pill always for `variant="inline"`. Keep only the audience pill behind `expanded`, and place it after the textarea and media.
6. **Composer tools.**
   - File: `src/features/posts/Composer.tsx`.
   - Add WandSparkles (→ `/create`) and Clapperboard (→ `/beams/create`) buttons in `text-ab-ink` with 36px hit areas. Optionally add MapPin (place).
7. **Free courses must not look locked.**
   - File: `src/features/academy/CoursePage.tsx`, plus the lesson gate in `LessonReader.tsx`.
   - When `price === 0`, show "Begin path / Enroll / Codex" and open lesson rows (auto-start progress on first lesson open). Remove the lock icons.
8. **Restore the lesson player for Solo + Browser voice.**
   - File: `src/features/academy/LessonReader.tsx`.
   - Use the design player card. Keep Conversation, Studio voice and Music disabled with an "unavailable" hint.
9. **Explore order and content.**
   - Files: `src/features/discovery/ExploreView.tsx`, `DiscoverHome.tsx`.
   - Open on the Discover hero; move search and tabs below it as in the design.
   - Restore the static-content sections (Paths, Lineage wall → `/avatar`, Academy rail and Featured lessons from the real catalog, Challenges as compose prefills).
10. **Feed nudge card and "why" labels.**
    - File: `src/features/feed/FeedView.tsx`.
    - Add the nudge at index 2 and 14 for signed-in users. Show "why" labels when the ranking RPC can return a reason.
11. **Shop card design.**
    - File: `src/features/extras/shop/ShopScreen.tsx`.
    - Use the design's `h-24` item-gradient tile and the accent "Acquire" pill, with a disabled style when unaffordable. Confirm the category taxonomy change with design, or align it.
12. **Demo engagement counts.**
    - Files: `src/features/posts/TransmissionCard.tsx`, `src/features/thread/PostDetail.tsx`.
    - Do not present automation-set counters (e.g. 12,847 resonance with 0 real rows) as real. Show real reaction counts, or visibly mark demo counts.

### P3: polish

13. **Badge colors.** `TransmissionCard.tsx`: Trending → `TrendingUp` + `var(--ab-accent)`; Star message → `#e8c547`.
14. **Deleted posts.** `TransmissionCard.tsx`: hide the context row and badges when `post.deleted`.
15. **Reply action.** `TransmissionCard.tsx`: navigate to `/post/:id` as in the design, or document the modal choice.
16. **Micro-interactions.** `TransmissionCard.tsx`: add the pop and burst on Heart, Repeat2 and Bookmark, and the big-heart animation on media double-click (respect `prefers-reduced-motion`).
17. **Right rail.** `RightRail.tsx`:
    - "Live now" as a square box with a 15px title and the ping on the left;
    - "Your frequency" layout per M:2490-2500;
    - 20px avatar in "Today on Alienbook";
    - rank prefix in "What's happening";
    - ink reason line in "Who to follow";
    - accent "Create account" for guests.
18. **Tab and rail icon sizes.** `AppShell.tsx`: bottom-tab icons at 20px and rail icons at 24px, matching the rendered prototype. Show the Feather icon next to "Post" at xl.
19. **Mobile FAB.** `AppShell.tsx`: `aria-label="New post"` and `shadow-[0_4px_14px_rgba(0,0,0,0.5)]`.
20. **Story rail chevrons.** `BurstRail.tsx`: add the 36px desktop prev/next chevrons.
21. **Ali mark.** `AliScreen.tsx` (hero and Meet Ali card) and `CreatorStudio.tsx` (Ali tile): use `AliGlyph` (the lime `<ab-ali>`) instead of `AliMark`.
22. **Settings width.** `src/features/settings/ui.tsx` and `SettingsHome.tsx`: drop `max-w-[720px]` so rows span the column like the design.
23. **Explore tab bar at 390.** `src/features/discovery/ui.tsx` (`TabBar`): add the `ab-fade-x` edge fade, or shorten the labels.
24. **Beams Remix.** `BeamsFeed.tsx`: add the Remix rail button (→ `/beams/create`).
25. **Soul Match.** `SoulMatch.tsx`: restore Super like (1/day) and the local Safety center sheet.
26. **Karma.** `KarmaView.tsx`: restore the "Learning" row if lesson karma is counted server-side.
27. **Academy paths.** `AcademyHome.tsx`: a "Learning paths" section from the real courses.
28. **Studio.** `BeingStudio.tsx`: consider porting the "Become your avatar" canvas hero and lineage gallery visuals.
29. **Splash.** Optional first-load splash (`#030405`, logo, "RAISE YOUR FREQUENCY") using the existing `ab-splash` keyframes.
30. **Scope cuts to record.** Add to `docs/00-discovery.md` §4: Messages Groups/Community chats, Shop catalog change, Explore section removals.
