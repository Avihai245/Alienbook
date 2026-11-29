# 01 — Architecture

## Overview
```
Browser (Next.js client components)
  │  supabase-js (anon/publishable key + user JWT)          ──►  Supabase
  │     • PostgREST: RPCs + table reads (RLS enforced)            • Postgres 17 (RLS, triggers, RPCs)
  │     • Realtime: postgres_changes (RLS), presence, broadcast    • Auth (email/password, magic link, MFA TOTP)
  │     • Storage: post-media, profile-images, chat-media          • Storage (bucket policies + size/MIME limits)
  │     • Edge Functions: link-preview                            • Edge Functions (Deno)
  ▼
AWS Amplify Hosting (Next.js 15 SSR, WEB_COMPUTE)
     • Server components render PUBLIC pages + metadata with an anonymous client (no session, cache-safe)
     • Security headers / CSP from next.config.ts
     • No secrets: only NEXT_PUBLIC_* variables
Daily demo automation (external, unchanged) ──► Postgres directly (as postgres, bypasses RLS)
```

### Key decisions (ADR summary)
| # | Decision | Why |
|---|---|---|
| 1 | Next.js App Router on Amplify SSR (not a static SPA) | Real `generateMetadata`/OG/JSON-LD for public posts, profiles and communities; Amplify supports Next.js 15 SSR. |
| 2 | All authorization in Postgres (RLS + SECURITY DEFINER RPCs with explicit `auth.uid()` checks) | One enforcement point for browser, API and Realtime; UI hiding is never a control. |
| 3 | Browser-held session (localStorage, PKCE); SSR uses an anonymous client only | Server never renders personalised data → shared caches cannot leak private content. |
| 4 | Read APIs are JSON RPCs (`get_feed`, `get_thread`, `get_profile`, …) | One round trip per screen, no N+1, shapes versioned in SQL. |
| 5 | Ranking isolated in `private.rank_score` | A learned recommender can replace it without touching callers. |
| 6 | Counters maintained by triggers, never by clients | Atomic `x = x + 1` updates; column privileges block forgery; historical demo counters preserved. |
| 7 | Trusted-writer bypass in BEFORE triggers (`current_user not in (anon, authenticated)`) | The daily automation keeps inserting with explicit `created_at`/counters exactly as before. |
| 8 | Tombstones instead of cascade deletes for posts with replies | Threads survive author deletion; satisfies FK integrity. |
| 9 | E2EE DMs (keys in the browser) | Admins cannot read private messages, as required. |
| 10 | Feature flags in `app_settings` | Features needing external infrastructure (AI, calls, payments, ads) ship as honest "unavailable" states and can be enabled later. |

## Module boundaries (`src/`)
| Module | Path | Owns |
|---|---|---|
| Design system | `src/styles/*`, `src/app/globals.css`, `src/components/ui`, `src/components/brand` | Tokens (from the ZIP), primitives (Modal, ConfirmDialog, EmptyState, Spinner, BeingAvatar, toast) |
| Shell | `src/components/shell` | Nav rail, mobile header/drawer/tabs, compose FAB, create sheet, notifications dropdown |
| Data access | `src/lib/api.ts`, `src/lib/api-extra.ts`, `src/lib/supabase/*` | Typed RPC wrappers, error mapping (`src/lib/errors.ts`), media upload validation |
| Auth & profiles | `src/features/auth`, `src/features/profiles` | Session, onboarding, sign-in/up/reset/magic link, profile view/edit, follow lists |
| Feed & posts | `src/features/feed`, `src/features/posts`, `src/features/thread` | Feeds, card, composer, polls, threads, Burst rail, right rail |
| Social graph & safety | `src/features/safety`, RPCs | Follow/requests, blocks, mutes, reports, appeals |
| Notifications | `src/features/notifications` | Descriptions, dropdown, page |
| Messaging | `src/features/messaging` | E2EE chat, requests, realtime |
| Communities & Academy | `src/features/communities`, `src/features/academy` | Communities, mod tools, courses/lessons |
| Discovery & settings | `src/features/discovery`, `src/features/settings`, `src/features/legal` | Explore/search, bookmarks, history, settings, legal |
| Creative & extras | `src/features/creative`, `src/features/avatar`, `src/features/extras` | Avatar studio, studios, beams, sound, games, shop, creator analytics, dating, membership, Ali, ads |
| Admin | `src/features/admin` | RBAC console, moderation, analytics, automation health, settings, audit |
| Monitoring | `src/features/monitoring` | Client errors + Web Vitals → `client_events` |
| Database | `supabase/migrations`, `supabase/tests`, `supabase/rollback`, `supabase/functions` | Schema, policies, RPCs, tests, rollback, Edge Functions |

Rules: features import from `lib/` and `components/`, never from each other except through small published components (`TransmissionCard`, `BackHeader`, `useFeed`); shared types live in `src/lib/types.ts`.

## Feeds (000810)
| Kind | Source | Pagination |
|---|---|---|
| `latest`, `tag`, `hashtag`, `media`, `community`, `profile_*` | `get_feed`: one index-friendly query per kind (`idx_transmissions_feed`, `_tag_feed`, hashtag table, `_media_feed`, `_community_feed`, `_author_posts`; likes driven from `reactions`) | keyset cursor `{before, before_id}` on `(created_at, id)` |
| `following` | bounded fan-in on read: the newest `limit` posts per followed being (+ the viewer) and their newest reposts, each an index probe, de-duplicated and merged | cursor on `(sort_at, id)` |
| `best` / `hot` / `top` | immutable ranking keys whose order equals `private.rank_score` (`private.t_best_key`, `t_hot_key`, `t_engagement`) with partial indexes, so the query reads exactly the `offset+limit` top rows; `best` adds the 200 newest posts of followed beings (last 7 days) for the relationship boost | offset (≤ 1,500) |
| `rising` | velocity score over the newest posts of the last 48 h | offset |
| `bookmarks` | own `codex` reactions | cursor on reaction time |
Viewer exclusions (muted beings, muted words, "Not interested"/Dissonance) are loaded once per call into arrays and applied inline. RLS on `transmissions`/`follows` evaluates the viewer's follow and block sets once per query (InitPlan arrays) and the protected-author test as an inlined `EXISTS`, so per-row cost is a few microseconds (measured: 1,500-row scan 91 ms → 1.8 ms). View counts come from `transmission_stats` (trigger-maintained) instead of `count(*)` per post. Search ranks the newest 300 full-text matches (prefix match on the last word); typeahead uses `search(q, 'suggest')` (beings, tags, communities — no posts). Load-test results: `docs/reports/performance.md`.

## Realtime
No unfiltered `postgres_changes` subscriptions (each would make Realtime run an RLS check per online client per insert):
- new public top-level posts → trigger broadcast on public topic `feed:public` (`{id, author_id}` only; content is fetched through RLS) → "See N new transmissions" pill;
- new DMs → trigger broadcast on private topic `user:<member id>` (`{conversation_id, message_id, sender_id}`, no ciphertext), authorised by the `realtime.messages` policy "user topic: own inbox" → unread badge and inbox;
- `notifications` filtered by `user_id`, thread-level subscriptions filtered by `conversation_id`;
- presence (random per-tab keys, never user ids) gives the "here now" count; typing indicators use private broadcast `dm:<id>` (no DB writes).
