# Architecture & performance review — Alienbook

Independent review council · senior architect / performance engineer · 2026-11-28
Scope: `src/**` (lead foundation + six builder slices), `supabase/migrations/*`, `supabase/rollback/*`.
No source was modified. The local stack was used only for read-only `EXPLAIN` and rolled-back transactions; production was not touched.

---

## 0. Summary verdict

**The foundation is well structured. The read path will not hold at the target scale without the work in P0.**

What is solid:
- One data-access style: typed RPC wrappers and `toAppError`. Authorization lives in Postgres. There are no file-level import cycles (`madge --circular`: 261 files, 0 cycles). Every screen has loading, empty and error states. The E2EE messaging code is the most carefully engineered part of the repo: AAD binding, keyed remounts, and channels that are always cleaned up.
- Every migration except one can be re-run, and the whole rollback chain runs end to end in reverse order (both checked, see §5).

What blocks scale:
1. **Per-row SECURITY DEFINER calls inside RLS** decide the cost of every read RPC. The RPCs are `SECURITY INVOKER`, so the `transmissions` policy runs before the selective predicates of each query. It costs 2–3 plan executions per row the scan touches, measured at about 50–85 µs per row.
2. Several `get_feed` kinds (`following`, `profile_likes`, `hashtag`, `media`, `tag`), plus `search` and `get_bursts`, **scan the whole table or all top-level posts**. They return 30 rows after RLS-checking 1,000–2,200 rows today. At 1M transmissions that is seconds to timeouts (`anon` 3 s, `authenticated` 8 s).
3. **`post_json` runs 7–9 sub-queries per rendered post.** One of them is `count(*)` over `post_views`, which is O(views).
4. **Realtime is O(online users) per write.** Messages and transmissions use unfiltered `postgres_changes` streams. RightRail runs one lookup per event per client. One global presence channel covers every visitor.
5. **Writes are amplified.** One "Resonate" is about 15 statements and 3–4 row writes. The `transmissions` counter update touches 16 indexes, and only 3.8% of those updates are HOT (measured).
6. There are **no unit tests**, including for the E2EE crypto, text parsing and ranking.

Front-end weight is reasonable: 160–250 KB gzip of JS per route. But the Next table under-reports it by about 95 KB, and the heavy modules (games engine, academy content, studio engines) load eagerly. Builder slices duplicate infrastructure: 6 `rpc()` helpers, 13 hand-rolled dialogs, and 2–3 copies each of headers, tab bars, badges, rows and switches.

Finding count: **10 High · 24 Medium · 10 Low.**

---

## 1. Method and evidence

| What | How |
|---|---|
| Cycles, orphans | `npx madge@8.0.0 --circular / --orphans --json` over `src` (tsconfig paths) |
| Unused exports | `npx ts-prune@0.10.3 -p tsconfig.json` |
| Bundle | `NEXT_DIST_DIR=.next-verify npx next build`. No other build was running, only `next dev`. Real per-route JS was computed from `app-build-manifest.json` (root layout + group layouts + page, gzip). The build rewrote `tsconfig.json` (`include += .next-verify/types`); I restored it from a backup. |
| SQL plans | `EXPLAIN (ANALYZE, BUFFERS)` as `authenticated` or `anon` with `request.jwt.claims` (viewer `becoming_star`, who follows 32). Each query was warmed twice before measuring. |
| Per-row function cost | `track_functions=all` plus `pg_stat_get_xact_function_calls()` inside the same transaction, which counts every RLS and helper call made by one RPC call |
| Nested plans | `auto_explain` with `log_nested_statements` (preloaded) and `client_min_messages=notice`; `plan_cache_mode=force_generic_plan` for generic-plan shapes |
| Migrations | Each file re-run inside `BEGIN … ROLLBACK` with `ON_ERROR_STOP`. The full rollback chain (0900 → 0001, with `begin/commit` stripped) was run in one rolled-back transaction. A static forward-reference scan ran across the migration files. |
| Local volume | 2,229 transmissions (1,059 top-level), 848 follows, 8 reactions, 68 profiles. Timings are small in absolute terms. Scale risk is reasoned from plan shape × measured per-row cost. |

Scale model used: 1M transmissions (~500k top-level, about 2.7k/day if spread over a year), 3M follows (median ~30, heavy users 2k+), 2M reactions, ~100k profiles.

---

## 2. Dependency map

Module-level imports, derived from the `madge` graph. `lib`, `components/ui` and `components/brand` are omitted as targets; everything depends on them.

| Module (LOC) | Imports features/components | Imported by |
|---|---|---|
| auth (504) | species | 21 modules (session hub — expected) |
| posts (833) | auth, **components/shell**, safety, species | academy, communities, **components/shell**, creative, discovery, feed, legal, profiles, thread |
| feed (539) | auth, components/shell, karma, posts, presence | academy, communities, creative, discovery, profiles |
| thread (113) | discovery, posts | profiles (only for `BackHeader`) |
| profiles (362) | auth, feed, karma, posts, safety, species, thread | settings (`EditProfileDialog`) |
| species (1,799) | — | **12 modules incl. `components/ui`** (de-facto shared library) |
| discovery (1,685) | auth, feed, karma, **legal**, notifications, posts, species | **legal**, settings, thread |
| legal (674) | auth, **discovery**, posts, safety | discovery |
| settings (923) | auth, discovery (`ui.tsx`), profiles | — |
| communities (1,599) | auth, components/shell, feed, posts | academy (`Portal`, `api`, `types`, `art`) |
| academy (1,176) | auth, communities, components/shell, feed, posts, species | — |
| creative (2,724) | auth, avatar (`api`, `export`), feed, posts, species | — |
| avatar (865) | auth, species | creative |
| messaging (2,423) | auth, safety | **components/shell** (`DeviceKeyProvider`) |
| admin (2,627) | auth | — (self-contained — good) |
| extras/* (3,208) | auth, extras/shared, species, components/shell | — |
| components/shell (443) | auth, messaging, notifications, posts | academy, communities, extras/creator, feed, posts |
| components/ui (146) | **species** | everything |

- **File-level cycles:** none.
- **Module-level two-way dependencies:** `components/shell ↔ posts` (`compose-store` ↔ `ComposeModal`) and `discovery ↔ legal` (`MoreView` → `legal/docs`; `SafetyView`/`AppealView` → `discovery/ui`, `discovery/api`).
- **Layer inversions:** `components/ui/BeingAvatar.tsx:3-4` imports `features/species/*`, and `components/shell/AppShell.tsx:9,16` imports `features/messaging` and `features/posts`.
- **Breaks of the 01-architecture rule** (features talk only through `TransmissionCard`, `BackHeader`, `useFeed`): academy→communities internals, creative→avatar internals, settings→profiles/discovery UI, legal→discovery api/ui, thread→discovery/history, and species used everywhere.

---

## 3. Findings

Severity is judged at the target scale.

### 3.1 Database and performance

| ID | Sev | Area | Evidence | Recommendation |
|---|---|---|---|---|
| D1 | **High** | RLS cost model | The `transmissions` SELECT policy (`20261129000300_rls_hardening.sql:32`) calls `private.author_is_protected(root_author_id)`, `private.viewer_blocked_with(author_id)` → `is_blocked_pair`, and `viewer_follows`/`community_readable` **per row**. They are SECURITY DEFINER SQL functions, so they are not inlinable and each is its own plan execution. As security-barrier quals they run **before** the RPC's own predicates; only index conditions are pushed down. Measured: `following` 1,875 + 1,811 calls; `profile_likes` 2,106; `search` 2,112 — all for ≤30 output rows. Reactions (`:68`), follows (`:87`) and hashtags/mentions/polls (`:137` …) have the same pattern. Follows evaluates two `author_is_protected` calls before the cheap `follower_id = auth.uid()` arm. | Recompute the viewer context **once per statement**: `not (author_id = any ((select private.my_block_set())))`, `root_author_id = any ((select private.my_following_set()))`, plus a denormalized `transmissions.root_author_protected` (trigger-maintained) or `root_author_id <> all ((select private.protected_author_set()))`. Put the cheap equality arms first in every OR. Re-run §4 to confirm the per-row calls disappear. |
| D2 | **High** | `get_feed('following')` | `0400_social_rpc_api.sql:148-178`: the UNION covers every top-level post by every followed author plus all their reposts, then `DISTINCT ON` and sort. The cursor is applied **after** dedup. Plan: Bitmap Index Scan on `idx_transmissions_parent_id` (all top-level) → Unique (869) → Nested Loop back to `transmissions` (869 loops). The reposts branch is a BitmapOr on `idx_reactions_user_type` with `type = ANY(...)` (the RLS OR), i.e. every public reaction. Page 1: 163 ms / 18.6k buffers. Page 2: 137 ms / 17.5k (no cheaper). | Push `(created_at,id) < cursor` and a time bound into **each** branch. Use `LATERAL (… where author_id = f.following_id order by created_at desc limit lim)` on `idx_transmissions_author_feed`, and drive reposts from `reactions (user_id, type, created_at)`. Longer term, a fan-out-on-write `home_timeline` for heavy followers. |
| D3 | **High** | `get_feed` kinds that scan | `0400:197-216` (one CASE query for all kinds). **profile_likes**: Index Scan `idx_transmissions_created`, 2,232 rows removed (the whole table), with the reactions semi-join applied last (166 ms). **hashtag**: `idx_transmissions_feed` scan removes 1,059 rows to return 2 (201 ms); the hashtag index is only a hashed SubPlan. **media**: removes 1,058 to return 3 (67 ms). **tag**: `frequency_tag::text = _tag` defeats `idx_transmissions_tag_feed`, so a bitmap over all top-level rows plus a Sort (106 ms). | Use one statement per kind, driven from the selective table: `reactions (user_id,'resonate',created_at)` for likes (order by like time); `transmission_hashtags (tag, created_at desc, transmission_id)` joined to `transmissions`; a partial index `… where parent_id is null and deleted_at is null and cardinality(media_urls)>0` (or a `media_kind` column); compare the enum without a cast. |
| D4 | **High** | `search` and typeahead | `0400:328-366`. The posts branch is `search_tsv @@ q OR content ilike '%q%'`, then RLS and `hidden_for_viewer` on every row, then `ts_rank` sort. Plan: **Seq Scan** on `transmissions`, RLS-checking all 2,229 rows (`search('light')` 337 ms, `search('st')` 704 ms). `SearchBox.tsx:52` calls `search(term,'all',5)` every 250 ms per keystroke from length 1 and **throws away** the posts. | Add a `suggest` kind (beings/tags/communities only). Posts: FTS only, minimum length ≥ 2–3, cap candidates (`limit 200`) before RLS/rank, and drop the `OR ilike` (it forces BitmapOr or a seq scan; trigram cannot index terms under 3 characters). |
| D5 | **High** | `post_json` | `0400:46-84`, per post: a profile select, a community select, the viewer's reactions, `link_previews` with `digest()`, `post_view_count()` (`count(*)` over `post_views`, i.e. O(views), `:73`), `poll_json()` for **every** post (`:77`, three sub-queries), and `can_view_transmission` plus recursion for quotes. That is about 250 statements per 30-post page, in plpgsql SECURITY DEFINER (never inlined). | Move to a set-based shape (one query with LATERAL joins for author, community, viewer reactions and previews). Add a `views_count` column incremented by `record_post_views`. Call `poll_json` only `when post_type='poll'`. Add a `get_post(id)` RPC so clients stop calling `get_thread` to fetch one post. |
| D6 | **High** | Ranked feeds | `0400:131-146`: the newest **1,500** posts in 30 days (7 for `top`) are re-ranked on every request, with offset pagination. At ~2.7k posts/day the "30-day" window is really **about 13 hours**, so "Top" means "top of today". Measured 57 ms for 186 candidates, about 0.3 ms per candidate, so about 0.45 s per page at 1,500, and **every** page repeats it. `RightRail.tsx:39` calls `get_feed('hot', 3)`, which costs as much as a full page (34 ms). `now()` drift plus offset paging skips posts silently; the client's dedupe only hides duplicates. | Have pg_cron (1–5 min) write `feed_rank(kind, transmission_id, score, computed_at)` over a real window. Apply the viewer boost with `= any(my_following_set)`. Page by snapshot keyset `(computed_at, score, id)`. Serve RightRail from the same table. |
| D7 | **High** | `get_bursts` | `0600_frequency_bursts_extras.sql:56`. There is no index for `is_burst/expires_at`: a Bitmap Heap Scan over all 1,063 top-level rows (all removed) runs on **every feed mount** (BurstRail). At 500k top-level rows that reads the whole top-level heap per feed view. | `create index … on transmissions (expires_at) where is_burst and parent_id is null and deleted_at is null;` |
| D8 | **High** | Write amplification | Per Resonate (`0200:437`, baseline `sync_reaction_counts:978`): the BEFORE trigger (is_active_user, `recent_count` which scans **all** of the user's reactions because the index is `(user_id, type, created_at)`, `can_view_transmission`); the insert (4 indexes); `UPDATE transmissions` counters (**16 indexes, HOT ratio 3.8%**: 209/5,441 measured; the stored generated `search_tsv` is recomputed); a `notifications` upsert (5 indexes, **0% HOT**); a `user_activity_days` upsert on **every** action; `profiles.last_active_at`. Viral posts serialize on one `transmissions` row. Redundant indexes: `messages` ×3 on `(conversation_id, created_at)`, `conversation_members` `idx_members_user` = `idx_conversation_members_user`, `transmissions` `idx_transmissions_author` ⊂ `_author_feed`, `_parent_id` ⊂ `_parent_created`, `post_views_tid_idx` ⊂ `idx_post_views_tid_viewer`. | Drop the redundant indexes. Set `fillfactor` 85–90 on `transmissions`/`notifications`/`profiles`. Move counters to a narrow `transmission_stats` table, or batch them through a queue table plus pg_cron. Add rate-limit indexes `reactions(user_id, created_at)`, `messages(sender_id, created_at)`, `transmissions(author_id, inserted_at)`, `follows(follower_id, inserted_at)`. Throttle `touch_activity` the way `last_active_at` is already throttled. |
| D9 | Med | Plan fragility | Because of the CASE-by-`_kind` statement, the **generic** plan is a Seq Scan plus Sort on the CASE sort key: 335 ms (`latest`) and 612 ms (`profile_posts`), against 9 ms custom. Custom plans win on estimated cost today (41,586 vs ~307), so plpgsql re-plans the large statement on every call. Any cost drift or `plan_cache_mode` change turns every feed into a full scan. | Per-kind functions (same fix as D3). |
| D10 | Med | `profile_posts` | `0400:215` orders by `CASE … pinned` first, so the author index order cannot be used. The query reads and RLS-checks **all** of an author's posts (60 checks for 30 rows). Prolific demo accounts will have 10k+. | `get_profile` already returns `pinned_id`: fetch the pinned post separately and keyset-page the rest on `idx_transmissions_author_feed`. |
| D11 | Med | Karma | `private.frequency_karma` (`0600:9`) counts all reactions received and all replies received live. It runs on every RightRail mount (`getFrequency()`) and on every profile view (`ProfileView.tsx:44`), so it is O(engagement) for popular users. | Trigger-maintained counters or a nightly rollup into `profiles`. |
| D12 | Med | Trending and suggestions | `get_trending` (`0400:367`) aggregates over `transmission_hashtags`, whose RLS calls `can_view_transmission` per row (`0300:137`). It is called twice per feed load (`RightRail.tsx:40` 72 h, `TopicsRow.tsx:10` 168 h). `suggest_beings` (`0400:313`) scans all profiles with 2 definer calls per row. | Precompute into small tables every 5 minutes (public-only content) and filter per viewer with set membership. |
| D13 | Med | Missing indexes | Community feed: only `(community_id)`, so it sorts all posts of a community. Admin dashboard: `reactions.created_at` is unindexed (seq scan). Creators and suggestions: `profiles(followers_count desc)`. Rate-limit indexes as in D8. `client_events(user_id, created_at)`. | `transmissions (community_id, created_at desc, id desc) where parent_id is null`, plus the others listed. |
| D14 | Med | Admin dashboard | `0700:351`: full `profiles` aggregate, `reactions` in range (seq scan), and `series` with 3 correlated subqueries × days over a materialized CTE, i.e. O(days × rows). MFA-gated and infrequent, but it grows linearly with content. | A daily rollup table filled by pg_cron. The dashboard then reads the rollup. |
| D15 | Low | Inbox | `get_inbox` has no limit (per conversation: unread count, last message, members, keys). It reloads on every focus and `online` event and on unknown-conversation inserts (`useInbox.ts:58-66`). | Paginate on `last_message_at`; reload with a debounce only when stale. |

### 3.2 Realtime, React correctness, front-end performance

| ID | Sev | Area | Evidence | Recommendation |
|---|---|---|---|---|
| RT1 | **High** | Realtime fan-out | **Unfiltered** `postgres_changes`: `messages` INSERT twice per signed-in tab (`AuthProvider.tsx:74` and `useInbox.ts:48`), and `transmissions` INSERT twice per feed viewer (`FeedView.tsx:47`, `RightRail.tsx:47`). Realtime checks each subscriber's RLS on every insert, so cost per write is about 2 × online users. `RightRail.tsx:50` then sends **one PostgREST request per event per client** to resolve a handle: N clients × post rate. `presence.tsx:17` is one global presence channel for every tab, guests included, so join/leave diffs grow O(N²). The publication includes `reactions`, `follows` and `conversations`, which no client subscribes to, and every counter `UPDATE` on `transmissions`. | Have DB triggers emit **Broadcast** to private per-user topics (`user:{uid}`) for unread counts and inbox. Use one broadcast topic `feed:new` carrying `{id, handle}` from a trigger, or poll a count every 30–60 s. Get the presence count from a sampled server metric. Trim the publication and set `publish='insert'` where only inserts are consumed. |
| R1 | Med | `useFeed` | `useFeed.ts:52`: a post created in the modal is **prepended to any mounted `profile_posts`/`community` feed, whatever its target**; post on @bob's profile and it appears in Bob's list. `:42`: a stale request's `finally` clears `inflight` while the newer reset request is still running. The `initial` (SSR) path is dead: the reset effect wipes it, and no caller passes it (`FeedView.tsx:42`). | Check `target` (author handle / community id) before prepending. Make `inflight` per generation. Remove or wire up `initial`. |
| R2 | Med | Stale data race | `ProfileView.tsx:42-43`: `load()` runs for `user?.id` undefined, then again once auth resolves, with no cancellation. If the anonymous response lands last, the viewer flags are wrong (`following`, `can_view_posts`, `blocked`) until reload. `KarmaView` and others follow the same pattern. | `let alive` or a generation guard, or skip the load until `authLoading === false`. |
| R3 | Med | Re-render storm, unbounded list | `TransmissionCard.tsx:47` `useNow()` in every card (20 s tick) re-renders every mounted card and re-runs `segments()`, which defeats `memo`. Feeds grow without limit (no virtualization). Each card also adds 3 window listeners and its own IntersectionObserver. | Move the ticking label into a `<RelativeTime>` leaf. Share one IntersectionObserver. Virtualize, or cap and window, after ~200 items. |
| R4 | Med | Memory and E2EE hygiene | `messaging/media.ts:8,49`: decrypted attachments become blob URLs in a module `Map` that is **never revoked**, so plaintext media (up to 50 MB videos) stays in memory for the tab's life and **survives sign-out**. `MessageBubble.tsx:23` downloads and decrypts every attachment on mount. | LRU with `revokeObjectURL`, cleared on sign-out. Decrypt lazily through IntersectionObserver. |
| P1 | Med | Post page fetch multiplication | `post/[id]/page.tsx` calls `publicThread` twice (metadata and page; `seo.ts:6` has no `React.cache`, and dedupe relies on the POST data cache). Client `PostDetail.tsx:75` calls `get_thread` again, which includes 50 replies, and then `<Replies>` (`:101`) **refetches the same replies** through `get_replies`. Up to about 4 × 50 `post_json`. New posts and replies are fetched through `getThread` (whole thread). | `cache(publicThread)`. Pass the SSR post as initial state. Seed `<Replies>` from `t.replies`/`t.next`. Add `get_post`. |
| P2 | Med | Feed cold load | A signed-in `/feed` load issues about 14 RPCs: `get_my_profile` ×2 (both `getSession` and `INITIAL_SESSION`), `get_unread_counts`, `touch_activity`, `user_keys`, `get_feed(best)`, `get_bursts`, `get_trending` ×2, `get_feed(hot,3)`, `suggest_beings`, `get_frequency`, plus web-vitals writes. It also opens 4 realtime joins. | Add one `get_home_sidebar` RPC (or cached tables per D6/D12). Defer the right rail until idle. Deduplicate the profile load. |
| P3 | Med | Bundle | Next's "First Load JS" leaves out route-group layout chunks; `/messages` shows 103 kB. Measured real gzip JS: about 196 KB baseline for (app) routes, up to 248 KB (`/channels/[id]/[lesson]`); see §4.3. Eager heavy modules: games engine 38 KB gz in the `/games` page chunk; academy content 23 KB gz; studio engines about 26 KB gz; `ComposeModal`/`Composer` and `DeviceKeyProvider`+crypto in the shell on every route; legal docs in `/more` (17 KB gz). `next.config.ts:47 images.unoptimized` serves full-size uploads (up to 10 MB) as feed images with no `srcset`. Fonts come from a render-blocking Google CSS `<link>`. **No `dynamic()`/`import()` anywhere in `src`.** | `next/dynamic` for game engine, lesson content, studio engines, ComposeModal, NewChat and Call overlays. Load DeviceKeyProvider on idle. Use Supabase image transforms (`/render/image`) with `srcset`/`sizes`. Use `next/font`. Track the real totals in CI from the manifest script. |
| R5 | Low | Side effect in state updater | `AuthScreen.tsx:197` calls `send(email)` inside a `setHold` updater: double-invoked under StrictMode or concurrent rebase (two magic-link emails). The interval is not cleared on unmount. | Do the side effect outside the updater (effect on `hold>=100`). Clear on unmount. |
| R6 | Low | Latent hydration mismatch | `lib/useNow.ts:13,32`: on the server, `now` is the module-load time of the server process, so any SSR-rendered relative time will mismatch the client. Today no card renders on the server with data, but `FeedView`'s `initial` was built for that. `siteUrl()` also differs between server and client. 22 `toLocaleString()` calls have no locale. | Render relative times only after mount, or pass a request-time `now`. Use a fixed locale. |

### 3.3 Module boundaries, duplication, data access, types

| ID | Sev | Area | Evidence | Recommendation |
|---|---|---|---|---|
| A1 | Med | Duplicated infrastructure | `rpc()` ×6 (`lib/api.ts:11`, `lib/api-extra.ts:6`, `admin/api.ts:13`, `discovery/api.ts:8`, `communities/api.ts:10`, `extras/shared/api.ts:8`); `useAsync` ×2 (`admin/ui.tsx:184`, `extras/shared/api.ts:34`); feature-flag readers ×2 (`extras/shared/api.ts:17`, `messaging/api.ts:86`); time formatting ×4 (`lib/useNow.formatRelative`, `admin/ui.ago/fmtDate`, `messaging/format.chatTime`, `BarSeries`); pagination hooks ×3 (`useFeed`, `discovery/usePaged`, admin `useAsync`+`loadMore`); view recorders ×2 (`record_post_view` 1-by-1 in `BeamsFeed`, `record_post_views` batched). | `lib/rpc.ts` (one helper, typed), `lib/hooks/useAsync`, `useFeatureFlag`, `lib/format` with one relative/date API, one `usePaged`. |
| A2 | Med | Duplicated UI primitives | 13 `role="dialog"` implementations besides `Modal`/`ConfirmDialog` (CreateSheet, NotificationsDropdown, ComposeModal, AuthScreen, CreateCommunityModal, NewChatDialog, ChatInfoDrawer, CallOverlay, SoulMatch, SoundHealing, BurstRail, admin Drawer/ReasonDialog); `Portal` (`communities/Portal.tsx`) is a workaround now fixed globally (`globals.css:66`); `ScreenHeader` ×2 + `BackHeader` (living in `thread/PostDetail.tsx:18`, so importing it pulls PostDetail's module graph); `TabBar` ×2; `BeingRow` ×2; `DemoBadge` ×2; `RoleBadge` ×2; `role="switch"` ×5. | Promote `Dialog` (portal, focus trap, scroll lock with a ref count), `Drawer`, `Switch`, `TabBar`, `PageHeader`, `BeingRow`, `Badge` to `components/ui`, and migrate the slices. |
| A3 | Med | Boundaries | See §2: `components/ui → features/species`; `shell ↔ posts`; `discovery ↔ legal`; `discovery` is a catch-all that owns the `/notifications`, `/bookmarks`, `/history`, `/karma`, `/more` and `/follow` screens, while `features/notifications` holds only `describe.ts`; `settings` builds on `discovery/ui.tsx`. | `species` → `lib/species` + `components/species`; `compose-store` → `lib/stores`; move notifications/bookmarks/history/karma views to their own features; add an `eslint-plugin-boundaries` (or `import/no-restricted-paths`) rule matching the 01-architecture contract. |
| A4 | Med | Inconsistent data access | Direct `supabase().from()` in components: `AliScreen.tsx:20,25`, `MembershipScreen.tsx:19,24`, `CreatorsDirectory.tsx:18`, `RightRail.tsx:50`. **`CreatorsDirectory` reads `profiles` directly and so ignores `show_in_search`/`show_in_suggestions` and blocks**, which `discover_beings` enforces. Its "load more" re-fetches `limit+24` rows from the start. | Route through feature `api.ts`. Make the creators list an RPC with the same privacy filters and keyset paging. |
| A5 | Med | Types | Name collisions with different meanings: `Visibility` (`lib/types.ts:6` post audience vs `communities/types.ts:3` community access), `CommunityCard` (`discovery/api.ts:24` vs `communities/types.ts:25`), `Course` ×2. Hand-written RPC types with `as T` casts and no generated DB types; `zod` is a dependency but unused. | `supabase gen types` → `lib/database.types.ts`, with RPC return types declared once in `lib/types`. Rename the community `Visibility` to `CommunityAccess`. Either validate the risky RPC shapes or drop `zod`. |
| A6 | Med | `@ts-nocheck` | `extras/games/engine/ab-games.ts:2`, `ab-arcade.ts:2`, `ab-brain.ts:2` (615 lines, vendored). They install `window.ABG`, the `<ab-game>`/`<ab-cover>` custom elements and a `window` keydown listener per instance. Risk is limited to `/games`, but it is untyped global state and the code is eagerly bundled (P3). | Keep them vendored, but add a typed facade with an `ABG` `.d.ts`, load them by `import()` on first play, and guard re-entry. |
| A7 | Low | Dead code | `features/species/speciesIdentity.ts` (353 lines) is an orphan (`madge --orphans`). Unused exports (`ts-prune`): `giveAward`, `hashtags`, `getSticker`, `isMuted`, `speciesForHandle`, `cleanTitle`, academy `courseContent`/`takeaways`/`readMinutes`/`LessonVisual`. 160 exports are used only inside their own module. `sonner` and `zod` are unused dependencies. | Delete them, or mark as planned. Add `knip` to CI. |
| A8 | Low | Large files | `species/AlienSpeciesAvatar.tsx` 735 lines, `species/species.ts` 656. SQL: `0700_admin_console` 1,391, `0400` 900, `0750` 843, `0200` 805. | Split species data from the renderer. Future migrations: one concern per file. |

### 3.4 Migrations and rollback

| ID | Sev | Evidence | Recommendation |
|---|---|---|---|
| M1 | Med | At HEAD (`b8d32ea`), `0300_rls_hardening.sql:32` **fails on re-run**: `policy "transmissions: visible to viewer" already exists`. Old names are dropped, new names are not. Every other migration re-ran cleanly (checked inside rolled-back transactions). *Update during review:* an uncommitted working-tree edit adds `drop policy if exists` before each new policy, and that version re-runs cleanly (re-tested). It needs to be committed. `rollback/…0900….down.sql` still uses `create policy` without a preceding drop. | Commit the 0300 fix. Apply the same pattern to `0900.down`. |
| M2 | Low | `0900.down:16` uses `\i supabase/rollback/_original_handle_new_user.sql`: psql-only and dependent on the working directory (it failed when not run from the repo root). Wrapping is inconsistent: 0100–0600, 0800 and 0900 downs contain `begin/commit`, builder downs do not. Overrides form a chain: `community_manage` 0400→0720, `claim_mission` 0400→0750, `export_my_data` 0400→0800. Re-applying 0400 silently downgrades them, and `0720.down` keeps a **copy** of 0400's body (drift risk). `0400.down` drops `post_json` and others that 0720/0740 functions still reference, so out-of-order rollback leaves broken functions without any error. The full chain did run cleanly in strict reverse order. | Inline the helper. Use the same transaction wrapping everywhere. Document "reverse order only" in `02-database.md`. Have later migrations' downs re-create the earlier definition from one source. |
| M3 | Low | There is no fresh-apply check (baseline → all migrations) and no idempotency or rollback check in CI. The static forward-reference scan found none today. | CI job: `supabase db reset` (baseline + migrations), re-run each file in `BEGIN…ROLLBACK`, dry-run the rollback chain. The scripts used here are easy to port. |

### 3.5 Errors, observability, accessibility, i18n/RTL, team-scale debt

| ID | Sev | Area | Evidence | Recommendation |
|---|---|---|---|---|
| T1 | **High** | Tests | `vitest` is configured but there are **0 unit tests**. Untested: `messaging/crypto.ts` (E2EE wrap/unwrap, AAD binding), `lib/text.ts` (shared with the DB regex), ranking (`private.rank_score`), `karma/levels.ts`, `lib/errors.ts`. Probing `text.ts` found real bugs: `"foo#bar"` → hashtag in mid-word (the DB trigger indexes it too); `https://x.com/a_(b)` → link cut to `…a_(b`; Hebrew `#שלום` is not a tag, on either the client or the DB side. | Vitest: crypto round-trip, tamper, wrong-recipient and replay cases (Node 20 WebCrypto); `text.ts` table tests shared with a SQL test of the trigger regex; `rank_score` and `levels` property tests. Make them a CI gate. |
| E1 | Med | Error handling | 122 `toast.error`, 75 unchecked `(e as AppError).message` casts (wrong for crypto `DOMException`/`TypeError`), 19 `errMessage`, 35 raw `error.message`, 43 empty `catch {}` and 36 `.catch(() => undefined)`. `PostDetail.tsx:34` `<Replies>` has no catch, so a failed load leaves a spinner forever. | Rule: mutations → toast, reads → inline `EmptyState tone=error` with retry, always via `toAppError(e)`. Lint against `as AppError`. |
| E2 | Med | Observability | There is only the root `app/error.tsx`, so a render error in any feature replaces the whole shell, navigation included. No per-segment `error.tsx`/`loading.tsx`. Telemetry has no build id or stack and stops at 5 events per page. `log_client_event` (`0400:887`): every **anonymous** user shares one 30/min bucket (`user_id is not distinct from null`), so guest errors are dropped after 30/min site-wide. The rate check has no `(user_id, created_at)` index. No retention. Web vitals add up to 4 writes per page view. | Segment boundaries under `(app)/*`. Add the build id (`NEXT_PUBLIC_BUILD_ID`) and a hashed stack. Bucket anonymous users by IP/session hash. Sample vitals at 10%. Add a pg_cron retention job. |
| X1 | Med | Dialog a11y | **No focus trap in any dialog.** `CreateSheet.tsx:24` (`aria-modal`) has no Escape handler, no initial focus and no focus restore. `NotificationsDropdown.tsx:26` `role=dialog` has no Escape and no focus handling. `ConfirmDialog` does not restore focus. `Modal.tsx:16-17` resets `body.overflow` to `""` on close even when another modal is still open (Confirm over Modal). It is not portaled (fine since `globals.css:66`, but fragile). | One `Dialog` primitive (A2): `inert` on siblings or a focus-trap loop, a scroll-lock ref count, a portal, focus restore. |
| X2 | Low | Live regions | `toast.tsx:22` announces errors politely (`role=status`). | Use `role="alert"` for error toasts. |
| I1 | Low (now) | RTL/i18n readiness | `layout.tsx:23` hardcodes `<html lang="en">` with no `dir`. 70 hard-coded `"en-US"` and 22 locale-less `toLocale*`. About **310 physical direction utilities** (`pl-/pr-/ml-/mr-/left-/right-/text-left/right`) in 68 files, against 11 logical ones. Directional icons (`ArrowLeft` ×30, `ChevronRight` ×17) are not mirrored. User text (posts, bios, messages, names) has no `dir="auto"`, so Hebrew posts already render with wrong alignment and punctuation order in the LTR layout. Hashtag and mention regexes are ASCII-only in `text.ts:9` and the DB trigger. All copy is inline, with no message catalog. | Cheap now: `dir="auto"` on user-text containers; a single `lib/locale` (all `toLocale*` through it); a lint rule preferring `ps-/pe-/ms-/me-/start-/end-/text-start`; `rtl:` mirroring for arrow icons; Unicode `\p{L}` hashtags changed in client and DB **together**. |
| T2 | Med | Team-scale conventions | Mixed file naming (`reel-engine.ts`, `compose-store.ts` kebab; `speciesIdentity.ts` camel; components Pascal). Feature granularity is inconsistent: single-file features (`karma`, `presence`, `notifications`, `safety`, `monitoring`) next to `extras/*` sub-features with their own `shared/`. Route→feature ownership is unclear (notifications page lives in `discovery`). 20 `eslint-disable react-hooks/exhaustive-deps`; build lint still flags `useFeed.ts:47` and `ProfileView.tsx:43`. | Write a short `docs/dev/STRUCTURE.md`: one feature per route group, `index.ts` public surface per feature (import only from it), kebab-case non-component files, and a boundaries lint rule. |
| T3 | Low | Tooling | The verification build rewrites `tsconfig.json` (`include += ".next-verify/types/**/*.ts"`), which dirties the tree on every verification run. | Commit that include line, or run the build with a `tsconfig.verify.json`. |

---

## 4. EXPLAIN results

All runs are warm and use the authenticated viewer `becoming_star` (follows 32) unless marked. "RLS checks" is the count of `is_blocked_pair` (or `author_is_protected`) calls in one RPC call, which equals the rows the scan touched. Times are execution only. Measured marginal cost is about 50–85 µs per RLS-checked row.

### 4.1 Hot RPCs

| Query | Plan shape (dominant node) | Time / buffers | RLS checks → rows out | Risk at 1M tx / 3M follows / 2M reactions | Index / rewrite |
|---|---|---|---|---|---|
| `get_feed('latest')` | Index Scan `idx_transmissions_feed` + Limit | 9.0 ms / 605 | 30 → 30 | Low (keyset, index order) — the RLS + `post_json` constant (~250 stmts/page) remains | D1, D5 |
| `get_feed('latest')` **generic plan** | **Seq Scan + Sort** on CASE key | 335 ms | all rows | Full scan if the plan cache ever goes generic | D9 per-kind SQL |
| `get_feed('best')` | Bitmap on feed idx (30 d) → Sort 186 → `rank_score` ×186 → Sort | 57 ms / 2,685 | 169 + 187 `follows` + 186 `hidden_for_viewer` → 30 | Capped at 1,500 candidates ≈ 0.45 s **per page**; window collapses to about 13 h | D6 precomputed rank |
| `get_feed('best', offset 600)` | same | 52 ms / 2,542 | same | Same cost on every page; skips or duplicates under drift | Snapshot keyset |
| `get_feed('hot', 3)` (RightRail) | same | 34 ms / 2,033 | 169 → 3 | Full ranking for 3 rows on every feed mount | Serve from rank table |
| `get_feed('following')` p1 | Bitmap `parent_id IS NULL` (all top-level) → Unique → NL ×869 → Sort; reposts BitmapOr over all public reactions | 163 ms / 18,594 | 1,811 → 30 | O(followees' entire history + all reposts) per page. Heavy follower ≈ 20–100k rows → 2–8 s → timeout | D2 per-branch keyset + LATERAL top-N |
| `get_feed('following')` p2 (`_before` −20 d) | same | 137 ms / 17,487 | ~same | Cursor does not reduce work | same |
| `get_feed('profile_posts')` | Index on author → Sort (pinned first) | 7.2 ms / 689 | 60 → 30 | Reads all of an author's posts. 10k-post accounts ≈ 0.6 s | D10 |
| `get_feed('profile_replies')` | author index | 37 ms / 648 | 57 → 30 | Same pattern | D10 |
| `get_feed('profile_media')` | author index + filter | 13.6 ms / 820 | 117 → ≤30 | O(author posts) | partial idx |
| `get_feed('profile_likes')` | **Index Scan `idx_transmissions_created`, 2,232 removed**; reactions semi-join last | 166 ms / 14,541 | **2,106 → 0** | **Whole-table RLS scan ≈ 1M × 70 µs → always times out** | Drive from `reactions(user_id,type,created_at)` |
| `get_feed('hashtag', rare)` | Feed idx scan, 1,059 removed; hashtag idx as hashed SubPlan | 201 ms / 11,665 | 999 + 1,055 `hidden` → 2 | Rare tags scan all 500k top-level → timeout | Drive from `transmission_hashtags(tag, created_at, tid)` |
| `get_feed('tag','StarMessage')` | Bitmap `parent_id IS NULL` → Sort (enum cast kills `idx_transmissions_tag_feed`) | 106 ms / 8,453 | 997 → 30 | All top-level rows + sort for **any** tag → timeout | Compare enum uncast |
| `get_feed('media')` | Feed idx scan, 1,058 removed | 67 ms / 6,591 | 996 → 3 | Proportional to 1/media-ratio; rare video → timeout | Partial media index |
| `get_feed('community')` | `idx_transmissions_community_id` → Sort | 4.0 ms / 115 | 4 → 4 | Sorts all posts of a large community | `(community_id, created_at desc, id desc) where parent_id is null` |
| `get_feed('bookmarks')` | `idx_reactions_user_type` | 0.45 ms | 0 (no data) | Fine (index matches) | — |
| `get_feed('latest')` **anon** | feed idx | 11.5 ms / 361 | 31 → 30 | `anon` timeout is 3 s | D1 |
| `get_thread(root)` | PK + recursive ancestors + `idx_transmissions_parent_created` | 2.1 ms / 71 | 5 | Fine; cost is `post_json` × (ancestors + 50 replies) and it is called 3× per page view (P1) | P1 |
| `get_replies(root)` | `idx_transmissions_parent_created` | 1.2 ms / 52 | 4 | Fine; duplicated by `get_thread` | P1 |
| `get_profile(handle)` | `uq_profiles_handle_lower` | 0.6 ms / 25 | — | Fine | — |
| `search('light')` | **Seq Scan transmissions** → Sort `ts_rank` | 337 ms / 14,812 | **2,112** → 20 | Common terms: 10–50k matches × RLS ≈ 1–4 s; 1–2 char queries → seq scan → timeout (anon 3 s). Typeahead runs it per keystroke. | D4 |
| `search('st')` | same | 704 ms / 21,764 | 2,122 + 1,599 `hidden` | same | D4 |
| `get_trending(72)` | `idx_hashtags_created` + RLS `can_view_transmission` per tag row | 4.5 ms / 253 | 34 + 6 | O(tags in window) definer calls, ×2 per feed load | D12 cache table |
| `suggest_beings(3)` | Seq Scan profiles + 2 definer fns per row | 1.9 ms / 299 | 80 `follows` + 48 `is_blocked_pair` | 100k profiles × 2 calls per RightRail mount ≈ 10 s | D12 |
| `get_bursts(60)` | **Bitmap Heap Scan all top-level, 1,063 removed** | 0.7 ms / 248 | 0 (`is_burst` filtered first) | Reads the whole top-level heap on **every feed mount** | D7 partial index |
| `get_frequency()` | 6 aggregates incl. reactions-received join | 2.4 ms / 1,267 | — | O(engagement received) per profile view and per RightRail | D11 |
| `get_notifications()` | `idx_notifications_user_created` + `pj` × n | 2.7 ms / 38 | — | Fine | — |
| `get_unread_counts()` | partial unread idx + `messages(conversation_id, created_at)` | 0.6 ms | — | Fine per call, but runs on every notification or message event and every focus | RT1 |
| `list_conversations()` / `get_inbox()` | conv members → per-conversation subqueries | 0.7 / 1.7 ms (no local conversations) | — | Unbounded per user (D15) | Paginate |
| `get_community('anunnaki')` | PK/slug | 1.5 ms | — | Fine | — |
| `list_communities('all')` | Sort by member_count + `pj` ×48 | 7.0 ms / 330 | — | Fine at hundreds of communities | — |
| `get_tribe_feed('pleiadian')` | feed idx + EXISTS profile species | 14.4 ms / 1,458 | 98 → 30 | Rare species → scans feed | Species column on transmissions or profile-driven join |
| `admin_dashboard()` (aal2) | Seq scans profiles/reactions, correlated series | 13.6 ms / 369 | 704 `user_type_match` | Linear in content; seq scan of 2M reactions | D14 rollups |
| `admin_list_content()` | — | 13.7 ms / 1,382 | — | Fine (paged) | — |

### 4.2 Representative nested plans (`auto_explain`)

```
get_feed('profile_likes')
Limit → Incremental Sort (created_at, id)
  → Index Scan using idx_transmissions_created on transmissions t   rows=0  Rows Removed by Filter: 2232
       Filter: deleted_at IS NULL AND (<RLS: author_is_protected(), viewer_blocked_with(), …>) AND (ANY (id = (hashed SubPlan 6)))
       SubPlan 6 → Bitmap Index Scan on idx_reactions_user_type (user_id = target)          ← the selective part runs last

get_feed('following')
Limit → Sort → Nested Loop (loops=869)
  → Unique → Sort (id, created_at) → Append
       → Bitmap Heap Scan transmissions  (Bitmap Index Scan idx_transmissions_parent_id: parent_id IS NULL → 1163 rows)
       → Bitmap Heap Scan reactions  BitmapOr( user_id = uid , type = ANY('{resonate,activate,transmit}') )  ← every public reaction
  → Index Scan transmissions_pkey (id = t_1.id)      ← RLS re-evaluated per row
```

### 4.3 Real JS per route (gzip, root + group layouts + page; Next table value in brackets)

`/channels/[id]/[lesson]` 248 KB [225] · `/follow` 244 [225] · `/explore` 239 [221] · `/games` 234 [211] · `/studio` 234 [211] · `/beams/create` 233 [204] · `/communities/[slug]` 230 [207] · `/profile/[handle]` 225 [206] · `/messages` 225 **[103]** · `/feed` 224 [205] · `/post/[id]` 217 [198] · `/admin` 216 [183] · `/legal/[slug]` 196 [106] · `/auth` 171 [170].
Shared: supabase-js about 51 KB gz (root layout, every page incl. legal/auth); React/Next about 100 KB; (app) shell chunks about 36 KB (AppShell, BeingAvatar+species, ComposeModal/Composer, DeviceKeyProvider+crypto 12 KB raw).

---

## 5. Migration checks performed

| Check | Result |
|---|---|
| Re-run each migration inside `BEGIN … ROLLBACK` (`ON_ERROR_STOP`) | 14/15 OK at HEAD. **`0300_rls_hardening` fails** (M1). The uncommitted working-tree fix passes. |
| Static forward-reference scan (object used before the file that creates it) | None found. |
| Rollback chain 0900→0001 in one rolled-back transaction (begin/commit stripped) | Completes when run from the repo root. `0900.down` depends on the working directory (M2). |
| Rollback plausibility | Builder downs remove only what they added. Overridden functions are restored (`community_manage`, `claim_mission`). `0800.down` deliberately keeps the wider `export_my_data`. The audit log is kept (append-only). |
| Rollback coverage | Every migration has a `.down.sql`. |

---

## 6. Prioritized refactor list

**P0 — before the load test and before growth (DB read path, realtime)**
1. **RLS rewrite (D1).** Per-statement viewer sets (`my_block_set`, `my_following_set`) as `= any((select …))` InitPlans, a denormalized `root_author_protected`, and cheap OR arms first. Apply to `transmissions`, `reactions`, `follows`, `transmission_hashtags`, `mentions`, `polls`/`poll_options`. Expected effect: removes about 2–3 plan executions per scanned row from every read.
2. **Split `get_feed` into per-kind statements (D2, D3, D9, D10).** Following uses per-branch keyset and LATERAL top-N. Likes come from `reactions`. Hashtag comes from `transmission_hashtags`. Media gets a partial index. The enum comparison is fixed. Pinned is fetched separately. Add the community index and the bursts partial index (D7, D13).
3. **Search (D4).** A `suggest` kind for the typeahead, posts by FTS only with a minimum length, and a candidate cap before RLS and rank.
4. **`post_json` (D5).** Set-based; `views_count` column; poll lookup only for polls; a `get_post` RPC.
5. **Realtime (RT1).** Broadcast from triggers to private per-user topics. Remove the per-event handle lookup. Get the presence count server-side. Trim the publication.

**P1 — sustained load**
6. Precompute ranked feeds and the sidebar data (trending, suggestions, karma) with pg_cron; page by snapshot keyset (D6, D11, D12).
7. Write path: drop redundant indexes, set fillfactor, move counters to a separate table or batch them, add rate-limit indexes, throttle `touch_activity` (D8).
8. Front-end request budget: post page single fetch (P1), feed cold-load consolidation (P2), `<RelativeTime>` leaf and virtualization (R3), the `useFeed` target check (R1), auth-ready guards (R2).
9. **Tests and CI (T1, M3).** Vitest for crypto, `text.ts`, ranking and levels. SQL tests for the trigger regex. CI jobs for fresh migrate, idempotency and rollback chain.

**P2 — team scaling**
10. Shared primitives in `components/ui`: a `Dialog` with focus trap, portal and scroll-lock ref count (X1); `Drawer`, `Switch`, `TabBar`, `PageHeader`, `BeingRow`, `Badge`; `lib/rpc`, `useAsync`, `useFeatureFlag`, `usePaged`, one `lib/format` (A1, A2).
11. Boundaries: `species` moves to `lib` + `components/species`; `compose-store` moves to `lib`; break `discovery↔legal`; give notifications/bookmarks/history/karma their own features; add a boundaries lint rule and a per-feature `index.ts` (A3, T2).
12. Lazy-load the game engine, lesson content, studio engines, ComposeModal and DeviceKeyProvider; image transforms with `srcset`; `next/font` (P3, A6).
13. Error surface: `toAppError` everywhere, per-segment `error.tsx`, telemetry with build id, anonymous bucket fix, retention (E1, E2). Messaging blob-URL LRU and wipe on sign-out (R4). CreatorsDirectory moved behind a privacy-respecting RPC (A4).

**P3 — hygiene and readiness**
14. RTL/i18n groundwork: `dir="auto"` on user text, `lib/locale`, a logical-utilities lint rule, mirrored icons, Unicode hashtags in client and DB together (I1).
15. Generated DB types and `Visibility`/`CommunityCard` renames. Remove dead code and unused deps (`speciesIdentity.ts`, unused exports, `sonner`, `zod` unless adopted) (A5, A7).
16. Migration hygiene: drop-if-exists before every `create policy`; self-contained rollbacks; consistent transaction wrapping; document reverse-order rollback; keep future migrations single-concern (M1, M2, A8). Commit the `.next-verify` tsconfig include, or isolate it (T3).
