# Remaining gaps, limitations and risks

## Blocked — needs the owner (access or approval)
| # | Item | Why blocked | What is needed |
|---|---|---|---|
| B1 | **AWS Amplify** app, branches, domain, env vars, build logs, staging deploy | this environment has no AWS access | connect the repo in Amplify (Web Compute/SSR), set the env vars from `docs/06-deployment-amplify.md`, create `staging` |
| B2 | **Staging Supabase project** | no access to create projects/branches | create a staging project or branch, apply baseline + migrations, run `npm run test:rls` / `npm run test:e2e` against it |
| B3 | **Production database migrations** (phase A 000001…000820, phase B 000900/000910) | requires your explicit approval (no production change was made) | fresh backup, then the plan in `docs/06-deployment-amplify.md` |
| B4 | **Supabase dashboard settings** | not reachable from here | TOTP MFA on, leaked-password protection, redirect URLs, SMTP, then bootstrap one super admin (enrol TOTP first) |
| B5 | Deploy Edge Function `link-preview` + `ALLOWED_ORIGINS` | production change | `supabase functions deploy link-preview` |

## Known limitations (documented, not hidden)
| # | Limitation | Impact | Follow-up |
|---|---|---|---|
| L1 | CSP keeps `script-src 'unsafe-inline'` (Next.js hydration) | XSS defence relies on React escaping (user content is never HTML) | nonce-based CSP via middleware |
| L2 | Followers-only/private media is served from public buckets by unguessable URL (listing removed in phase B) | anyone with the exact URL can open the file | private bucket + signed URLs |
| L3 | Link-preview DNS rebinding window (validate, then fetch resolves again) | low; IPv6 forms closed | egress proxy or pinned-IP connect |
| L4 | `following` feed is fan-in on read (one index probe per followed being) | fine at 25–500 follows; slower for beings following thousands | fan-out-on-write timelines if needed |
| L5 | Realtime fan-out not load-tested with thousands of connected clients | design avoids per-client RLS checks (broadcast topics) | load test on staging |
| L6 | Load tests ran on a shared 4-vCPU container, not on Supabase compute | throughput numbers are a floor | repeat on staging |
| L7 | Demo posts show the engagement counters written by the existing daily automation (e.g. "12,847 Resonance" on a demo post with 0 reaction rows) | demo numbers look like real engagement | owner decision: keep (automation must be preserved), label demo content, or stop writing counters in the automation |
| L8 | Ali assistant, calls, Spaces, ads, paid membership are "unavailable" states | features need external providers (AI, TURN, payments) | connect providers, then flip flags |
| L9 | Academy lesson text ships in the client bundle | fine while all courses are free | serve paid lessons server-side |
| L10 | Mentions only for ASCII handles (handles are `a-z0-9_`); hashtags work in every script | `@דני` is plain text | Unicode handles would need a product decision |
| L11 | No reserved-handle list (`admin*`, `official*`) | impersonation via handle still possible (display names are sanitised) | reserved prefixes in signup/handle change |
| L12 | Suspended/banned accounts keep a valid access token up to 1 h | writes are re-checked by `is_active_user` in triggers; some reads continue | shorter JWT expiry or session revoke on ban |
| L13 | `transmissions.pinned` shared by profile pins and community pins | a community-pinned post can show as the author's profile pin | separate columns |
| L14 | Composer Schedule/Place tools from the design not implemented | no server scheduling / place storage | scheduled posts table + worker |
| L15 | Explore static sections (Paths, Lineage wall, Challenges) not ported | they would require invented data | build from real data when available |
| L16 | Splash screen from the design not implemented | cosmetic | — |
| L17 | Bulk deletion of several accounts in one SQL statement can fail on community hand-over | admin console deletes one at a time | heir selection excluding co-deleted accounts |

## Production data notes
- The messaging agent ran one read-only, structure-only `SELECT` on production (byte lengths of message payloads, no content) during discovery; no other production query or change was made (all other work used local stacks).
- Baseline counts and checksums for the go-live comparison are in `docs/reports/data-integrity.md`.
