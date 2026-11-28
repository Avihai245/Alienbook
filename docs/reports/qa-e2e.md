# QA — end-to-end scenarios, crawl and product gaps

Independent QA pass for the review council (2026-11-28/29, local stack only: app `http://localhost:3000`
on `next dev`, Supabase `127.0.0.1:54321`, Postgres `:54322`). Production was not touched.

**Build under test:** `main` from `4efbaed` through `ae39d05` plus uncommitted WIP. Other council members
changed `src/` and applied migration `20261129000820_security_hardening.sql` **while this pass was running**.
Two bugs I found (QA-01, QA-03) were fixed by that work mid-run; I re-verified both against the live DB
and turned their `test.fail()` specs into regression tests. Every other result below was re-checked against
the final state.

**Artifacts**
- `e2e/scenarios.spec.ts`: 38 tests, one per scenario. Each test creates its own beings and content
  (unique per-run stamp) and deletes the beings in `afterAll`. Open bugs are marked `test.fail()` with the
  bug id; when a fix lands, Playwright reports "expected to fail, but passed" so it can be flipped.
- `e2e/qa-helpers.ts`: `newUser()` (GoTrue signup, marked `is_test`), `sql()` (psql as postgres; refuses
  non-local URLs), `rpc()`, `restCall()`, `post()`, `uiSignIn()`.
- Run: `E2E_SUPABASE_URL=… E2E_SUPABASE_ANON_KEY=… npx playwright test e2e/scenarios.spec.ts --project=desktop --trace off`
  (needs `psql` on PATH). The DM scenario uses two fresh beings instead of alice/bob, so the shared
  accounts keep their device keys (E2EE keys are per device, see QA-06).

## 1. Scenario results

**Totals: 39 scenarios: 34 PASS, 2 FAIL (open bugs), 2 FIXED during review (were FAIL), 1 PASS with a product gap.**
Final full run of `core.spec.ts` + `scenarios.spec.ts`: see §1.1.

| # | Scenario | Result | Evidence |
|---|---|---|---|
| S01 | Sign-up → onboarding (lineage, aura, identity, tune-in) → feed | PASS | UI flow; DB `onboarding_complete=true`, `species=arcturian` |
| S02 | Login / logout: no private data after logout or after **Back** ×3; `/bookmarks`, `/notifications`, `/messages`, `/settings/*` revisited | PASS | Session key removed from `localStorage`; seeded codex post and "followed you" never re-render |
| S03 | Edit profile: name, bio, website, extra link, avatar upload | PASS | Reload shows all fields; DB `avatar_url` under `profile-images`, `links` JSON saved |
| S04 | Create text, image, followers-only and Burst posts | PASS | DB rows: `post_type` image with 1 media URL, `visibility=followers`, `is_burst=true` |
| S04b | Create a **poll** | **FIXED during review** (was **FAIL**, P1 QA-01) | Before 000820: `rpc/create_poll` returned 403 `permission denied for table transmissions`; `polls` table had 0 rows ever. Now PASS (regression test) |
| S05 | Follower sees posts in feed/profile; stranger and guest do not see followers-only | PASS | UI (profile, Following tab, `/post/<id>` → "This post is unavailable") plus REST matrix: direct select, `get_thread`, `search`, hashtag feed, profile feed, trending, reply/react/codex/quote all denied |
| S06 | Reply + nested reply, "Show 1 reply" expands | PASS | `reply_count` root=1, L1 `root_id`=root |
| S07 | Resonate on/off, pick 🔥 from the glyph picker | PASS | `reactions.variant=ignite`, `resonate_count=1` |
| S07b | **Change** an existing glyph (🔥 → 🌌) | **FAIL** (QA-02) | Variant stays `ignite`; the UI snaps back to 🔥 |
| S08 | Repost (transmit) and quote | PASS | `transmit_count=1`; quote row `quote_of=<id>`; quote card embeds the original |
| S09 | Codex/bookmark shows in Bookmarks; author can't see who saved | PASS | Author REST read of codex reactions → `[]` |
| S10 | Activate from the post menu | PASS | `activate_count=1` |
| S11 | "Not interested" hides the post now and after reload (Following feed) | PASS | `dissonance` row; card absent after reload |
| S12 | Follow / unfollow from a profile | PASS | `follows` row created and removed |
| S13 | Protected account: toggle → request → approve → requester sees posts | PASS | `is_protected=true`; "Requested"; Approve in `/follow?tab=requests`; `follow_accept` notification |
| S14 | Notifications: follow, reply, mention, reaction (🌌), quote, repost; Mark all as read | PASS | All six rows render; unread count goes to 0; nav badge clears |
| S15 | DM: message request → accept → reply; ciphertext only; block from chat stops messaging | PASS (+ product gap QA-06) | Plaintext absent from `messages.ciphertext`; `start_conversation` after block → 403; "You can't reply to this conversation" |
| S16 | Block hides content both ways (post, profile, search) | PASS | Both directions "This post is unavailable"; REST: follows removed, follow and DM → 403 |
| S17 | Report a post → `reports` row (staff queue); author can't read it | PASS | `spam/open/target_owner_id=author` |
| S17b | Cannot report a post you can't see | **FIXED during review** (was **FAIL**, QA-03) | Before 000820: `report_content` accepted any UUID and invisible posts (`{"ok":true}`); 3 fresh accounts could auto-hide a followers-only post. Now 22023 "report target not found", and auto-hide counts only established reporters |
| S18 | REST: another being's private data | PASS | 15 tables probed as a stranger (privacy_settings, notification_preferences, notifications, messages, conversations, members, codex/dissonance reactions, mutes, blocks, follow_requests, poll_votes, reports, revisions, user_roles) → only own rows. Private `profiles` columns → 403. Manual sweep of all 37 user tables found nothing |
| S19 | REST: edit/delete another's post; forge counters/timestamps/author/moderation | PASS | PATCH/DELETE on another's post → 0 rows; `delete_transmission` → 403; PATCH of `resonate_count`, `reply_count`, `created_at`, `author_id`, `moderation_state`, `deleted_at` → 403; client `created_at` ignored |
| S20 | Community join → post → leave; non-member can't post | PASS | Membership row added and removed; post after leaving → 403 |
| S21 | Academy: start a free course, complete a lesson, progress persists | PASS | `lesson_progress` row; "Completed" check after reload |
| S22 | Search beings/posts/#hashtags/communities; "Show me in search" off | PASS | Hidden being absent from `search` RPC and Explore; direct profile link still works |
| S23 | Muted word hides matching posts (feed + search) | PASS | |
| S24 | Settings: notification pref (mentions off) and who-can-reply take effect | PASS | No mention notification; stranger's reply → 403; radio persists after reload |
| S25 | Data export downloads JSON with own data and no one else's | PASS | |
| S26 | Change password: old password rejected, new one signs in | PASS (see QA-08) | |
| S27 | 390 px: 18 main screens, no horizontal scroll; mobile FAB → Create sheet → post | PASS | `scrollWidth - innerWidth ≤ 1` on all routes, including a post with an 80-character unbroken token |
| S28 | Direct link **and** hard refresh: `/post/<id>`, `/profile/<h>`, followers, following, `/communities/<slug>`, `/channels/<id>`, `/channels/<id>/<lesson>`, `/messages/<id>`, settings, hashtag explore, legal | PASS | 22 loads, all HTTP 200 with content, no 404 page |
| S29 | Offline while posting: error shown, text kept, retry posts exactly once | PASS | 1 row |
| S30 | Offline while reacting: optimistic state rolls back with "Couldn't update"; retry works | PASS | |
| S30b | Offline bookmark/repost/"not interested" must not claim success | **FAIL** (QA-04) | Shows "Couldn't update" **and** "Saved to your Codex" |
| S31 | 20 parallel `toggle_reaction` calls (same being, same post) | PASS | 20×200; `resonate_count` = reaction rows (≤1). Manual runs: 20 toggles → 1/1; 20×`on` → 1/1; 20 mixed on/off → 0/0; 21 parallel codex from 3 beings → 3/3 |
| S32 | Automation insert as `postgres` with `created_at = now()-3h` | PASS | Appears without redeploy: `/post/<id>` (SSR HTML contains the text), hashtag page, demo profile, `get_feed('latest')` |
| S33 | Edit own post: text updated, "Edited" label, revision row | PASS | `edit_count=1`, one `transmission_revisions` row (000820 notes edits were also broken before) |
| S34 | Delete own reply: thread stays consistent | PASS | Parent `reply_count` back to 0 |
| — | Existing `core.spec.ts` (6 tests) | see §1.1 | |
| — | E2EE on a second device of the same being (script) | Works as designed; **product gap** (QA-06) | Device 2: "Set up encryption on this device"; afterwards **all earlier messages, including your own, show "Can't decrypt this message on this device"**; device 1 then shows "can no longer read new messages" |
| — | Link preview (Edge Function) | BLOCKED | `functions/v1/link-preview` → 422 `unavailable` (no outbound network in the sandbox); not verifiable locally |

### 1.1 Final full run
FINAL_RUN_PLACEHOLDER

## 2. Crawl findings

**Route crawl:** all 57 `page.tsx` routes (75 URLs, including bogus slugs) as a guest and as a signed-in being, at 1440 px.
- HTTP: every route returns 200, except the intended 404s (`/settings/bogus`, `/legal/bogus`, unknown route), which render the designed "This page doesn't exist" page.
- Console errors / page errors: **none**, apart from the browser's own "Failed to load resource 404" line on those 404 pages. **No 4xx/5xx** API responses on any route.
- Horizontal overflow at 1440 px: none. At 390 px: none on 18 main screens (S27).
- Signed-out states: `/notifications`, `/messages`, `/bookmarks`, `/profile`, `/settings/*`, `/invite`, `/dating`, `/calls`, `/safety/appeal` all show a designed "Sign in to …" empty state. `/onboarding` redirects to `/auth?next=/onboarding`.
- `/admin/*` as guest or non-staff renders "This page doesn't exist" with **HTTP 200** (soft 404, QA-19).
- Honest "not available" states are in place for Ali, Ads, Calls, Spaces and Premium ("coming soon" / waitlist); none simulates success.
- **Legal pages are drafts** on every policy (QA-05).

**Click crawl:** 101 visible buttons and tabs clicked on 16 main screens, with destructive actions skipped: feed, post, own and other profiles, explore, notifications, communities list and detail, bookmarks, messages, settings, privacy, notification settings, channels, follow, more. 251 internal links requested.
- **Dead buttons: 0 confirmed.** The crawler flagged 17, and each turned out on manual check to be a tab that was already selected, a theme toggle (changes `<html data-theme>`), a file chooser, or a pressed-state toggle. For example, community "See all" switches to the Members tab correctly.
- **Broken internal links: 0.**
- Scenario specs exercise every primary action button on these screens (post, reply, react, repost, quote, codex, activate, menu items, follow, block, report, join/leave, settings switches, export, password).

**Accessibility** (axe-core, WCAG 2 A/AA, serious and critical only, 10 screens): 0 on auth, guest feed, post, notifications, messages, privacy, explore and community. Two minor issues:
- "Get verified" button contrast: white on `#1d9bf0` (`src/features/feed/RightRail.tsx`).
- Hashtag links in profile bios and posts are told apart by color only (`link-in-text-block`).

Also, from code and the UI:
- The glyph picker opens on hover only (QA-09).
- Single images get `alt=""` and there is no alt-text input (QA-15).
- The account chip has no accessible name at 768–1279 px (QA-16).
- Edit-profile link inputs are labelled by placeholder only (QA-17).
- A "Skip to content" link was added during the review (present in the final snapshots).

**Loading, empty and error states:** present and designed for feed, post ("This post is unavailable" / "The signal dropped … Retry"), messages, notifications and settings.
- Thread replies: if the load fails, the spinner never stops (QA-12).
- Profile: a network error shows "This account doesn't exist" (QA-11).
- Starting the app with a flaky connection shows the signed-out shell ("Guest") and does not recover until reload (QA-10).

## 3. Product gaps vs X / Threads / Facebook

**Present and working** (verified):
- Pinned posts (REST + `get_profile.pinned_id`).
- Share menu: copy link, send in DM, share to X and others.
- Hashtag pages (`/explore?q=%23tag`), including Unicode tags after the review's parser change.
- Follower and following lists; protected accounts.
- Delete own replies (tombstones).
- Report posts, users (profile menu) and DM messages; block and report from a DM request and from chat info.
- Unread badges (notifications, chat); "See N new transmissions" pill.
- Muted words and beings; who-can-reply / mention / DM settings.
- Data export, account deletion, TOTP 2FA, edit post with an "Edited" label.
- Likes tab is private (owner only).

| Gap | Today | Class |
|---|---|---|
| Multi-device DMs (phone + laptop) | One device key per being; history unreadable on any other device; the previous device is locked out (QA-06) | **MUST-HAVE** |
| Final legal documents | Draft banner with `[Operator legal name]`-style placeholders on all 6 policies (QA-05) | **MUST-HAVE** (owner/legal) |
| @mention autocomplete in the composer | None (`Composer.tsx` has no suggestion list); users must type exact handles, and a typo notifies nobody | **MUST-HAVE** |
| Image alt text | No input; single images render `alt=""` | **MUST-HAVE** (accessibility baseline on all three networks) |
| Any out-of-app notification (web push, email digest, PWA) | "Alienbook doesn't send push or email notifications yet"; no manifest, no service worker | **MUST-HAVE** for retention (at least email or web push) |
| Reaction picker usable on touch and keyboard | Hover-only (QA-09) | **MUST-HAVE** (most traffic is mobile) |
| Re-authentication for password and email change | Not required (QA-08) | **MUST-HAVE** (security hygiene) |
| Notification grouping ("Ari and 4 others resonated") | One row per event (dedupe only for the same actor) | NICE-TO-HAVE (needed at scale) |
| Edit history visible to readers | "Edited <date>" only; revisions are author/staff-only | NICE-TO-HAVE (trust: an edit can change a quoted/reposted post's meaning within 24h) |
| Drafts (keep composer text on close/navigation) | Text is lost | NICE-TO-HAVE |
| Scheduled posts | None | NICE-TO-HAVE |
| Thread composer (multi-part post) | None | NICE-TO-HAVE |
| Per-post reply controls | Account-wide `who_can_reply` only | NICE-TO-HAVE |
| Native share sheet (`navigator.share`) for posts | Used only for communities | NICE-TO-HAVE |
| Pull-to-refresh on mobile | None (the "new transmissions" pill covers part of it) | NICE-TO-HAVE |
| Root-author notification for replies deeper in their thread | Only the direct parent's author is notified | NICE-TO-HAVE |
| Lists / custom feeds | Tables `lists`, `list_members`, `custom_feeds` exist; no UI | NICE-TO-HAVE |
| GIF picker, translation, bookmark folders | None | NICE-TO-HAVE |
| "You're blocked" profile state | Profile looks normal with an empty feed (QA-13) | NICE-TO-HAVE |

## 4. Bug list (prioritized)

### P1: blocks launch
| ID | Bug | Repro | Likely fix location |
|---|---|---|---|
| QA-01 | ~~Polls cannot be created; the post is published without its poll and the UI says "Couldn't send"~~ **FIXED during review** (000820, verified: REST + S04b) | Composer → Add poll → 2 choices → Post → toast "Couldn't send"; `create_poll` 403; orphan text post remains | `supabase/migrations/20261129000820_security_hardening.sql` (`create_poll` is now SECURITY DEFINER). The non-atomic flow remains: QA-07 |
| QA-05 | Legal pages are unpublished drafts with placeholders, linked from sign-up consent | Open `/legal/terms` (and privacy, community-guidelines, cookies, copyright, minors) → "Draft — requires legal review before publication. Bracketed values such as [Operator legal name] are placeholders." | `src/features/legal/docs.ts` (fill in `[Operator legal name]`, `[AWS region]`, `[Email delivery provider]` …) and remove `DraftBanner` in `src/features/legal/LegalPage.tsx`. Owner/legal action |
| QA-06 | DMs work on one device only: a second browser or phone makes all history unreadable there (even your own messages) and locks the first device out of new messages | Sign in as A in two browsers; send a DM from browser 1; open it in browser 2 → "Set up encryption on this device"; after setup every earlier bubble reads "Can't decrypt this message on this device"; browser 1 now shows "can no longer read new messages" | `src/features/messaging/useDeviceKey.tsx`, `crypto.ts`, `keystore.ts`; `user_keys` (one key per user). Options: per-device keys with sender fan-out (Signal-style linked devices) or a passphrase-encrypted key backup (Messenger/WhatsApp style). Product decision needed before launch |

### P2
| ID | Bug | Repro | Likely fix location |
|---|---|---|---|
| QA-02 | Changing an existing glyph reaction is ignored | Resonate with 🔥, hover Resonate, pick 🌌 → UI snaps back to 🔥; DB variant stays `ignite`. `toggle_reaction(_on=>true, _variant=>'awe')` with an existing row is a no-op (only `_on => null` updates the variant) | `public.toggle_reaction` (new migration): when the row exists, `_on = true`, `_type = 'resonate'` and the variant differs, `update … set variant`. Or send `_on: null` from `TransmissionCard.tsx` (glyph picker `onClick`) |
| QA-04 | Success toast after a failed reaction; "Not interested" hides the card even if nothing was saved | Go offline → Save to Codex → toasts "Couldn't update" **and** "Saved to your Codex". Same pattern: Repost ("↩ Transmission reposted…"), "Not interested" (`setHidden(true)`) | `src/features/posts/TransmissionCard.tsx`: `react()` catches its own error; make it return `false`/rethrow and gate the toasts on lines ~144 (dissonance), ~291 (transmit), ~319 (codex) |
| QA-07 | Post and poll are created in two requests; any `create_poll` failure (rate limit, dropped connection, validation) leaves a published poll-less post while the UI says "Couldn't send" and keeps the text, so retrying duplicates the post (observed while QA-01 was live) | Make `create_poll` fail (e.g. offline between the two calls, or 5 identical options) → orphan post + error | `src/features/posts/Composer.tsx` `submit()` + `src/lib/api.ts`: one RPC that inserts the transmission and the poll in one transaction, or delete the transmission when `createPoll` fails |
| QA-08 | Password (and email) change does not ask for the current password or a recent re-auth; anyone with an unlocked session can take over the account | `/settings/account` → New password ×2 → "Password changed" (S26) | `src/features/settings/AccountSettings.tsx`; enable GoTrue `secure_password_change` (the UI already supports the nonce flow) and/or require `signInWithPassword` with the current password first |
| QA-09 | Glyph picker only opens on mouse hover (450 ms): touch and keyboard users can only send ✦ | Tap or Tab to Resonate: no way to choose 🔥/🌌/😆 | `TransmissionCard.tsx` (~L295): open on long-press / `contextmenu` and on focus + ArrowUp; give menu items `aria-label` (Ignite, Awe, Laugh) |

### P3
| ID | Bug | Repro | Likely fix location |
|---|---|---|---|
| QA-03 | ~~`report_content` accepted invisible or non-existent targets; 3 new accounts could auto-hide any post~~ **FIXED during review** (000820: visibility check + `is_established_reporter`; S17b now a regression test) | — | — |
| QA-10 | A flaky network at app start shows the signed-out shell ("Guest / Sign in to join") and does not recover when the connection returns; the session is still in storage, and only a reload fixes it | Load `/notifications`, go offline at first byte, wait, go online → still "Guest"; reload → signed in | `src/features/auth/AuthProvider.tsx`: don't treat a failed `get_my_profile` as signed-out; retry on `online`/`focus`; show an offline banner |
| QA-11 | *(code review)* A network error on a profile shows "This account doesn't exist" | Offline → open `/profile/alice` | `src/features/profiles/ProfileView.tsx` L41 `getProfile(...).catch(() => setP(null))` → separate error state with Retry |
| QA-12 | *(code review)* If loading thread replies fails, the spinner never stops | Go offline after the root loads | `src/features/thread/PostDetail.tsx` `Replies.load` (`try/finally` with no `catch`, `items` stays `null`) |
| QA-13 | A viewer blocked by the profile owner sees a normal profile (Follow, Message, empty feed); Follow errors "cannot follow this being" | dave blocks bob → bob opens `/profile/dave` → `viewer.can_view_posts: true`, `blocked: false` | `public.get_profile` (expose `blocked_by`), `ProfileView.tsx` ("You're blocked" state) |
| QA-14 | Deleting several interlinked beings in **one** SQL statement fails (`transmissions_author_id_fkey` from `transmissions_after_delete` updating `reply_count`). Single deletes and `delete_my_account` work | `delete from auth.users where id in (A, B)` where B replied to A and A replied back | `private.transmissions_after_delete` / `private.profiles_before_delete` (skip parent counter updates whose author is being deleted). Affects admin bulk tooling and cleanup scripts only |
| QA-15 | *(code review)* Single-image posts render `alt=""`; no alt-text input | Post one image; screen readers skip it | `Composer.tsx` (alt field per media → new column), `TransmissionCard.tsx` ~L250 |
| QA-16 | *(code review)* The nav account chip has no accessible name at 768–1279 px (avatar `alt=""`, name hidden below `xl`) | Resize to 1024 px; inspect the chip button | `src/components/shell/AppShell.tsx` ~L91: `aria-label={`Account menu for @${handle}`}` |
| QA-17 | *(code review)* Edit profile: link Label/URL inputs have placeholder-only labels | Edit profile → Add link | `src/features/profiles/EditProfileDialog.tsx` ~L98–99 (`aria-label`) |
| QA-18 | axe: "Get verified" button contrast; hashtag links distinguishable by color only | axe on `/feed`, `/profile/alice` | `src/features/feed/RightRail.tsx`; hashtag `<Link>` in `TransmissionCard.tsx` (underline or weight) |
| QA-19 | `/admin/*` for non-staff returns HTTP 200 with the 404 page (soft 404) | `curl -I /admin` | `src/app/(app)/admin/*` (call `notFound()` server-side, or keep masking but send 404) |
| QA-20 | An address like `support@bob.com` creates a mention **and a "mentioned you" notification** for @bob, though the client (after the review's `text.ts` change) no longer renders it as a mention | Post "write to support@bob.com" → bob notified; `mentions` row | Mention regex in `private.transmissions_after_insert` (`'@([A-Za-z0-9_]{2,30})'`): add the same "not preceded by a word char or dot" guard as the hashtag regex and `src/lib/text.ts` |

## 5. Notes for the lead
- Fixed during the review and verified: QA-01 (polls) and QA-03 (report visibility + auto-hide abuse), both by `20261129000820_security_hardening.sql`. S04b and S17b now guard them.
- `test.fail()` specs to flip when fixed: S07b (QA-02) and S30b (QA-04).
- The suite needs `psql` and the local stack. It deletes its beings in `afterAll` (one statement per being because of QA-14). Content by shared accounts (alice/bob/dave) created during this pass was removed.
