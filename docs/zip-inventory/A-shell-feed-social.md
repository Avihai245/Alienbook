# Inventory A: Shell, Feed and Social screens

Source: `zip/alienboook/project/Alienbook v2.dc.html` (read-only, untrusted extract). Supporting files: `ab-runtime.js` (AB data layer), `ab-localdb.js` (fake Supabase), `ab-theme.css` (tokens), `ab-safety.js`, `ab-e2ee.js`, `ab-newworld.js` (karma), `TransmissionCardV2.dc.html` (post card).

Slice: markup lines 1–1578, plus shell overlays and the right rail at 2460–2932. Script logic is at 2933–5897.

## Legend

| Tag | Meaning |
|---|---|
| **REAL-DATA** | Reads or writes the DB layer (`AB.supabase` = `ABLocal.createClient()`: IndexedDB tables, Supabase-shaped API) or its storage bucket |
| **LOCAL-ONLY** | Only touches `localStorage`, `sessionStorage` or React state. Lost on another device, and invisible to other users |
| **MOCK** | Fabricated or hard-coded data, fake counts, or a toast that pretends an action happened |
| **DEAD** | No handler, unreachable, or hidden by a hard-coded flag |

"REAL+LOCAL" means the code writes the DB and also mirrors the value in localStorage.

Line refs: `M:` is markup (HTML template). `S:` is script (the `Component` class).

---

## 0. Global

### 0.1 Routing

- Hash router. `readPath()` reads `location.hash` (S:3089). Legacy redirects: `/oracle → /ali` and `/onboarding → /avatar`. `hashchange` resets `menu`, `notifOpen` and `drawer`, scrolls to the top and calls `loadRoute()` (S:3134-3135).
- Route key: `r0 = seg[0] || "feed"` (S:5464). `/` and `/feed` both render the feed (`isFeed`, S:5829).
- `noShell` routes are `/auth*`, `/onboarding*` and `/oracle*` (S:5640). `useShell = !noShell && !isAuth`.
- `built` whitelist (S:5732). Any route not on it renders the 404 block `isOther` (M:2460-2468: "This page doesn't exist" plus a Search CTA).
- `document.title` map: Feed, Explore, Channels, Messages and Profile get `"<X> | Alienbook"`. Auth gets "Tune In — Alienbook". Everything else gets "Alienbook — The Social Network for Star People" (S:5641-5643).
- **Bug:** the Discover hero's "Start today's practice" link is `href="#new-world"`. Under hash routing that sets the path to `new-world`, which renders the 404 page.
- `isPublicHome = false` is hard-coded (S:5638). Guests get the normal timeline. The whole PublicHome block is **DEAD**.
- `isChannels: false` is hard-coded (S:5827). The `/channels` list block at M:1193-1221 is **DEAD**. `/channels` actually renders the Academy (M:2173+, another slice).
- `isWizardLegacy: false` (S:5823). M:341-416 is **DEAD**.

### 0.2 Constants (S:2934-3000)

| Name | Value / use |
|---|---|
| `NAV_V2` (S:2934-2949) | 14 items: Feed `/feed` (Home, exact), Explore (Search), Notifications (Bell), Chat `/messages` (MessageCircle), Ali `/ali` (custom `ab-ali` icon), Alienbook `/channels` (GraduationCap), Communities (Users), Beams (Clapperboard), Avatar `/avatar` (ScanFace), Sound Healing `/sound` (Headphones), Creator Studio `/creator` (Rocket), Premium `/membership` (BadgeCheck), Profile (User), More `/more` (CircleEllipsis) |
| `TABS`, mobile bottom nav (S:2962-2968) | Feed (Home), Search `/explore`, Ask Ali `/ali` (center, Ali logo), Alienbook `/channels` (RadioTower), Messages (MessageCircle) |
| `NAV`, `SORTS`, `STK` | Legacy and unused |
| `SORTS_V2` (S:2969) | `foryou` "Best" Sparkles (default), `hot` Flame, `new` Clock, `rising` TrendingUp, `top` Trophy |
| `AUDIENCES` (S:2977) | `public` (Globe), `channel` "Your tribe's channel" (RadioTower), `followers` (Users) |
| `MAX = 2200` | Post character limit. Verified users and premium `pro`/`gold` can type up to 4000 (S:5692), but the counter still uses MAX and shows negative numbers |
| `PAGE_SIZE = 12` | Client-side "visible" increment for infinite scroll |
| `FREE_LIMIT = 18` | Guest preview size. Used only by `publicPosts`, which is DEAD, so **no guest limit is enforced in v2** |
| `KARMIC_KEY` | `alienbook_karmic_onboarded`. The banner state is computed (`showBanner`) but never rendered (DEAD) |
| `FEATURES`, `STARS` | Used only by the dead PublicHome |
| Ranking fns (S:2993-2997) | `hoursOf(time)` parses a relative string such as "5m", "2h" or "3d". `karma = likes - dissonances`. `hotScore`, `risingScore` (48h window, `^1.5` decay) and `topScore` (168h window) |
| `EMO` (S:3000) | Emoji categories for the chat picker |

### 0.3 Theme (Black / White "feed theme")

- `html[data-theme="dark"|"light"]` is set at boot from `localStorage.alienbook_theme` (default `dark`) in `ab-runtime.js:22`. `setTheme(t)` is at S:4023. **LOCAL-ONLY**.
- Toggle UI: NavRail bottom group (M:244-247) and a fixed top-right toggle on `/auth` (M:140-143). Labels are "Black" (Moon icon) and "White" (Sun icon), with `aria-pressed`.
  - Rail segment class: `flex h-9 w-9 items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors xl:w-auto xl:flex-1 ${on ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}` (S:4280).
  - Auth segment class: `flex h-9 flex-1 … px-3 …` (S:4281).
- Tokens (`ab-theme.css:2-15`):

| Token | Dark | Light |
|---|---|---|
| `--ab-bg` | `#000000` | `#f5f2ea` |
| `--ab-surf` / `--ab-surf2` | `#0f0f10` / `#1c1c1e` | `#fbf9f3` / `#ece7da` |
| `--ab-line` / `--ab-line2` | `#262628` / `#3a3a3d` | `#e6e0d2` / `#d6cfbd` |
| `--ab-text` / `text2` / `muted` | `#f5f5f5` / `#c7c7cc` / `#a1a1a8` | `#27243a` / `#4a4660` / `#67637d` |
| `--ab-accent` (lime) / hover / press | `#d3f82b` / `#c2e620` / `#b0d214` | `#d3f82b` / `#c6ec1f` / `#b6dc14` |
| `--ab-ink` (accent-as-text) | `#d3f82b` | `#5a6e00` |
| `--ab-onaccent` | `#04110e` | `#1a2300` |
| `--ab-danger` | `#ff4d5e` | `#c4162b` |
| `--ab-r` / `--ab-rb` | 14px / 9999px | same |
| `--ab-grad` | `linear-gradient(45deg,#d3f82b,#7ee081 55%,#2dd4bf)` | `…#d3f82b,#f0d98a 55%,#cdbff5` |

- Global overrides in `ab-theme.css`:
  - Every `rounded-md/lg/xl/2xl/3xl/[24px]/[28px]` is forced to 14px.
  - `rounded-full` buttons and links that have `px-` are forced to pills.
  - `.font-extrabold` is mapped to weight 700.
  - The final font stack is the system stack (`-apple-system, … Roboto, Helvetica`). Figtree, Saira and IBM Plex Mono are loaded, but only Saira and Mono survive, in the splash and `.ab-x`.
  - On mobile (`max-width:767px`), `main` loses its side borders, `article` padding becomes 12px, and inputs are 16px.
- Accent colors in use: verified blue `#1d9bf0`, like pink `#f91880`, repost green `#00ba7c`, gold `#FFD700`.
- Settings reads an `oled` class (S:5602) but nothing sets it (DEAD).

### 0.4 Shell layout (M:216-331, 2470-2631)

```
<ab-space fixed inset-0 z-0>  (decorative canvas bg)
div.relative.z-10.min-h-screen.pb-16.md:pb-0
 └ div.mx-auto.flex.w-full.{shellCls="max-w-none"}.justify-center
    ├ aside NavRail: "hidden shrink-0 md:block md:w-[88px] xl:w-[275px]"
    │   nav: "ab-noscroll sticky top-0 flex h-screen flex-col overflow-y-auto overflow-x-hidden px-2 py-1 xl:pr-6"
    └ div.{colCls="flex w-full min-w-0 flex-1 flex-col"}
        ├ header (mobile only) "sticky top-0 z-30 flex h-[53px] items-center border-b border-ab-line bg-ab-bg/80 px-4 backdrop-blur-xl md:hidden"
        ├ drawer / notif dropdown overlays
        └ div "min-w-0 flex-1 animate-rise"
            ├ full-bleed routes: /studio, /creator, /sound, /spaces, /avatar wizard, Explore-Discover
            └ div.{gridCls="w-full" | "hidden" on /studio}
               └ div "flex gap-6"
                  ├ div.{centerCls="w-full min-w-0 flex-1"}  → <main> per route
                  └ aside.{railCls}  (right rail)
```

- `railCls` is `hidden w-[340px] shrink-0 lg:block 2xl:w-[380px] lg:pr-5` on `/` and `/feed` only, and `hidden` on every other route (S:5823). The search box and the desktop notifications bell live in the rail, so on desktop **they only exist on the feed**.
- The center column has **no max-width** (`max-w-none`). Each route's `<main>` is `min-h-screen border-ab-line md:border-x`. The post card caps its content at `max-w-[720px]`.
- Mobile clears the fixed bottom nav with `pb-16`. Sticky page headers use `top-[53px] md:top-0` to sit under the mobile header.

### 0.5 Toasts, splash, gestures, keyboard

- **Toasts** (`toast(text, desc)`, S:3274-3278): keeps the last 3 and auto-dismisses each after 3.5s. Container (M:2922-2930): `pointer-events-none fixed inset-x-0 bottom-20 z-[100] flex flex-col items-center gap-2 px-4 md:bottom-6`. Item: `animate-rise max-w-[420px] rounded-md bg-ab-accent px-4 py-3 text-ab-onaccent shadow-[0_8px_24px_rgba(0,0,0,0.5)]`, title 15px semibold, description 13px at `/70`. There is no variant for error versus success.
- **Splash** (M:2836): full-screen `#030405` with the logo, "Alienbook" and "RAISE YOUR FREQUENCY". It shows for 1.75s on the first feed load, and again on `refreshApp()` (S:3110-3112).
- **Refresh**: tapping NavRail "Feed" while on the feed scrolls to the top and calls `refreshApp()`, which shows the splash and re-runs `loadFeed` and `loadPeople`. Touch pull-to-refresh fires when you drag more than 140px at scrollY 0 on the feed (S:3113).
- **Micro-interactions**: a global capture click handler gives Heart, Repeat2, Bookmark and Star icons a pop, a burst and `navigator.vibrate(12)` (S:3093-3104). Double-clicking post media triggers Like with a big heart animation (S:3105-3107).
- **Keyboard**:
  - Story viewer: Esc closes, ←/→ step, Space pauses (S:3059).
  - Enter sends in the composer-adjacent inputs: comments, chat (Shift+Enter is a newline), Ali (Shift+Enter is a newline), reel comments.
  - There are no global shortcuts. The F5/Ctrl-R interceptor is disabled (`&& false`, S:3115).
  - Dating has arrow keys (another slice).
- **Clock**: `forceUpdate` every 20s refreshes relative times. `liveTimer` bumps the fake `live` counter every 2.2s (S:3132).

### 0.6 Realtime and boot (S:3091-3148)

- Presence channel `alienbook:presence` sets `state.online`, which is added to the fake online number.
- `AB.data.subscribeToTransmissions` (runtime S:326):
  - INSERT prepends to `remote` and pushes onto `liveEvents` (max 5) for the "Live now" rail.
  - UPDATE patches `likes` and `dissonances`.
- Notifications have **no realtime**. They load once per login in `afterAuth` (S:3155-3163, limit 30).
- `afterAuth` loads `fetchMyFollowing()` and then `notifications`.

### 0.7 Modals and overlays in this slice

| Overlay | Markup | z | Notes |
|---|---|---|---|
| Neural Link sign-in | M:144-182 | z-50 | `/auth` only |
| Mobile drawer | M:282-302 | z-[60] backdrop, z-[61] panel | `w-[300px] max-w-[85vw]`, full NAV_V2 plus Settings |
| Notifications dropdown | M:304-326 | z-50 | `fixed right-4 top-14 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl … lg:right-6 lg:top-16`, list `max-h-[420px]` |
| Feed sort menu | M:931-944 | z-50 | `absolute right-2 top-11 w-56 rounded-xl` |
| Composer audience menu | M:984-997 | z-[60] | `w-72` |
| Story viewer | M:2573-2616 | z-[90] | Desktop frame `md:h-[min(92vh,860px)] md:aspect-[9/16]` |
| Edit profile | M:2632-2655 | z-50 | `md:max-w-[600px] md:rounded-2xl`. Name ≤50 chars, bio ≤160. Saves via `profiles.update` (REAL-DATA, S:5616-5629) |
| Edit post | M:2656 | z-[60] | `max-w-[540px]`. 2200 limit, safety scan, `transmissions.update({content})` (REAL-DATA, S:5849-5850) |
| Safety notice | M:2657 | z-[70] | Block, review or pause message, with "Read the rules" (goes to `/safety`) and OK |
| Create sheet ("Create") | M:2659-2682 | z-50 | Bottom sheet on mobile, centered at md. `max-w-[520px] rounded-t-3xl md:rounded-3xl` |
| Compose modal | M:2684-2726 | z-50 | See §2.3 |
| Call overlay | M:2728-2742 | z-[90] | WebRTC (see `/calls`) |
| New chat dialog / Chat info drawer | M:2749-2787 | z-50 | See `/messages` |
| Share sheet | M:2788-2797 | — | Send to person (opens DM), copy, repost-to-feed, WhatsApp, X, Telegram. Share count is stored in LS `ab_shares` (MOCK count) |
| Ali guest modal | M:2798-2802 | — | Shown after 3 guest messages |
| Ali floating panel | M:2884-2897 | z-50 | `fixed bottom-6 right-20 h-[560px] max-h-[80vh] w-[380px]` |
| Guest feed gate | M:2900-2919 | z-50 | **DEAD**. Its only trigger, the `gateSentinel` ref, lives in the dead PublicHome |

---

## 1. PublicHome `/` (M:48-136) — DEAD

1. **Purpose:** a logged-out landing page with a free-preview feed capped at `FREE_LIMIT` posts, then a gate. v2 disables it (`isPublicHome = false`, S:5638). `/` renders the feed for everyone.
2. **Layout:**
   - Sticky header: `mx-auto flex max-w-[620px] … px-4 py-2.5` with the logo, the tagline "Connect. Share. Discover." and a "Log in" pill.
   - Feed column: `mx-auto w-full max-w-[600px] border-x border-ab-text/[0.08] bg-ab-surf/60`.
   - Then an "edge of free frequency" CTA, a Features grid (4 cards, `sm:grid-cols-2 lg:grid-cols-4`), a LiveCounter, and a newsletter footer.
3. **Interactive:**

| Element | Tag |
|---|---|
| Newsletter form (`subscribeNews`, S:5862) | MOCK (toast only) |
| Social icons (`href="#/"`) | DEAD |
| `liveCount` "Frequencies connected right now" (starts at 1,428,934 and climbs randomly) | MOCK |

4. **Data:** `publicPosts` comes from feed `all`.
5. **Gaps:** decide whether a marketing landing page exists. If it does, it needs a real guest limit and a gate.

---

## 2. `/auth` (M:139-213; S:3323-3347, 4251-4276, 4284-4295, 5863-5892)

1. **Purpose:** sign in or sign up with email and password, a magic link, "Neural Link" (gimmick plus OTP), OAuth stubs, or browse as a guest. Renders without the shell.
2. **Layout:**
   - Centered `w-full max-w-[400px]`. Logo 44px links to `#/feed`.
   - H1 `text-[40px] font-extrabold leading-[48px] tracking-[-0.03em]`: "Welcome back" or "Join Alienbook".
   - Subtitle 15px muted.
   - Inputs `h-14 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[17px] … focus:border-ab-accent focus:ring-1`.
   - Primary submit `h-11 rounded-full bg-ab-accent text-[15px] font-bold` with a spinner while busy.
   - Error row: CircleAlert icon in `text-ab-danger`.
   - Theme toggle fixed at top-right.
   - The tab classes (`loginTabCls`, `signupTabCls`) are computed but never rendered. Switching modes is a text link.
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Full name (signup) | ≤40 chars | LOCAL state |
| Username (signup) | Strips anything outside `[a-zA-Z0-9_]`, ≤15. Validated as 3–15. Uniqueness checked with `profiles.select("id").eq("handle")` | REAL-DATA |
| Email / Password | Signup requires a password of 6+ characters. Hint "At least 6 characters." | — |
| Show-password eye | Toggles `showPw` | LOCAL |
| Submit login | `auth.signInWithPassword`. Saves `LS alienbook_last_email`. Friendly error for "invalid login". Then toast and go to `/feed` | REAL-DATA |
| Submit signup | `auth.signUp({options.data:{handle,display_name}})`. With no session it shows "Check your email to confirm". Otherwise a welcome toast and go to `/feed` | REAL-DATA |
| "Email me a sign-in link" | `auth.signInWithOtp`. The local DB signs you in instantly (no verification), creating the user if needed | REAL-DATA (local version is insecure) |
| Switch mode link | Toggles login/signup and clears the error | LOCAL |
| "Sign in with Neural Link" BETA | Opens the modal. Fake "scan" for 2.2s. Optionally calls `window.NeuralInterface.authenticate()`. Then "Focus": email plus press-and-hold ring (+2.2% every 40ms, about 1.8s). Then `signInWithOtp`. Then "Link transmitted" | MOCK gimmick wrapping a REAL OTP call |
| Continue with Google / X | `signInWithOAuth`. The local DB always errors, so both show the toast "Google sign-in connects later" (copy bug on the X button) | DEAD in prototype |
| "Browse as a guest" | `AB.auth.isGuest = true`, then go to `/feed` | LOCAL |

4. **Data:** `auth.*` (local Supabase-shaped), `profiles.handle`.
5. **Gaps:**
   - No forgot or reset password flow.
   - No email verification (the local DB auto-confirms).
   - No terms, age or consent checkbox.
   - Handle uniqueness is checked client-side only, so it can race. It needs a DB unique constraint.
   - No rate limiting.
   - OAuth not wired.
   - Neural Link is a placebo. Decide whether to ship it.
   - `ab-localdb.js:825` **auto-signs-in every first-time visitor as `founder@alienbook.app`** (password `alienbook-founder`). That account is verified, premium gold, gets a 2,000,000 star bonus, and is the Safety admin. Remove this.

---

## 3. App shell (M:216-331, 2470-2631, 2684-2747; S:5649-5660, 5823, 5848-5856)

### 3.1 NavRail (desktop, M:221-270)

- Logo button 52×52 (`my-1 flex h-[52px] w-[52px] … xl:w-fit xl:gap-2.5 xl:px-3`). The "Alienbook" wordmark appears at xl, 22px extrabold, with the "A" in `text-ab-ink`.
- Items: `group flex w-fit items-center gap-5 rounded-full p-3 text-[19px] leading-6 tracking-[-0.01em] text-ab-text hover:bg-ab-text/[0.08] xl:pr-6`.
  - Icon 26px. Stroke 2.5 when active, 1.75 otherwise.
  - Label `hidden xl:inline`, bold when active.
  - **There is no active background or color**, only stroke weight and bold text.
- Badge: only Messages, showing the count of unread conversations (`bg-ab-accent … text-[11px]`). `s.convos` loads only when you visit `/messages`, so **the badge stays empty until then**. Notifications has no badge in the rail.
- "Post" button: `mt-4 h-[52px] w-[52px] rounded-full ab-grad … xl:w-[90%]`. Feather icon below xl, "Post" text at xl. Calls `openCompose`: signed-in users get the create sheet, guests go to `/auth`.
- Bottom area: the theme toggle, then a profile chip. Signed in: 40px `AB.MyAvatar`, name and @handle, MoreHorizontal, linking to `#/profile`. Guest: "Guest / Sign in to join", linking to `#/auth`.

| Element | Tag |
|---|---|
| Nav links | LOCAL (routing) |
| Feed re-tap refresh | REAL-DATA (reloads feed) |
| Post | LOCAL (opens sheet) |
| Profile chip MoreHorizontal icon (decorative; no menu) | DEAD |

### 3.2 Mobile header and drawer (M:273-303)

- Header `h-[53px]`:
  - Left: 32px avatar button, opens the drawer.
  - Center: 28px logo.
  - Right: bell with unread badge, toggles the notification dropdown.
- Drawer: profile avatar link, close X, the full NAV_V2 list (`min-h-[50px] gap-4 px-5 text-[17px] font-semibold`), and a footer link to Settings.
- Does not close itself on nav click (relies on the `hashchange` reset).

### 3.3 Notifications dropdown (M:304-325)

- Header "Notifications" plus "Mark all read" (`markAllRead`, S:5853): `notifications.update({read:true}).eq(user_id).eq(read,false)`. **REAL-DATA**.
- Rows: a Sparkles icon (the same for every type), `@handle` and `payload.text`, relative time, and an unread dot.
- **Rows are not clickable** (DEAD). No per-item read, no pagination.
- Empty state: "Nothing to see here — yet."

### 3.4 Bottom nav and FABs

- Bottom nav (M:2619-2628): `fixed inset-x-0 bottom-0 z-40 border-t border-ab-line bg-ab-bg/85 backdrop-blur-xl md:hidden`, inner `mx-auto flex h-[53px] max-w-md`. Icons 26px. Active state is a thicker stroke, or ink color for the Ali logo.
- Mobile compose FAB (M:2629): `fixed bottom-[72px] right-4 z-30 h-14 w-14 rounded-full bg-ab-accent` with a Feather icon, `md:hidden`. Calls `openCompose`.
- Desktop FAB stack (M:2745-2748), class `fabCls`:
  - On the feed: `fixed bottom-24 right-4 z-40 hidden flex-col gap-2 md:bottom-6 md:flex lg:hidden`.
  - On other routes: the same without `lg:hidden`.
  - Hidden on `/messages`.
  - Contains Ali (opens the floating Ali panel) and Chat (links to `/messages`). Both are 48px circles: `border border-ab-line bg-ab-bg shadow-[0_6px_24px_rgba(0,0,0,0.35)]`.

### 3.5 Create sheet (M:2659-2682; S:5848)

- Top row: avatar, "What's happening?", and a "Post" pill. Opens the compose modal with empty text.
- Grid of 6 (`grid-cols-3 gap-2.5`, tiles `rounded-2xl border bg-ab-surf py-4`, 44px icon circles `bg-ab-accent/15`):

| Tile | Action |
|---|---|
| Photo/Video | Compose modal, then clicks the hidden file input after 80ms |
| Beam | `/beams/create` |
| Poll | Compose modal with `showPoll` |
| Editor | `/create` |
| Space | `/spaces` |
| Text | Compose modal |

- All LOCAL (navigation). **Bug:** the file input (`c.fileRef`) exists only inside the feed's inline composer, so Photo/Video **does nothing on routes other than the feed**.

### 3.6 Compose modal (M:2684-2726)

- Overlay `fixed inset-0 z-50 … bg-ab-muted/40 md:pt-[5vh]`. Panel full-screen on mobile, `md:max-w-[600px] md:rounded-2xl`.
- Header `h-[53px]`: X close, and a "Drafts" label (`text-ab-ink`, **DEAD**: a span with no handler, and no drafts feature).
- 40px avatar, textarea `rows=4 text-[20px] leading-7`, the same poll editor as the inline composer, image and poll buttons, counter, Post.
- Missing compared with the inline composer:
  - No audience picker.
  - No emoji, schedule or location tools.
  - **No image preview.** Images attached from Studio, Ali or a card are invisible here.
- Submit calls `submitPost()` (see the feed).

### 3.7 Right rail (M:2470-2563; S:4562-4563, 5739, 5836-5856), shown on the feed only

Container: `sticky top-0 flex flex-col gap-4 pb-6`. Sections are `rounded-2xl border border-ab-line`; section titles are `text-[20px] font-extrabold leading-6`.

| Block | Detail | Tag |
|---|---|---|
| Search form + bell | Pill `h-[42px] rounded-full bg-ab-line px-4 focus-within:border-ab-accent focus-within:bg-ab-bg`. Submit sets `exploreQ`, goes to `/explore` and runs the search | REAL-DATA (search) |
| "New to Alienbook?" (guests) | Create account and Sign in, both link to `#/auth` (the sign-up tab is not pre-selected) | LOCAL |
| Live now | Ping dot. Shows "`{online}` online", where online is `simOnline()` = sine wave around 10,400 + jitter + presence count (**MOCK**). Event list from realtime inserts (**REAL-DATA**), max 5. Empty copy present | MIXED |
| Your frequency | Links to `/karma`. Conic ring (`karmaVM.ringStyle`), dimension (3D…12D), level name, Hz, karma score, progress bar, "N karma to next" | REAL-DATA counts + LOCAL boosts (`alienbook_karma_local`) |
| Get verified (when not premium/verified) | Blue `#1d9bf0` pill linking to `/membership`. Hidden by default because the local DB sets `ab_verified=true` | LOCAL |
| Today on Alienbook | Top 3 posts from the last 24h by likes + 2×reposts, from loaded posts. X dismisses (`LS ab_news_hidden`) | REAL-DATA read / LOCAL dismiss |
| What's happening | Top 6 hashtags counted across loaded posts (`trending`). **Every row links to `#/explore` without the tag.** "Show more" goes to `/explore`. Empty copy present | REAL-DATA (derived) |
| Who to follow | Top 3 from `suggestRank()`: mutuals, follows-you, lineage, topics, verified. Shows a reason line in ink. Follow button `h-8 … bg-ab-text … text-ab-bg` | REAL+LOCAL |
| Footer links | About (`/more`), Frequency Guide (`/karma`), Community rules (`/safety`), Privacy (`/settings`), Advertise (`/ads`). "© 2026 Alienbook" is hard-coded | LOCAL |

**Follow implementation (used everywhere):**
- Pushes the handle into `state.following` and `LS alienbook_following`.
- Calls `AB.data.toggleFollow(id|handle)`, which checks and then inserts or deletes in `follows`.
- `componentDidUpdate` also calls `syncFollowDB(handle, want)` (S:4988).
- These are two concurrent writers that can race. One should be the single source of truth.

---

## 4. Feed `/` and `/feed` (M:895-1058; S:3263-3322, 5661-5728, 5831-5845)

1. **Purpose:** the main timeline. For you / Following tabs, 5 sorts, stories rail, inline composer, and interleaved suggestions, nudges and ads.
2. **Layout:**
   - `<main class="min-h-screen w-full border-ab-line md:border-x">`.
   - **Stories rail** (M:897-916):
     - Track: `ab-noscroll ab-fade-x flex gap-4 overflow-x-auto scroll-smooth px-4 py-3.5`.
     - Item `w-[68px]`, ring button 64px, avatar 54px.
     - Ring classes: `.ab-story` (gradient, 2.5px), `.ab-story-seen` (`--ab-line2`), `.ab-story-none`.
     - Name 12px.
     - Prev/next chevrons are 36px circles, shown on hover at md.
   - **Sticky header** (M:918-946): `sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/75 backdrop-blur-xl md:top-0`.
     - Two tabs, each `relative flex h-[53px] flex-1 … text-[15px] hover:bg-ab-text/[0.06]`. Active label bold `text-ab-text`; inactive medium muted.
     - Active indicator: `absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-ab-accent`.
     - Sort pill on the right: `h-9 … px-3 text-[13px] font-semibold`, ink icon, label, chevron.
   - **Inline composer** (M:948-1019): `hidden border-b border-ab-line px-4 pb-2 pt-3 md:block`. **Desktop only**; mobile uses the FAB.
     - 40px avatar.
     - Textarea `text-[20px] leading-7`. Placeholder "Share something you learned today" when signed in, "Share something with the community…" for guests. 1 row, expanding to 3 on focus.
     - Media preview `h-72 rounded-2xl`, with a remove X.
     - Poll editor.
     - Audience pill (visible when expanded).
     - Emoji grid (9 columns, 36 emoji), schedule (datetime-local), place.
     - Toolbar of 36px icon buttons in ink: Image, WandSparkles (goes to `/create`), Clapperboard (goes to `/beams/create`), ListTodo (poll), Smile, CalendarClock, MapPin.
     - Counter (red under 100 remaining) and Post `h-9 rounded-full bg-ab-accent px-4 text-[15px] font-bold`.
   - **States:**
     - Loading: centered spinner `h-7 w-7 animate-spin rounded-full border-[3px] border-ab-accent/25 border-t-ab-accent`.
     - Empty: `mx-auto max-w-[340px] px-6 py-16`, title 31px extrabold. For you: "The frequency is open / Be the first to broadcast across the galaxy." Following: "Welcome to your Following feed / …Who to follow."
     - No error state. Fetch errors become an empty list.
     - "Load more": a sentinel plus spinner.
   - **Interleaves** (S:5728):
     - "Topics for you" chips row (For you tab with Best sort).
     - "Beings tuned to your frequency" carousel before item 4 (cards `w-[168px] rounded-2xl border bg-ab-surf p-4`, 68px avatar, reason line, Follow).
     - Nudge card at index 2 and 14 for signed-in users (prompt, plus Post / Photo / Beam buttons).
     - Ad before every 5th item (`i % 5 === 0 && i > 0`), unless premium or verified.
     - "Why" label above a post on For you ("Because you like #x", "New voice, shown to people like you", "Rising fast right now").
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Your story (+) | Pick an image. Downscaled to ≤1080, JPEG 0.8, stored in `LS ab_my_story` (max 6, 24h) | LOCAL-ONLY (no one else sees it) |
| Story bubbles | `storyUsers()` turns the first 18 post authors' posts (≤4 each) into "stories" | MOCK (posts repackaged; not real stories) |
| Story viewer | Progress bars (5s for images, 4–9s for text). Tap left/right, hold to pause, swipe down to close, keyboard. Seen state in `LS ab_story_seen` | LOCAL |
| Story reply | Toast "Reply sent to @x". Nothing is sent | MOCK |
| Story like | `LS ab_story_liked` | LOCAL |
| Own story "Seen by N" | `3 + (id.length*7)%40` | MOCK |
| Own story delete / add | LS | LOCAL |
| Tabs For you / Following | `state.tab`. Following filters by `state.following` | LOCAL |
| Sort menu | Changes `state.sort` and resets `visible`. **Not persisted** | LOCAL |
| Composer text | Limit MAX (or 4000 for premium/verified) | LOCAL |
| Image/video attach | ≤50 MB, blob preview | LOCAL until submit |
| Poll | 2–4 choices (≤60 chars each), length 1/3/7 days | — |
| Audience | public / channel / followers. **Stored on the row, but no read path filters by it** | REAL-DATA write only |
| Emoji | Appends to text | LOCAL |
| Schedule | If more than 30s in the future, queues in `LS ab_scheduled`. `runScheduler` publishes every 15s **only while a tab is open** | LOCAL-ONLY (client cron) |
| Place | Appends `\n📍 place`. "Use my location" writes raw lat,lng | LOCAL |
| Post (`submitPost`, S:3281-3322) | Safety gate. Optimistic `me-<ts>` row. Toast "+10 Starseeds" (MOCK reward). `uploadMedia` to the `profile-images` bucket at `{uid}/studio/…`. `createTransmission({author_id, content, frequency_tag, visibility, media_urls})`. Poll is encoded inside `content` as `⟦poll {"o":[…],"e":ts}⟧`. `@ali` mention triggers an AI reply. If the server rejects the post, a toast says "saved locally", but the post exists only in memory | REAL-DATA |
| Topic chips | `followTopic` writes `LS ab_interest.f` | LOCAL |
| Suggestion Follow | See follow notes | REAL+LOCAL |
| Nudge Post / Photo / Beam | Compose modal / `/create` / `/beams/create` | LOCAL |
| Ad card | Impression on first view (deduplicated in memory) and click both insert into `ad_events`. Click opens the URL | REAL-DATA |
| Dwell learning | A post visible at 60% for 1.4s updates `LS ab_interest` (tags and kind) | LOCAL |
| Infinite scroll | `visible += 12` while `all.length > visible` | LOCAL. The data is a single fetch of **70 rows**, with no server pagination |

4. **Data:**
   - `fetchTransmissions(70)` selects from `transmissions` (`id, author_id, content, media_urls, frequency_tag, parent_id, visibility, resonate_count, activate_count, transmit_count, codex_count, dissonance_count, created_at, profiles:author_id(display_name, handle, species)`) where `parent_id is null`, ordered by `created_at desc`.
   - `loadProfiles()` reads 12 recent `profiles`. `loadGraph()` reads `follows` (limit 5000) for suggestions.
   - `hydratePolls`: replies whose content is like `⟦vote%`.
   - `hydrateReposts`: `reactions` of type `transmit` and `codex` (saves).
   - `fetchCommentCount` runs one count query per post for the first 40 (N+1).
   - Views: `views[id] = likes × (22–60 hash multiplier) + hash + local view count` (S:3268-3270). **MOCK view counts.**
   - Feed filtering (S:5663):
     - Muted, blocked, hidden and muted-topic lists, all from LS.
     - Posts with ≥3 reports in **local** `ab_reports` are hidden.
     - Ranking (`makeRanker`, S:4929) runs fully client-side. Inputs: engagement, recency, author energy, affinity (following, liked authors, same lineage, liked tags), verified trust, freshness boost for your own posts, novelty penalty for posts in history, a karma lift, community tags, the interest model, a small-creator boost and a viral boost. Then it diversifies (no 3 in a row from one author) and explores (new voices inserted at positions 2, 6, 10, 15).
     - Your own posts from the last 30 minutes are pinned to the top.
5. **Gaps:**
   - Server-side feed and ranking, with pagination and cursors.
   - Visibility and audience enforcement (RLS).
   - Real views and impressions.
   - Real stories (table, 24h TTL, viewers, replies into DMs).
   - Server-side scheduled posts.
   - Polls as real tables (`poll_options`, `poll_votes` with one vote per user).
   - Failed optimistic posts need retry and draft persistence.
   - Mutes and blocks belong in the server tables `mutes` and `blocks`. They exist in the local DB but are unused.
   - Reports should go to a server queue.
   - Error states, and new-posts-available pill instead of silently prepending realtime posts.
   - The mobile inline composer is missing.
   - The guest limit is not enforced.
   - Sort and tab are not persisted.

### 4.1 Post card `TransmissionCardV2` (used by feed, explore, bookmarks, history, studio; VM `postVM`, S:3402-3521)

- Card: `<article class="relative border-b border-ab-line px-4 pt-3 transition-colors duration-150 hover:bg-ab-text/[0.02]">`.
  - Context row `mb-1 … pl-[52px] text-[13px] font-medium text-ab-muted`: Orbit icon, tribe name, badge (Trending when likes over 500, or Star message), lock and visibility label.
  - Avatar `h-10 w-10 rounded-full` with a verified ring.
  - Body `min-w-0 max-w-[720px] flex-1 pb-1`.
  - Header 15px: bold name, verified BadgeCheck (`fill #1d9bf0`, 19px, glow), `@handle`, species dot and label, relative time, Follow/Following pill `h-7`, More (34px).
  - Text 15px/20px `whitespace-pre-wrap` with `#tag` and `@mention` links in ink.
  - Media `mt-3 aspect-[4/3] rounded-2xl border`, video `aspect-video`, carousel for multiple images, poll bars `h-9 rounded-md`.
  - Action bar `-ml-2 mt-1 flex max-w-[480px] justify-between`, 34px hit targets, 13px counts.
- Actions:

| Action | Behavior | Tag |
|---|---|---|
| Reply | Goes to `/post/:id` | — |
| Repost menu → Repost / Undo | `reactions` type `transmit` toggle, mirrored in `LS alienbook_reposted` | REAL+LOCAL |
| Repost menu → Quote | Compose modal prefilled with `— @x: "…"` | LOCAL |
| Like | Hover opens cosmic reactions (`AB.reactions` store). Like is `reactions` type `resonate`. Guests get "Liked on this device" | REAL+LOCAL; guests LOCAL |
| Views | Shown as a count | MOCK |
| Bookmark | `reactions` type `codex`, mirrored in `LS alienbook_bookmarks` | REAL+LOCAL |
| Share menu → Copy | Copies link, `earn("share")` (local karma) | LOCAL |
| Share menu → Send to a friend | Opens the share sheet | LOCAL |
| Share menu → X / WhatsApp / Telegram | Intent links | — |
| More menu (own post) → Edit | Edit modal, then `transmissions.update` | REAL-DATA |
| More menu (own post) → Pin | Toast only | MOCK |
| More menu (own post) → Delete | `transmissions.delete` | REAL-DATA |
| More menu (own post) → Copy link | — | LOCAL |
| More menu (others) → View profile | Navigation | — |
| More menu (others) → Not interested, Mute #tag, Mute/Unmute, Block/Unblock | LS lists | LOCAL-ONLY |
| More menu (others) → Copy link | — | LOCAL |
| More menu (others) → Report | `ABSafety.report`, local count, hides the post for you | LOCAL / MOCK |
| Poll vote | Inserts a reply transmission `⟦vote N⟧`. Guests are blocked | REAL-DATA (hack) |
| Inline comments | Shown only in some contexts. 280 chars, `createTransmission({parentId})` | REAL-DATA |
| Tag click | Sets explore query, learns interest | LOCAL |
| Open post | Pushes to `LS ab_history` (max 100) and learns interest | LOCAL |

- Premium tier glyph (✦ / 💎 / 👑) comes from `profiles.premium`, which the client sets itself.

---

## 5. `/studio`: Being Studio (M:417-705; S:3791-3965, 3966-4022, 4865-4924)

1. **Purpose:** turn a face photo into a lineage avatar (create), and record video with the avatar applied (motion).
   - Rendered when `r0 === "studio"`, or on `/avatar` with the photo tab when `st.tab === "motion"`.
   - Plain `/avatar` uses `dc-import AvatarStudio`, which is another file (M:340). The sticky avatar tab bar ("My photo, transformed" / "Illustrated character", LOCAL `avTab`) is at M:329-331.
   - On `/studio` the feed grid and rail are hidden (`gridCls="hidden"`).
2. **Layout:**
   - Row `flex min-h-screen flex-col gap-4 p-3 md:flex-row md:items-start md:border-l md:border-ab-line md:p-4`.
   - Control panel `aside`: `flex w-full shrink-0 flex-col rounded-2xl border border-ab-line bg-ab-surf md:sticky md:top-4 md:max-h-[calc(100vh-2rem)] md:w-[320px]`.
     - Title "Avatar" 22px.
     - Segmented tabs "Profile photo" / "Video".
     - Three step pills: Face, Lineage, Create.
     - Photo card (`h-[230-240px]`).
     - Lineage strip (84px tiles of live `dna-morph` renders).
     - Motion presets (2×2).
     - Error box `border-ab-danger/30 bg-ab-danger/[0.06]`.
     - Footer primary `h-12 rounded-xl bg-ab-accent text-[16px] font-extrabold` reading "Become a/an {Lineage}" or "Add your face to begin".
   - Canvas `section.@container.min-w-0.flex-1`:
     - First-run hero (`max-w-[940px]`, square 420px example morph, H1 40px "Become your avatar", Take a photo / Upload).
     - "See how your avatar is made" `<details>` (3-step before → DNA rewrite → result).
     - Result tabs (pills `h-9`).
     - Lineage gallery grid `grid-cols-2 sm:3 xl:4 2xl:5` of `aspect-[4/5]` tiles.
     - "My result" before/after plus "All your results" grid with hover actions.
   - States: busy spinner on the primary button, error text, empty "Your creations will appear here…".
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Camera / Capture / Cancel | `getUserMedia` 1080×1080, snapshot via `NW.toSquare(900)` | LOCAL |
| Upload / Change / Remove photo | Photo stored as a data URL in `LS ab_av_photo` | LOCAL-ONLY |
| Lineage tiles | `st.species` | LOCAL |
| Generate | With a photo: tries `NW.generateBeing` (server `/api/dna-portrait`, or the user's own OpenAI/fal key stored in the browser), falling back to on-device `DNAMorph.render`. Without a photo: AI only (errors in preview) | External API or LOCAL |
| Creations | `LS alienbook_creations` (max 18 data URLs; overflow trims) | LOCAL-ONLY |
| Use as profile / Set avatar | `LS alienbook_dna_portrait` and `alienbook_dna_species`. **Never written to `profiles`**, so other users never see your avatar | LOCAL-ONLY |
| Share / Post to timeline | `uploadMedia` then `createTransmission` with `#BeingStudio` | REAL-DATA |
| "Share a post" (result) | Compose modal with the image. The image is invisible in the modal | LOCAL |
| Enhance with AI | `generateBeing` | External |
| Download | `<a download>` | LOCAL |
| Delete creation | LS | LOCAL |
| Motion: Camera / Upload video, Record / Stop, Close | On-device morph on canvas, `MediaRecorder` to webm | LOCAL |
| Motion: Post to timeline | Upload webm, then `createTransmission` | REAL-DATA |
| Motion: Download / Discard | — | LOCAL |
| Randomize button | Has class `hidden` | DEAD |
| Mode selector (`modes: [].map`) | Renders nothing | DEAD |
| Result tabs Stage / ID Card / Video (Seedance) / Library / Community | `rt` remaps these to mine/lineages and only "My result" and "Lineages" are offered, so they are **unreachable** | DEAD |
| Stage "Surprise me" | Would also throw (`ri` is undefined, S:3900) | DEAD |
| Video tab (if revived) | Seedance API key and proxy URL stored in `LS ab_seed_key` | Insecure |
| Legacy wizard (M:341-416) | Engine key input ("stored only in this browser") | DEAD |

4. **Data:** `profile-images` storage, `transmissions`. External: `/api/dna-portrait` (see `handoff/api-dna-portrait.ts.txt`), OpenAI or fal with a user-supplied key.
5. **Gaps:**
   - Persist avatars server-side (`profiles.avatar_url` plus an avatars table).
   - Server-side generation with quotas. **Never store provider keys in the browser.**
   - Moderation of generated images.
   - Consent and biometric notice for face processing.
   - Decide on or delete the dead tabs.
   - Quota handling for localStorage data URLs.

---

## 6. `/explore`, Discover home block (M:707-891; S:5739-5782, 5272-5297)

1. **Purpose:** marketing-style discovery page. Shown when `r0==="explore" && !exploreRes && exploreTab==="top"`. **The search page (§7) also renders below it**, because `isExplore` is true at the same time.
2. **Layout:**
   - Wrapper `w-full md:border-l md:border-ab-line` (full width, no rail).
   - Hero `background:#030405`:
     - Radial glows, rotating conic beam, perspective lime grid, `<freq-field>`, scan line.
     - Grid `px-5 pb-12 pt-12 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]`.
     - H1 `text-[48px] sm:text-[76px] font-extrabold leading-[0.98] tracking-[-0.045em]`: "The social network for every being in the universe" (gradient text).
     - Stat strip (3 columns, `divide-x divide-white/15 rounded-2xl`).
     - Trust chips: "End-to-end encrypted chat", "Ranked by karma, not ads", "No fake numbers".
     - Orbiting avatar ring (`max-w-[470px]`, 8 lineage faces).
     - Marquee band.
   - Sections are `border-b border-ab-line px-5 py-12 sm:px-8`, each with an eyebrow (`text-[13px] font-bold uppercase tracking-[0.14em] text-ab-ink`) and an H2 (`text-[30px] sm:text-[38px] font-extrabold leading-[1.05] tracking-[-0.025em]`).
   - Section order: New World, Lineage wall (`grid-cols-3 sm:4 lg:6`, `aspect-[3/4]`), Channels rail (cards `h-[240px] w-[280px]`), Karma pillars (3), Start here (4 steps), Knowledge rails (`w-[240px] sm:w-[280px]`, `aspect-[16/10]`), Featured lessons (2-column numbered list), Community posts (3 columns), Every lineage chips, Closing CTA.
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| "{N} beings online now" | `simOnline()` | MOCK |
| Stats (paths, lessons, lineages) | Counts of static content files | Static content |
| CTA "Join free" / "Go to my feed" | Navigation | — |
| "Start today's practice" | `#new-world` | **Bug → 404** |
| Collective light total | `live` counter (starts 1,428,934 and climbs randomly every 2.2s) plus your own count | MOCK |
| "Add my light" | `LS ab_light`, `ab_light_day`, `ab_streak` | LOCAL |
| Begin, 1 minute | 60s breathing timer, then +3 light | LOCAL |
| My intention / Share | `LS ab_intent`. Share opens the compose modal with "Today I choose: …" | LOCAL |
| Paths (4) | All link to `/channels` | Hard-coded |
| Circles (3 "events", e.g. "Global Stillness, 20:00 UTC") | Link to `/communities` | MOCK events (not real) |
| Challenges (3) | Compose prefill | LOCAL |
| Lineage wall tile | Sets `st.species`, goes to `/avatar`. Thumbnails come from off-screen `dna-morph` snapshots (`runSnaps`) | LOCAL |
| Channel / lesson cards | Links | Static content (`AB.channels`, `AB.lessons`) |
| Start-here step completion | Derived from LS (portrait, progress, karma posts, game best) | LOCAL |
| Community posts | Top 6 loaded posts by likes with more than 40 chars | REAL-DATA (seeded likes) |

4. **Data:** `AB.channels.CHANNELS`, `AB.lessons`, `NW.ALL/LEVELS/FACES`, `state.remote`.
   - The `xh` VM (S:5783-5818) is unused, but it still fires two `transmissions` count queries (DEAD and wasteful).
5. **Gaps:**
   - The "No fake numbers" claim contradicts the fake online count, the light counter and the seeded engagement.
   - Circles need real events.
   - Fix the anchor bug.
   - Heavy decorative animation: `prefers-reduced-motion` is partly handled in the CSS.

## 7. `/explore`, search and tabs block (M:1061-1156; S:3213-3226, 5520-5566)

1. **Purpose:** search posts, people and #topics, and browse trending, photos and videos.
2. **Layout:**
   - Sticky `top-[53px] md:top-0 … bg-ab-bg/75 backdrop-blur-xl`.
   - Search pill `h-[42px] rounded-full bg-ab-line px-4 focus-within:border-ab-accent focus-within:bg-ab-bg` with an accent clear button.
   - Tabs (same `tabBtn` style as the feed):
     - Browsing: For you, Trending, Photos, Videos.
     - Searching: Top, People, Latest.
   - Lists:
     - Trending rows `px-4 py-3`: "N · Trending", `#tag`, count.
     - Photos: dense 3-column grid, `gap-0.5`, every 11th tile is 2×2.
     - Videos: `sm:grid-cols-2`, `aspect-[4/5]`.
     - People rows.
     - Post cards.
   - States:
     - Loading spinner.
     - "No results for "q"" (31px extrabold, max 380).
     - "No trending topics yet."
     - "No videos yet" with a CTA to `#/studio`.
     - `noPhotos` is hard-coded false, so that empty state is DEAD.
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Live search | 350ms debounce at 2+ characters, then `loadRoute`. `transmissions.ilike(content, %q%)` (top-level, 30) plus `profiles.or(handle.ilike, display_name.ilike)` (10). `#` and `@` prefixes are stripped | REAL-DATA (ILIKE, no full-text) |
| Submit | Learns interest | LOCAL |
| Clear | Resets the query | LOCAL |
| Tabs | `state.exploreTab` | LOCAL |
| For you list | Top 20 by likes from the loaded 70 | REAL-DATA (derived) |
| Trending tag | Sets the query to `#tag` | — |
| Photos | Mix of real post images, **channel cover images and lineage faces** | MIXED (filler) |
| People Follow | — | REAL+LOCAL |
| Hero / Gateway / lineage wall / "Trending frequencies" / channels rail / "Beings to follow" (M:1078-1116) | `showHero: false` is hard-coded. It also contains a hard-coded "22 Lineages" | DEAD |

4. **Data:** `transmissions`, `profiles(id, handle, display_name, species, aura_color, bio)`.
5. **Gaps:**
   - Real search: full-text or trigram, hashtag index, pagination, recent searches.
   - Trending computed server-side over a time window.
   - Photo and video feeds from real media.
   - Tag click should navigate with the query in the URL. There is no shareable search URL.

---

## 8. `/bookmarks` (M:1158-1170; S:5568-5570)

1. **Purpose:** saved posts.
2. **Layout:** sticky header `h-[53px] … bg-ab-bg/75 backdrop-blur-xl` (no bottom border). Title 20px bold. Subtitle shows **"@handle" instead of a count** (bug). "Clear all" in danger red. Empty state: "Save posts for later / Bookmark posts to easily find them again in the future." 31px.
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| List | `state.saved` (LS) merged with loaded posts. Server sync via `hydrateReposts`, which reads `reactions` type `codex` | REAL+LOCAL |
| Clear all | Clears only LS and state. **The `codex` reactions stay** and come back on the next load | LOCAL (bug) |

4. **Data:** `reactions(user_id, transmission_id, type='codex')`.
5. **Gaps:** server-backed bookmarks with pagination, bulk delete, folders (optional), and the correct count label.

---

## 9. `/notifications` (M:1172-1191; S:5571-5581, 3155-3163)

1. **Purpose:** activity list.
2. **Layout:** sticky header `h-[53px] border-b`. "Notifications" 20px bold. CheckCheck 36px button.
   - Rows `flex gap-3 border-b border-ab-line px-4 py-3 hover:bg-ab-text/[0.03]`; unread rows add `bg-ab-accent/[0.03]`.
   - Type icon 28px: follow UserPlus (ink), resonate Heart (`#f91880`), reply/comment MessageCircle, repost Repeat2 (`#00ba7c`), anything else Sparkles.
   - States: needsAuth ("Sign in to see notifications" plus CTA) and empty.
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Mark all read | `notifications.update` | REAL-DATA |
| Row | Links to the actor's profile, **not the post** (`payload.post_id` is ignored) | — |

4. **Data:** `notifications(user_id, actor_id, type, payload{handle, display, text, post_id, snippet}, read, created_at)`. Written by local-DB "triggers" on reactions, follows, replies and messages (`ab-localdb.js:48-66`).
   - **Type mismatch:** the trigger writes `"resonance"` but the UI maps `"resonate"`, so likes show the Sparkles icon.
5. **Gaps:**
   - Realtime subscription and unread badge.
   - Pagination (currently 30 items, loaded once).
   - Grouping ("X and 5 others liked").
   - Deep links to the post.
   - Per-item read.
   - Notification preferences.
   - Push and email.

---

## 10. `/channels` list block (M:1193-1221) — DEAD

1. **Purpose:** a v1 list of `channels` with Join. `isChannels: false`, so it never renders. `/channels` shows the Academy (another slice).
2. **Layout:** rows with a 56px image and Join pill.
3. **Interactive:** Join/Joined would `upsert` or `delete` in `channel_members` (REAL-DATA, S:5583-5600).
4. **Data:** `loadRoute` still fetches `channels(id, title, holder_handle, species, tag, tag_color, teaser, price, image_url, for_humans, created_at)` plus all `channel_members` on every `/channels` visit (S:3187-3196). Wasted queries.
5. **Gaps:** remove it, or merge it into the Academy design.

---

## 11. `/messages`: encrypted chat (M:1223-1302, 2749-2787; S:3197-3212, 4669-4862, 5611-5614)

1. **Purpose:** DMs, groups and "communities" (announcement channels), E2EE.
2. **Layout:**
   - `<main class="flex h-[calc(100vh-53px)] border-ab-line md:h-screen md:border-x">`.
   - List `aside` (`cv.listCls`): `flex w-full flex-col border-r border-ab-line md:w-[380px] md:shrink-0`, hidden on mobile while a thread is open.
     - Header `h-[53px]` "Chat" plus a SquarePen new-chat button.
     - Search pill `h-10`.
     - Filter chips All / Unread / Groups.
     - Note "End-to-end encrypted · Double Ratchet".
     - Rows `flex items-center gap-3 px-4 py-3`: 44px avatar or group initial, title (extrabold when unread), pin and mute icons, time, sub-line, unread dot.
   - Pane (`cv.paneCls`): empty state "Select a message" (ShieldCheck 48px).
     - Thread header `h-[53px]`: back (mobile), title, "Encrypted · sub", call buttons for DMs, Info, ShieldCheck (safety number).
     - Message area with a dotted background (`radial-gradient … 22px`).
     - Bubbles `max-w-[78%] rounded-2xl px-3.5 py-2 text-[15px] leading-[21px]`: mine `rounded-br-md bg-ab-accent text-ab-onaccent`, theirs `rounded-bl-md bg-ab-surf2`. Big-emoji, GIF and sticker messages render without a bubble.
     - Day separators, sender names in groups (hashed color), "Seen" / "Sent" receipt under your last message, typing line.
     - Composer: attach, emoji, sticker, GIF, timer (xl only), textarea (`rounded-2xl border-ab-line2 bg-ab-surf`), then a Mic or Send button.
     - Panels: emoji, sticker, GIF (`max-h-[340px] max-w-[520px]`); TTL menu (`w-52`).
   - States: needsAuth, list loading, inbox empty ("Welcome to your inbox"), thread loading, "Only admins can send messages here", empty-thread E2EE note, "Can't decrypt this message on this device", GIF loading, error and retry.
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Conversation list | `conversation_members` (mine), `conversations.in(ids)` ordered by `last_message_at`, other members joined with `profiles`. Unread = `last_message_at > last_read_at` | REAL-DATA |
| Search chats / filters | Client filter | LOCAL |
| New chat dialog (kinds Chat / Group / Community / Join) | People list (`profiles` limit 100). Group or community gets a name, description and 6 colors. Join takes an invite code, **which is the raw conversation UUID**. Creates `conversations` and `conversation_members` (creator is admin) | REAL-DATA |
| Open thread | `messages.eq(conversation_id)`, decrypts envelopes, updates `last_read_at` | REAL-DATA |
| Send | Per-recipient envelopes (`E2E.encryptTo`, X3DH and Double Ratchet over WebCrypto, keys in `user_keys`). `messages.insert({conversation_id, sender_id, envelopes, expires_at})`. One `notifications` insert per recipient | REAL-DATA |
| Attachments | ≤8 MB, **embedded as a data URL inside the encrypted payload** (no storage) | REAL-DATA (inefficient) |
| Voice note | `MediaRecorder`, ≤120s, data URL | REAL-DATA |
| Emoji / stickers (`ABSticker` packs) / GIFs | GIFs come from the Giphy public beta key `dc6zaTOxFJmzC`, falling back to a Tenor key, or a pasted link. Sending posts the URL as text | External |
| Disappearing messages (Off / 1 min / 1 h / 1 day / 1 week) | Sets `expires_at`. **A client sweeps every 5s and deletes rows** | REAL-DATA (client-enforced) |
| Typing indicator | Broadcast on channel `ab-typing` | Realtime |
| Read receipts | `refreshSeen` polls `conversation_members.last_read_at` every 5s | REAL-DATA |
| Safety number | `E2E.safetyNumber`. Groups show text only | LOCAL crypto |
| Call buttons | `startCall` | REAL-DATA |
| Info drawer | Admin rename, description, Mute switch, Pin switch, "Only admins can send" (announce), copy invite code, Add members, make/remove admin, remove member, Leave. All direct `conversations` and `conversation_members` writes. **Permissions are checked only in the UI** | REAL-DATA |

   - **Bug:** `cv.showSend` is overridden to `(t.text || "")`, so with a file attached and no text **the Send button is hidden** and the Mic shows instead.
   - **Bug:** the tick logic reads the nonexistent `m.receipt`.
4. **Data:** tables `conversations(type, title, description, icon_color, announce, created_by, last_message_at)`, `conversation_members(conversation_id, user_id, role, muted, pinned, last_read_at)`, `messages(conversation_id, sender_id, envelopes jsonb, expires_at, sim_pt)`, `user_keys`, `notifications`. Realtime `postgres_changes` INSERT on `messages` (channel `ab-msgs`).
   - Decrypted plaintext is cached in localStorage under `ab_pt_v1:<uid>`, which weakens E2EE.
   - Seeded users' messages use a plaintext `sim_pt` field.
5. **Gaps:**
   - RLS and membership checks for every conversation operation.
   - Real invite tokens.
   - Server-side TTL deletion.
   - Media in storage with encrypted blobs.
   - Key backup and multi-device.
   - Message pagination.
   - Delete, edit and react on messages.
   - Push.
   - Block and report from chat.
   - Remove the plaintext cache.
   - Message requests from non-followers (spam).
   - Licensed GIF API key server-side.
   - The unread nav badge only loads after visiting `/messages`.

---

## 12. `/settings` (M:1304-1318; S:5601-5609)

1. **Purpose:** minimal account and privacy settings.
2. **Layout:** sticky `h-[53px]` "Settings". Section titles 20px extrabold. Rows `flex items-center gap-4 px-4 py-3`, icon 20px muted.
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Handle / email display | — | REAL-DATA read |
| Edit your profile | Links to `#/profile` | — |
| Sign out | `auth.signOut`, toast, go to `/feed` | REAL-DATA |
| Guest: Sign in or create account | Link | — |
| Mute and block "N muted · N blocked · N topics" plus Reset | Clears 4 LS lists | LOCAL-ONLY |
| `clearBanner` | Not rendered | DEAD |

4. **Data:** auth user and profile.
5. **Gaps:** everything a production settings page needs:
   - Password and email change. (`auth.updateUser` exists in the local DB but is unused.)
   - Theme. (It lives only in the rail.)
   - Notification preferences.
   - Privacy (private account, who can DM).
   - Muted and blocked list management (server-side).
   - Language.
   - Data export.
   - Account deletion and deactivation.
   - Sessions and devices.
   - Subscription management.
   - E2EE key reset.

---

## 13. `/follow` (M:1320-1332; S:4513, 4582-4585, 4490)

1. **Purpose:** directory of beings to follow.
2. **Layout:** sticky header "Follow / Beings on Alienbook". Rows `items-start gap-3 border-b px-4 py-3`: 44px avatar, name with BadgeCheck and "Featured" chip, @handle, bio, Follow/Following pill `h-9`.
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| List | `loadPeople` reads `profiles(id, handle, display_name, species, bio)` ordered by `created_at desc` limit 100. Runs once per session when you first hit `/follow` or `/calls` | REAL-DATA |
| Featured sort and chip | Check `premium === "council"`, a value that is **never set** (real tiers are star, pro, gold) | DEAD |
| Follow | Toggle | REAL+LOCAL |

4. **Data:** `profiles`, `follows`.
5. **Gaps:** loading and empty states are missing. Needs search, pagination, ranking (suggestions), and to exclude already-followed and blocked users.

---

## 14. `/calls` (M:1334-1351, 2728-2742; S:4433-4488, 4586-4600)

1. **Purpose:** voice and video calls ("identity by account — no phone number").
2. **Layout:** sticky header. Sections "Recent" and "Start a call" (17px extrabold). Rows with a 40px direction icon (PhoneOutgoing / PhoneMissed / PhoneIncoming), meta in danger red for missed. A dev tip line ("open a second tab…") is shown to users.
   - Full-screen call overlay `z-[90] bg-black`: remote video, name, status/timer, local PiP `h-44 w-32`, Accept (`#22c55e`), Decline / Hang up (`#ff4d5e`), mute and camera toggles.
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Recent | `calls.or(caller_id, callee_id)` limit 50 | REAL-DATA |
| Call again / per-person Phone and Video | `calls.insert({caller_id, callee_id, kind, status:'ringing'})`. WebRTC `RTCPeerConnection` with a **Google STUN server only** (no TURN). Signaling over broadcast channel `ab-calls`, with every client filtering by `to` | REAL-DATA + realtime |
| Accept / Decline / Hang up | Updates `calls.status` (answered, declined, missed, completed, busy), `answered_at`, `ended_at`, `duration`. 35s ring timeout means missed | REAL-DATA |
| Mute / Camera | Track enable | LOCAL |

4. **Data:** `calls(caller_id, callee_id, kind, status, answered_at, ended_at, duration)`.
5. **Gaps:**
   - TURN servers.
   - A signaling service with per-user private channels. The current broadcast goes to every client.
   - Callee permission (blocked users, privacy).
   - Incoming-call push and ringtone.
   - Call UI on mobile background.
   - The empty state ignores `callsNeedAuth` ordering. Guests see the "Recent" header too.
   - Remove the dev tip.

---

## 15. `/ali`: AI assistant (M:1353-1391, 2798-2802, 2884-2897; S:4357-4431, 4562-4581)

1. **Purpose:** chat with "Ali" (an LLM) plus image and video generation. Also available as a floating panel from the FAB.
2. **Layout:**
   - `<main class="flex min-h-screen flex-col …">`. Sticky header: "Ali / Your Alienbook assistant", History link, Private toggle (Ghost icon), New chat.
   - Empty state (centered `max-w-[720px] min-h-[62vh]`): 52px Ali mark and "Ali" 44px.
     - Input bar `rounded-[28px] border bg-ab-surf2 p-2`: Paperclip, textarea 17px, mode dropdown (Auto / Chat / Image / Video), voice button (44px, `bg-ab-text`), send (44px accent).
     - Model picker when the mode is image or video.
     - 4 suggestion chips.
     - "Meet Ali" card with "Go Premium".
   - Thread: user bubbles `rounded-2xl rounded-br-md bg-ab-accent`. Bot messages have an "AI" tag, generation shimmer, video and image results with Save and Regenerate, and a draft card with "Use as post".
   - Sticky bottom composer `bottom-14 md:bottom-0`: quick chips, mode chips, ratio (16:9 / 9:16 / 1:1) and duration (5 / 8 / 10s), and a guest counter line.
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Send (chat) | `window.claude.complete({system, messages(last 16), tools, max_tokens:900})`. Works only inside the Claude artifact runtime. Tools run client-side DB queries: `search_my_posts`, `search_network`, `get_thread`, `recent_feed`. Streams by fake typewriter reveal | External (prototype-only) |
| Image mode / keyword detection | `POST /api/ali-image {prompt, model, size, quality}` with a bearer token. Models: gpt-image-1, dall-e-3, flux-pro, seedream-3, imagen-4 | External (server missing) |
| Video mode | `POST /api/ali-video`, then poll every 4s up to 120 times. Models: seedance-1-pro, sora-2, veo-3, kling-2, runway-gen4 | External |
| History | `ai_messages(user_id, role, content)` is inserted for every turn and loaded once | REAL-DATA |
| New chat | **Deletes all of the user's `ai_messages`** | REAL-DATA (destructive, no confirm) |
| Private toggle | Toast says "won't be saved", **but `aliSend` still inserts into `ai_messages`** | MOCK (broken promise) |
| Paperclip | Only switches the mode to image. No upload | DEAD as "attach" |
| Voice | Web Speech API, hard-coded `en-US` | LOCAL |
| "Edit an image" card | Sends a text prompt | MOCK |
| Use as post | Compose modal prefilled from a triple-backtick draft | LOCAL |
| Guest limit | 3 messages per session (`sessionStorage ab_oracle_previews`), then the guest modal | LOCAL-ONLY (trivially bypassed) |
| `@ali` mention in posts (`aliMention`) | **The client creates the `ali` profile if it is missing and posts the AI reply as Ali**, which is impersonation from the client | REAL-DATA (insecure) |

4. **Data:** `ai_messages`, `transmissions`, `profiles(handle='ali')`.
5. **Gaps:**
   - A server LLM proxy with per-tier quotas. (Premium copy promises "4× more Ali messages".)
   - Server tool execution with RLS.
   - Real streaming.
   - Conversation threads instead of one global history.
   - Private mode that actually skips saving.
   - Image upload for editing.
   - Content safety on generations.
   - A server bot account for `@ali`.
   - Cost controls.
   - i18n voice.

---

## 16. `/history` (M:1393-1400; S:4602)

1. **Purpose:** recently opened posts.
2. **Layout:** sticky header "History / Posts you opened recently" with a red "Clear". Empty state "Nothing here yet" (26px). Then post cards.
3. **Interactive:** the list is `LS ab_history` (max 100, written in `postVM.onOpen`). Clear resets it. **LOCAL-ONLY.** Cards render from snapshots, so likes and counts are stale.
4. **Data:** none server-side.
5. **Gaps:** server-side history (optional), per-item remove, and refreshed post data.

---

## 17. `/more` (M:1402-1409; S:4666)

1. **Purpose:** overflow menu.
2. **Layout:** rows `flex items-center gap-4 border-b px-4 py-4 text-[17px] font-semibold`, 24px icon, chevron. Red "Sign out" at the bottom.
3. **Links (17):** Spaces, Creator Studio, Follow people, Calls, Safety, Communities, Soul Match `/dating`, Shop, Creators, Invite, Games, Frequency `/karma`, Bookmarks, History, Ads Studio, Avatar studio, Settings.
   - Sign out: `auth.signOut` then go to `/` (REAL-DATA).
   - The footer's "About" link points here, **but there is no About content**.
4. **Gaps:** About, Help, Terms and Privacy pages.

---

## 18. `/ads`: Ads Manager (M:1411-1453; S:4491-4497, 4604-4631)

1. **Purpose:** self-serve ad campaigns shown in the feed.
2. **Layout:**
   - `@container`. Sticky header with "Ads Manager" and a "New campaign" pill. Tabs Overview / Campaigns (n) / Create, each `relative h-12 flex-1`.
   - Overview: 4 KPI cards (`grid-cols-2 @2xl:grid-cols-4`, value 28px): Active, Impressions, Clicks, Spend (estimated). "Impressions by campaign" bars. Empty-state goal shortcuts.
   - Campaigns: rows with a 56px thumbnail, status chip, metrics grid, Pause/Resume, Duplicate, Delete.
   - Create: 4-step wizard (Goal → Audience → Creative → Budget) with a step bar, plus a sticky "Live preview" ad card (`@3xl:grid-cols-[1fr_340px]`, sticky `top-[130px]`).
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Goals (traffic, profile, post, business) | Sets the CTA default | LOCAL |
| Audience | Lineage select (all or one `NW.ALL` key) | LOCAL |
| Creative | Brand, headline (60), body (240), URL, CTA (20), image (900px square data URL) | LOCAL |
| Budget | Slider 5–500/day, duration 3/7/14/30 days, est. reach and clicks with CPM 3.5 | MOCK estimates |
| Launch campaign | `ad_campaigns.insert({owner_id, brand, headline, body, url, cta, image, lineage, budget, status:'active'})`. **Goes live instantly, with no review and no payment.** Goal and days live in `LS ab_ad_meta` | REAL-DATA + LOCAL |
| Pause / Resume / Delete | `ad_campaigns.update` / `delete`, **with no owner check** | REAL-DATA |
| Duplicate | Prefills the wizard | LOCAL |
| Metrics | `ad_events(campaign_id, type, viewer_id)`. `loadAds` reads **all** campaigns and **all** events | REAL-DATA |
| Spend | Estimated, "Payments connect before real billing starts" | MOCK |

4. **Data:** `ad_campaigns`, `ad_events`.
5. **Gaps:**
   - Billing and payment.
   - Ad review and policy (no safety scan runs on ad text).
   - Owner RLS.
   - Server-side impression counting and dedupe.
   - Frequency capping.
   - Real targeting.
   - Budget pacing.
   - Image upload to storage instead of a data URL.
   - Invoices.
   - Advertiser verification.
   - The 1-in-5 cadence should be server-driven.
   - Premium and verified users are ad-free, and the local DB marks everyone verified, so ads never show in the prototype.

---

## 19. `/beams`: short-video feed (M:1455-1490; S:5239-5271)

1. **Purpose:** TikTok-style vertical feed.
2. **Layout:**
   - `<main class="relative h-[calc(100vh-53px)] overflow-hidden bg-black md:h-screen md:border-x md:border-ab-line">`.
   - Top overlay: tabs For you / Following (pills `h-9`, active `bg-white text-black`), Volume, "Create".
   - Snap scroller: `ab-noscroll h-full snap-y snap-mandatory overflow-y-auto`. Each item is a `section h-full snap-start` containing a `max-w-[470px]` frame (`md:h-[calc(100%-24px)] md:rounded-2xl`).
   - Bottom-left: 44px avatar ring, name, handle and time, Follow, music chip, caption (`line-clamp-2`, with more), insight box, tags.
   - Right rail: Like, Comments, Share, Save, Remix, each a 44px `bg-black/45` circle.
   - Double-tap heart burst.
   - Comments sheet (bottom, `max-h-[72%] max-w-[470px] rounded-t-3xl`).
   - Empty state: "No beams here yet".
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Item sources | (a) real video posts; (b) long text posts rendered as "story" cards with a gradient art background; (c) **fabricated "kin" scene beams**: up to 60 `ABReel` templates attributed to generated fake members (`ABSM.gen`), with fake like counts (`30 + hash % 2400`), fake reply counts (`hash % 90`) and canned "insight" tips | (a) REAL-DATA, (b) derived, (c) **MOCK** |
| Ranking | `bscore`: interest, engagement, freshness, following, seen penalty, daily hash explore. Interleaves video, text and kin | LOCAL |
| Like / comments / save on real items | Same as post card | REAL+LOCAL |
| Kin like | LS only | MOCK |
| Kin comments | Toast only | MOCK |
| Kin save | Toast "Saved to this device", stores nothing | MOCK |
| Share | Share sheet. Count from `LS ab_shares` | LOCAL |
| Remix | `/beams/create`, with the scene preloaded for kin | LOCAL |
| Mute | `state.reelMuted`, all videos and engines | LOCAL |
| Seen and watch-time learning | `LS ab_seen_beams`, `ab_interest` | LOCAL |
| Load more | +18 when near the end | LOCAL |

4. **Data:** `transmissions` with video `media_urls`. No beams table: a beam is a post tagged `#beam`.
5. **Gaps:**
   - Remove fake kin content, or label it as official templates.
   - A real beams model: duration, aspect, thumbnail, view counts, transcoding (HLS).
   - A server-side recommendation engine.
   - Sound attribution.
   - Comments for all items.
   - Reporting.
   - Autoplay policy and data saver.

---

## 20. `/beams/create`: Beam Studio (M:1492-1534; S:5147-5226)

1. **Purpose:** record or upload, edit and post a vertical video.
2. **Layout:**
   - Sticky header: back, "New beam · {step}", hint, Next / Share pill, 3-segment progress.
   - Grid `@3xl:grid-cols-[320px_1fr]`. Preview `aspect-[9/16] rounded-2xl` canvas, sticky at `top-[130px]`.
   - Source overlay offers Upload video / Record with camera.
   - Scrubber row.
   - Error box `border-ab-danger/40 bg-ab-danger/10`.
   - Right pane:
     - Source step: buttons, template search, category chips, template grid (`grid-cols-2 @xl:3 @4xl:4`, `aspect-[9/16]`), "Show N more", "From your Avatar studio".
     - Edit step tabs: Template (when a scene is loaded), Filters, Text, Captions, Music, Edit, Post.
     - Full-screen busy overlay `z-[60]` with % progress.
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Upload / Record (`getUserMedia` 720×1280 + audio, `MediaRecorder` webm) / Cancel | — | LOCAL |
| Templates (`ABReel.SCENES`) | Usage and preference learning in `LS ab_tpl_pref` | LOCAL |
| Edit: filters and intensity, fx, text overlays (drag, size, color, style), captions (manual, auto-timed 5-word chunks), music (built-in tracks or custom audio file), volume mix, trim, speed, adjustments | Canvas engine `window.ABReel` | LOCAL |
| Post beam | Safety gate over caption and overlay text. `export()` (canvas recording). `uploadMedia`. `createTransmission({content: caption + " #Beams #beam", mediaUrls:[url], visibility:'public'})`. Navigates to `/beams` | REAL-DATA |
| Save to device | Export, then download | LOCAL |
| Start over | Reset | LOCAL |

4. **Data:** `profile-images` storage, `transmissions`.
5. **Gaps:**
   - Server transcoding and thumbnails.
   - Upload size and duration limits (none enforced).
   - Drafts.
   - Licensed music library.
   - Audience selection (always public).
   - Resumable upload.
   - Background export on mobile.

---

## 21. `/create`: Post Studio (M:1536-1561; S:5102-5146)

1. **Purpose:** an Instagram-style multi-media post editor.
2. **Layout:**
   - Sticky header: back and "Create post".
   - Dropzone `m-4 rounded-3xl border-2 border-dashed border-ab-line2 px-6 py-16` with "Drag photos and videos here", "Up to 10 per post", Select from device, Text only.
   - Editor grid `@3xl:grid-cols-[1fr_380px]`: preview `max-w-[520px]` with an aspect frame (1:1 / 4:5 / 16:9 / 9:16), a thumbnail strip of 64px tiles with remove, and add-more.
   - Tabs Crop / Filters / Adjust / Details. **Details has no panel.**
   - Panels: crop sliders, a 4-column grid of 16 filters, 5 adjust sliders.
   - Details card: caption (2200 counter), emoji row, suggested tags, location, tag people, audience chips, progress bar, Share post, "Make a beam instead".
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Add files (picker, drop) | Images or video, max 10, blob URLs | LOCAL |
| Crop / filters / adjust | CSS filters for preview, canvas render on share | LOCAL |
| Suggested tags | Top tags from loaded posts | Derived |
| Location | Geolocation lat,lng | LOCAL |
| Tag people | Searches `state.x.people`, which is **only loaded if `/follow`, `/calls`, share or new-chat ran first**, so suggestions are usually empty | REAL-DATA (bug) |
| Audience (public / followers / circle) | `circle` is not a visibility the feed knows | REAL-DATA write, unenforced |
| Share post | Safety gate. Each image is rendered to a 1080-wide JPEG at 0.92 and uploaded, videos are uploaded raw. Then `createTransmission` with the body plus "with @x" plus "📍 place", and `mediaUrls`. Toast "+10 Starseeds" | REAL-DATA |
| "Text only" | Sets `tab: details` with no items, but the editor renders only when items exist, so **nothing happens** | DEAD |
| Reorder (`left`) | Exists in the VM, no UI | DEAD |

4. **Data:** storage, `transmissions`.
5. **Gaps:**
   - Tagged people should be real mentions with notifications, not text.
   - Real places.
   - Alt text.
   - Per-image alt and crop metadata stored server-side.
   - Video trim.
   - Drafts.
   - Fix text-only and Details.

---

## 22. `/safety` (M:1563-1577; S:5089-5101; `ab-safety.js`)

1. **Purpose:** community rules, how moderation works, appeals, and an admin moderation console.
2. **Layout:** sticky header with back. Sections (`space-y-8 p-4`): Rules grid (`sm:grid-cols-2`, cards `rounded-2xl border bg-ab-surf p-4`, 40px icon circle), How it works (4 numbered steps), Appeal textarea plus button, and the admin "Moderation" panel (stats grid, Held for review with Approve/Remove, Recent actions with colored chips, Appeals).
3. **Interactive:**

| Element | Behavior | Tag |
|---|---|---|
| Rules (6) / steps (4) | Hard-coded copy | Static |
| Pre-post scan | `ABSafety.gate` wraps `createTransmission`: regex scoring for terrorism, threat, incitement, glorification, graphic. Allow under 40, review 40–69, block 70 and up. 3 blocks in 24h pauses posting for 1h | LOCAL-ONLY (client regex) |
| Send appeal | At least 10 chars, `LS ab_appeals` | LOCAL-ONLY |
| Admin panel | Shown when **`profile.handle === "founder"`** | LOCAL check (hard-coded) |
| Admin: Approve | Publishes the held post via raw `createTransmission` | REAL-DATA |
| Admin: Remove, held queue, log, appeals, strikes, reports | All localStorage on the **current device only** (`ab_held`, `ab_modlog`, `ab_appeals`, `ab_strikes`, `ab_reports`) | LOCAL-ONLY |

4. **Data:** none server-side, except the approved post.
5. **Gaps:**
   - A server moderation pipeline: text, image and video classifiers, a shared review queue, reports table, strikes per account, appeals workflow with responses.
   - Admin roles (RBAC).
   - Audit log.
   - Legal: CSAM handling, DSA notice-and-action, transparency.
   - The "after three reports it is hidden for everyone" claim is false (the count is per device).

---

## 23. Also inside lines 1–1578

| Route | Markup | Notes |
|---|---|---|
| `/creator` Creator Studio | M:332-337; S:5819-5822 | 8 tool tiles (Post, Editor, Beam, Space, Avatar, Community, Ali, Campaign), each gated by sign-in. "Your activity" stats come from `state.newPosts` only (this session's optimistic posts, so they show 0 after reload: **MOCK/broken**). Followers reads `user.followers_count`, which does not exist. Program rows link to `/membership` with eligibility text such as "Post 5 times to unlock" (MOCK) |
| `/sound`, `/spaces` | M:338-339 | `dc-import SoundHealing` / `Spaces` (separate files) |
| `/avatar` (photo tab) | M:340 | `dc-import AvatarStudio` with `on-share`, which opens the compose modal with the image |
| 404 | M:2460-2468 | "This page doesn't exist", Search CTA |

---

## 24. Data entities used by this slice

| Entity | Fields used | Ops | Where |
|---|---|---|---|
| `auth` | email, password, session, `options.data{handle, display_name}` | signUp, signInWithPassword, signInWithOtp, signInWithOAuth (stub), signOut, getSession | auth, settings, more |
| `profiles` | id, handle, display_name, species, aura_color, bio, mission, premium, verified, created_at, follower_base, following_base, official, guide | select, update (name/bio, premium, verified **from the client**), insert (`ali`) | everywhere |
| `transmissions` | id, author_id, content (poll and vote markers inline), media_urls[], frequency_tag (StarMessage, Mission, Activation, EarthReport, CosmicArt), parent_id, visibility, resonate/activate/transmit/codex/dissonance_count, created_at | select (feed 70, search ilike, profile, thread, count), insert, update(content), delete | feed, card, explore, studio, beams, create, ali |
| `reactions` | user_id, transmission_id, type (resonate, transmit = repost, codex = bookmark) | toggle insert/delete | card, bookmarks |
| `follows` | follower_id, following_id | select (graph 5000), insert, delete | follow everywhere |
| `notifications` | user_id, actor_id, type, payload jsonb, read | select (30), update(read), insert (messages) | bell, page |
| `conversations` / `conversation_members` / `messages` / `user_keys` | see §11 | full CRUD | messages |
| `calls` | caller_id, callee_id, kind, status, answered_at, ended_at, duration | insert, update, select | calls |
| `ai_messages` | user_id, role, content | insert, select, delete-all | ali |
| `ad_campaigns` / `ad_events` | see §18 | CRUD, insert | ads, feed |
| `channels` / `channel_members` | see §10 | select, upsert, delete | dead channels block |
| Storage `profile-images` | path `{uid}/studio/{ts}-{rand}.{ext}`, public URL | upload, getPublicUrl | composer, studio, beams, create |
| Realtime | `alienbook:presence` (presence), `feed:transmissions-*` (postgres_changes on transmissions), `ab-msgs` (messages INSERT), `ab-typing` (broadcast), `ab-calls` (broadcast signaling) | — | — |
| RPCs | **None.** No `.rpc()` calls anywhere. All counters and notifications are "triggers" faked in `ab-localdb.js` (`after()`) | — | — |
| External HTTP | `/api/ali-image`, `/api/ali-video`, `/api/dna-portrait` (via NW), Giphy and Tenor, BytePlus Seedance (`ark.ap-southeast.bytepluses.com`, dead tab), `window.claude.complete` | — | — |

Repo migrations in the extract (`supabase/migrations/20261031_avatar_studio.sql`) cover only the avatar studio. **No schema exists for any table above.**

## 25. localStorage and sessionStorage keys in this slice (all LOCAL-ONLY state)

- Theme and onboarding: `alienbook_theme`, `alienbook_karmic_onboarded`.
- Social graph and reactions: `alienbook_following`, `alienbook_resonated`, `alienbook_reposted`, `alienbook_bookmarks`, `alienbook_muted`, `alienbook_blocked`, `alienbook_hiddenPosts`, `alienbook_mutedTopics`, `alienbook_polls`, `post_views_<id>`.
- Interest model and history: `ab_interest`, `ab_history`, `ab_news_hidden`.
- Composer and stories: `ab_scheduled`, `ab_my_story`, `ab_story_seen`, `ab_story_liked`.
- Beams: `ab_seen_beams`, `ab_shares`, `ab_tpl_pref`.
- Studio and avatar: `ab_av_photo`, `ab_av_done`, `alienbook_creations`, `alienbook_dna_portrait`, `alienbook_dna_species`, `alienbook_dna_real`, `ab_stage`, `ab_videos`, `ab_seed_key`, `ab_seed_proxy`, `ab_seed_model`.
- Membership and karma: `ab_premium`, `ab_verified`, `alienbook_karma_local`.
- Ads: `ab_ad_meta`.
- New World practice: `ab_light`, `ab_light_day`, `ab_streak`, `ab_intent`.
- Auth and seed: `alienbook_last_email`, `ab_founder`, `ab_bonus`.
- Safety: `ab_held`, `ab_modlog`, `ab_appeals`, `ab_strikes`, `ab_reports`.
- E2EE: `ab_pt_v1:<uid>` (plaintext cache).
- sessionStorage: `ab_oracle_previews`.

## 26. Fabricated and mock data inventory (remove or replace before production)

1. `ab-localdb.js` seeds:
   - 300 fake community users (`seedCommunity`).
   - Generated posts in several themed sets (`seedTruth`, `seedMysteries`, `seedAwaken`, `seedValue`, `seedDeep`).
   - Fake replies ("Sent this to my sister…", `boostReplies`).
   - Guide accounts and replies.
   - Dating profiles and communities.
   - The official "Alienbook Team" editorial posts built from lesson excerpts.
2. Engagement inflation:
   - `normalizeEngagement` sets likes, reposts and saves from hash formulas.
   - `follower_base` / `following_base` add up to 2.48M followers to team accounts (alienbook 2,480,000; ali 1,860,000; founder 1,270,000…) and scaled audiences to seeded users. Profile counts add these bases.
3. Auto-login as `founder` (verified, gold, 2M stars, Safety admin) for every first-time visitor. Also sets `ab_verified=true` for the viewer, which hides ads and "Get verified".
4. Live and activity numbers:
   - `simOnline()` (~10.4k sine-wave "online").
   - `live` counter starting at 1,428,934, incremented randomly every 2.2s ("acts of light").
   - Post view counts (likes × 22–60).
   - Story "Seen by N".
5. Fake "stories" built from posts. Fake "kin" beams with fake members, likes and replies. Hard-coded "circles" events.
6. Reward and status toasts with no backing: "+10 Starseeds", "+1 Karmic Flow", "Pinned to your profile", "Reply sent", "Saved to this device", "Liked on this device".
7. Ad spend, reach and click estimates. Membership/verified tiers set from the client with no billing ("Billing connects later").
8. Hero claims "No fake numbers" and "Encrypted by default", and Safety's "hidden for everyone after three reports".

---

## Top 15 production gaps in this slice

1. **No real backend authorization.** Everything is client-side writes to an in-browser DB. Production needs RLS for every table: post visibility (public, followers, channel, circle is never enforced), chat membership, ad ownership, `profiles.premium/verified`, which the client currently self-grants, and conversation admin actions.
2. **Kill the seed and fabrication layer:** auto-login as founder, 300 fake users, generated replies, inflated likes, `follower_base`, fake online and light counters, fake view counts, fake kin beams and stories. These contradict the "No fake numbers" promise.
3. **Server feed and pagination.** Today it is one fetch of 70 rows, ranked and filtered (mutes, blocks, reports) in the browser. Needs a cursor-paginated ranked feed API, real trending, and real impressions.
4. **Moderation is localStorage regex.** Safety gating, holds, strikes, reports and appeals are per-device. The admin is `handle === "founder"`. Needs a server pipeline, a shared queue, RBAC and an audit log.
5. **Avatars never persist server-side.** "Use as profile" writes only localStorage, so no other user sees anyone's avatar. Studio creations are data URLs in LS.
6. **Secrets and AI in the client.** Ali runs on `window.claude.complete` (artifact-only). Image and video APIs have no server. Studio and Seedance accept user API keys stored in LS. A public Giphy beta key is used. The `@ali` replies are posted by the client as the Ali account.
7. **Notifications:** loaded once (30 rows), no realtime, no badge in the rail, rows don't deep-link to the post, type mismatch (`resonance` vs `resonate`), no grouping, preferences or push.
8. **Guest experience:** PublicHome and the Guest gate are dead, `FREE_LIMIT` is unenforced, and the Ali 3-message guest cap is sessionStorage. Decide the guest policy and enforce it server-side.
9. **Polls and votes are content hacks** (`⟦poll …⟧`, `⟦vote N⟧` reply rows). They need real tables with a one-vote-per-user constraint and expiry.
10. **Stories don't exist as a feature.** Your own story is LS-only and invisible to others, others' "stories" are repackaged posts, and replies go nowhere.
11. **Chat hardening:** invite code = raw conversation UUID, admin checks only in the UI, client-run TTL deletion, plaintext cache in LS (`ab_pt_v1`), media as data URLs in the payload, Send hidden for file-only messages, no message pagination or delete.
12. **Ads have no billing, review or ownership checks.** Campaigns go live instantly, and anyone can pause or delete any campaign. Metrics read the full events table. Estimates are fake.
13. **Settings is a stub.** No password or email change, account deletion, data export, notification or privacy settings, or server-side mute/block lists (the `mutes`/`blocks` tables exist but are unused). The theme lives only in the rail.
14. **Broken or dead UI to resolve:**
    - Compose modal: no image preview, image button dead off-feed, "Drafts" dead.
    - Explore: hero `showHero:false` dead, and the "#new-world" anchor goes to the 404 page.
    - Studio: Stage, ID Card, Video, Library and Community tabs unreachable; `ri` undefined; empty modes.
    - Post Studio: "Text only" and Details dead.
    - Dead blocks: the `/channels` list, the legacy wizard, the karmic banner.
    - Ali "Private" saves anyway.
    - Bookmarks "Clear all" doesn't clear the server, and the header shows a handle instead of a count.
    - Trending rows don't carry the tag.
    - Creator stats read session-only data.
    - Tag-people suggestions are empty unless people were loaded elsewhere.
15. **Media pipeline:** uploads go to one `profile-images` bucket at `{uid}/studio/…` with no size or duration enforcement server-side, no transcoding, thumbnails, HLS or alt text, and beams are just posts tagged `#beam`. Calls need TURN plus private signaling (the current broadcast reaches every client).
