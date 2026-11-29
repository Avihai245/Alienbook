# Features completed

Every item below is connected to real data in Supabase (RLS-protected RPCs/tables) — no mock data is shown as real. Screens come from the design ZIP (`Alienbook v2.dc.html` and its modules; inventory in `docs/zip-inventory/`); per-screen fidelity verdicts are in `docs/reports/visual-comparison.md`. "Beyond ZIP" marks capabilities the prototype only drew or did not have.

## Accounts & identity
- Email/password sign-up with confirmation, sign-in, sign-out, magic link, password reset (`/auth`, `/auth/callback`, `/auth/reset`); optional OAuth providers via env flag.
- Onboarding (species/lineage, handle, display name, avatar) with server-side handle sanitising and reserved-word avoidance; registration gate (`registration.open`).
- Profiles: view, edit (bio, links, location, mission, frequency, banner/avatar upload with size/MIME limits), pinned post, protected accounts with follow requests, followers/following lists, Frequency/karma level from real activity.
- Settings: account, security (MFA enrolment), privacy (who can DM/reply/mention, search visibility, suggestions, activity), notifications preferences, data export (28 sections incl. lesson progress), account deletion (cascade with tombstones, community hand-over, storage cleanup).

## Social core
- Transmissions (posts): text, up to 4 images/video, link previews (Edge Function), polls, quotes, Bursts (24 h stories rail), audiences (public / followers), edit within 24 h with revision history, delete (tombstone when replied to).
- Comments/threads: nested replies inheriting the root audience, reply permissions (everyone / following / nobody), tombstones.
- Reactions — Alienbook's five: Resonate (variants resonate/ignite/awe/laugh), Transmit (repost, + quote), Codex (private bookmark), Activate (commitment), Dissonance ("not interested", private, exclusive with Resonate); counters maintained by triggers, idempotent.
- Follow / unfollow / remove follower, requests for protected accounts, blocks (break follows both ways), mutes (beings and keywords).
- Feeds: For you (Best), Hot, New, Rising, Top, Following (posts + reposts), tag, hashtag, media, community, profile tabs (posts, replies, media, private likes), bookmarks, history; infinite scroll with keyset cursors; "See N new transmissions" live pill.
- Search & Explore: beings, posts (full-text, prefix), hashtags, communities; typeahead suggestions; trending hashtags/frequencies; species directory; "Beings tuned to your frequency" suggestions.
- Notifications: comments, replies, mentions, quotes, follows/requests, reactions (deduplicated), community events, dating matches, system; preferences; real-time unread badge.

## Messaging (beyond ZIP: real end-to-end encryption)
- 1:1 DMs with message requests (accept/decline), blocks, typing indicators, read state, attachments (encrypted media), reactions; E2EE scheme `ab1` (P-256 ECDH + HKDF + AES-256-GCM, device keys in IndexedDB, safety numbers per member); staff cannot read messages.
- Integrity (security review C-1): a DM always has exactly its two parties; the client refuses to send otherwise.

## Communities & Academy
- Communities: create (public / restricted / private), join / request / approve, rules, flair, pinned posts, member list, moderator tools (remove/restore posts, ban/unban, promote/demote, transfer ownership), community feed, mod queue; private communities fully hidden from outsiders.
- Academy (Channels): 12 real channels backed by 15 courses / 55 lessons, free enrolment, lesson reader with diagrams, progress saved per being, Codex download, browser-voice narration ("Solo"), links to the matching community.

## Alienbook-unique
- Species/lineages and tribes, Frequency ladder (3D Dormant → 12D Source) from real activity, Bursts, the five reactions, Starseeds balance (existing economy only — no new monetary rules invented), missions/badges/awards through server RPCs, avatar studio (illustrated avatar), Post Studio / Being Studio / Beam Studio (reels), Sound, Games (scores via capped RPC), Invite (referral codes), Creator analytics, Soul Match (opt-in 18+, privacy-preserving deck), Karma page, Species page.

## Admin (beyond ZIP)
- `/admin`: dashboard (real counts, demo vs. real split), users (search, detail, notes, suspend/ban, roles, email reveal — audited), content moderation (hide/remove/restore), reports queue, communities, automation health (daily demo automation runs), settings (feature flags, limits), append-only audit log.
- RBAC: super_admin / admin / moderator / support / analyst, enforced by 32 SECURITY DEFINER RPCs; MFA (aal2) required with approved authenticators; roles never from user-editable metadata; no access to private messages.

## Trust & Safety
- Reports with reason whitelist, visibility-checked targets, auto-hide only by established reporters (never staff posts), appeals (`/safety/appeal`), moderation actions log, community vs. platform moderation scope, rate limits counted by attempts, sanitised display names, legal pages (terms, privacy, community guidelines, + 3 more).

## Platform
- Next.js 15 App Router SSR for Amplify (`amplify.yml`), security headers, SEO (metadata, OG images, JSON-LD for posts/profiles/communities, sitemap, robots, `llms.txt`), 404/error pages inside the app shell, black/white themes, mobile layout (390 px, no horizontal scroll, 24 px targets), WCAG 2.2 AA checks (axe 0 violations on audited screens), client error + Web Vitals monitoring (`client_events`), lazy-loaded heavy engines.
- Database: 18 migrations (phase A backward compatible, phase B after the new site is live), each with a rollback; rehearsal passed on the production schema snapshot (`docs/reports/migration-rehearsal.md`); daily automation compatibility kept (trusted writer path, back-dated inserts, counters preserved).
- Performance: index-backed feeds and search, set-wise RLS, broadcast realtime; flat latency from 1k to 100k beings (`docs/reports/performance.md`).

## Honest "unavailable" states (feature flags, no fake behaviour)
Ali assistant (`features.ali=false`, needs an AI provider), voice/video calls (`features.calls=false`, needs TURN/WebRTC infrastructure), Spaces (live audio — "coming soon"), Ads manager (`features.ads=false`), Membership/Premium payments (no payment provider; plans shown as coming soon), Shop purchases limited to the existing Starseeds catalogue.
