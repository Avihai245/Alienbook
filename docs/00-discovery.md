# 00 — Discovery & mapping (Phase 0)

Date: 2026-11-28. Sources: handoff ZIP (`alienboook-handoff.zip`, 270 files), Supabase project `alienbook`
(`ubkpgylpykejjeserkev`), GitHub repo `Avihai245/Alienbook`, AWS Amplify (no access from this environment).

Detailed per-screen inventories with exact class strings, line numbers and REAL/LOCAL/MOCK/DEAD tags:
- `docs/zip-inventory/A-shell-feed-social.md` — shell, feed, card, studio, explore, bookmarks, notifications, messages, settings, follow, calls, Ali, history, more, ads, beams, create, safety.
- `docs/zip-inventory/B-communities-profile-card-premium.md` — communities, dating, shop, creators, invite, membership, games, karma, Academy, avatar, species, post, profile, both transmission cards.
- `docs/zip-inventory/C-modules-engine-assets.md` — every `ab-*.js` module, `ab-localdb.js` tables and seeds, engine, avatar, handoff APIs, other prototypes, design system, assets, secrets check.

## 1. Starting state
| Area | Finding |
|---|---|
| Repository | `Avihai245/Alienbook` contained only `README.md`. The ZIP refers to `Avihai245/alienbook-your-cosmic-haven` (TanStack Start); that repo is not accessible from this session. |
| ZIP | A Claude Design prototype. Primary file `Alienbook v2.dc.html` (5,898 lines, ~35 screens) + 26 helper scripts. It renders through a browser-side template runtime, compiles TypeScript with Babel and Tailwind in the browser, and stores everything in a fake in-browser database (`ab-localdb.js`) seeded with ~340 invented users and ~20–30k invented posts. **No screen talks to Supabase** even though the Supabase URL/key are present. |
| Database | 58 public tables, 143 policies, 30 functions, 20 recorded migrations. 62 demo + 5 real profiles (67 auth users), 1,048 posts, 1,165 replies, 848 follows, 9 reactions. 2 storage buckets. No Edge Functions, no pg_cron. |
| Daily automation | Runs outside the database (not pg_cron, not an Edge Function, not a scheduled task on this account). Writes directly over a Postgres connection (no REST traffic) once a day around 14:30 UTC, inserting ~10–25 demo posts/replies with **back-dated `created_at`** and setting large counters on demo posts. It bypasses RLS. |
| Amplify | No `amplify.yml` in the repo and no AWS credentials in this environment → app, branches, domain, env vars and build logs could not be inspected (BLOCKED). |

## 2. Critical security findings at start (all fixed in migrations, see `docs/03-security.md`)
1. `transmissions` SELECT policy `true` → followers-only posts and their replies readable by anyone.
2. Authors could PATCH their own `resonate_count`, `created_at`, `author_id` (counter forgery, back-dating).
3. Any user could join any community as `owner`/`mod` (privilege escalation → delete others' posts).
4. Self-awarded badges, fabricated purchases, free awards, free paid-channel unlocks, self-completed missions.
5. `anon` held INSERT/UPDATE/DELETE/TRUNCATE on every table (RLS was the only barrier).
6. Any user could create notifications addressed to anyone.
7. 24 SECURITY DEFINER functions executable by `anon`; `record_post_view` allowed unlimited view inflation.
8. Profiles exposed wallet balance, invite code, referrer and admin flag to everyone.
9. Deleting a post with replies failed (FK without ON DELETE); deleting an account with replies failed.
10. Poll votes, bookmarks and "not interested" signals exposed who did what.
11. Leaked-password protection disabled in Auth (dashboard setting — see report).

## 3. Mapping lists
### Pages (v2 routes) → production routes
`/` & `/feed` (feed) · `/auth` · `/onboarding` (new) · `/explore` · `/notifications` · `/messages` & `/messages/[id]` · `/ali` · `/channels`, `/channels/[id]`, `/channels/[id]/[lesson]` (Academy) · `/communities`, `/communities/[slug]` · `/beams`, `/beams/create` · `/avatar` · `/sound` · `/spaces` · `/creator`, `/creators` · `/membership` · `/profile`, `/profile/[handle]` (+ followers/following) · `/post/[id]` · `/bookmarks` · `/history` · `/follow` · `/settings` · `/safety` (+ appeal) · `/more` · `/calls` · `/ads` · `/studio` · `/create` · `/games` · `/karma` · `/shop` · `/invite` · `/dating` · `/species` · `/admin/*` (new) · `/legal/*` (new). Dead blocks in the prototype (PublicHome, the old channels list, the legacy wizard) are not reachable in v2 and were not rebuilt as separate routes.

### Components reused from the ZIP
`src/styles.css` + `ab-theme.css` (unchanged tokens), `AlienbookLogo`, `AliMark`, `AlienSpeciesAvatar`, `SpeciesBadge`, `species.ts`, `speciesIdentity.ts`, `useNow.ts` (relative time), tribes (names/colors only), Frequency ladder (`ab-newworld.js`), academy content, games, sound healing, avatar studio options.

### Design rules carried over
Black/White feed themes (`html[data-theme]`), lime accent `#d3f82b`, 14px card radius / pill buttons, system font stack, X-like column (88/275px rail, 600–720px content, 340/380px right rail on the feed), sticky 53px headers, design toasts, empty-state typography (31px extrabold), mobile bottom tabs + compose FAB, `max-width:767px` mobile pass.

### Actions connected vs. not connected in the prototype
Connected to its fake DB: post, reply, resonate, transmit, codex, follow, edit/delete own post, notifications read, profile edit.
Local-only or mock: stories, polls (encoded in text), mute/block/report, bookmarks, history, schedule, views, online count, karma boosts, membership, verification, dating population, Ali (needs `window.claude`), ads impressions, academy unlocks/progress, game scores, avatar "use as profile".
Dead: PublicHome, Drafts, pin, card "Text only", guest gate, several studio tabs.

### Functional gaps identified (and addressed)
Server-side feed/ranking with cursors; RLS visibility; counters integrity; real notifications (triggers); mentions/hashtags; Burst/stories; polls; blocks/mutes/reports server-side; moderation queue, appeals, audit; protected accounts & follow requests; DM requests; account deletion/export; onboarding; password reset; MFA; admin console; analytics; automation monitoring; SEO/OG; security headers; rate limits; media storage limits; link previews.

## 4. Decisions on prototype features that cannot be real without new infrastructure
| Feature | Needs | Decision |
|---|---|---|
| Ali assistant | AI backend + key | Screen kept, honest "not connected" state behind `features.ali` |
| Calls, Spaces | TURN/SFU | Screen kept, "coming soon", no simulated calls/rooms |
| Membership / Verified / buying Starseeds | Payment processor | Screen kept, purchases disabled (waitlist); no client-set premium/verified |
| DNA portraits, TTS/podcasts, script-to-video | AI APIs | Honest unavailable state; no user-supplied API keys |
| Soul Match | Real opt-in users | Rebuilt on real opt-in profiles; the simulated 10,000-member population is removed |
| `ab-life.js` bots posing as humans | — | Not shipped (deceptive) |
