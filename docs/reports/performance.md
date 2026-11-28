# Performance & load tests

**Date:** 2026-11-28 · **Environment:** isolated local Supabase stack (`sbrehearsal`, Postgres 17, default Supabase local tuning) inside a 4-vCPU / 15 GB cloud container that was **shared with other work** during the runs (load average 6–27 on 4 cores). Production was never load-tested or contacted.
**Tools:** `scripts/perf/seed_scale.sql` (synthetic beings, posts, replies, follows, reactions — `is_test`, never production), `scripts/perf/run_scales.sh` (grows one dataset 1k → 10k → 100k and benchmarks each step), `scripts/perf/run_bench.sh` + `bench_*.sql` (pgbench; every transaction runs as a random being through `set local role authenticated` + JWT claims, i.e. **through RLS exactly like PostgREST**).

## What a "scenario" is
| Scenario | Call (as a random signed-in being) |
|---|---|
| latest | `get_feed('latest', 30)` |
| best | `get_feed('best', 30)` (For you) |
| following | `get_feed('following', 30)` (25 follows per being) |
| profile | `get_profile(handle)` + `get_feed('profile_posts', 30, …)` |
| thread | `get_thread(id)` of a post with replies |
| search | `search('perf <n>', 'all', 20)` (beings + posts + tags + communities) |
| react | `toggle_reaction(id, 'resonate')` (counters, notification, rate-limit log) |
| post | `insert into transmissions` (all triggers: validation, rate limit, hashtags, mentions, counters, realtime broadcast) |

## Datasets
| Scale | profiles | transmissions | follows | reactions | seed time |
|---|---|---|---|---|---|
| 1k | 1,062 | 7,811 | 25,821 | 11,200 | 6 s |
| 10k | 10,062 | 69,750 | 250,798 | 117,364 | 49 s |
| 100k | 100,062 | 586,634 | 2,500,777 | 1,126,437 | 412 s |

## Before the fixes (1k beings, 20 clients)
| Scenario | avg latency | tps |
|---|---|---|
| best | 3,447 ms | 5.8 |
| following | 2,982 ms | 6.7 |
| search | 4,663 ms | 4.3 |
| react | 369 ms | 54 |
| latest | 73 ms | 274 |
Root causes (confirmed with `EXPLAIN ANALYZE`, matching the architecture review D1–D7): the RLS policy called 2–3 SECURITY DEFINER functions per row (≈ 60 µs/row); ranked feeds re-scored the 1,500 newest posts per call; the following feed's `OR` defeated the author index; search ranked every match; `post_json` counted `post_views` per post. Fixed in migration **000810** (see `docs/01-architecture.md` → Feeds).

## After the fixes
Single client = latency of one request on an otherwise idle database connection; 16 clients = throughput under contention on 4 shared vCPUs.

### Single client (avg latency, ms)
| Scenario | 1k | 10k | 100k |
|---|---|---|---|
| latest | 14.0 | 14.6 | 16.2 |
| best | 22.6 | 22.5 | 27.5 |
| following | 48.0 | 56.1 | 45.5 |
| profile | 3.0 | 4.3 | 3.3 |
| thread | 2.8 | 8.6 | **2.0** † |
| search | 16.3 | 75.1 | **33.9** † |
| react | 9.2 | 45.7 | **4.5** † |
| post | 3.1 | 2.8 | 3.2 |

### 16 concurrent clients (avg latency ms / transactions per second)
| Scenario | 1k | 10k | 100k |
|---|---|---|---|
| latest | 159 / 100 | 127 / 126 | 78 / 206 |
| best | 163 / 98 | 469 / 34 | 135 / 119 |
| following | 537 / 30 | 557 / 29 | 320 / 50 |
| profile | 27 / 602 | 32 / 500 | 17 / 923 |
| thread | 20 / 786 | 58 / 274 | **11 / 1,410** † |
| search | 84 / 191 | 442 / 36 | **172 / 93** † |
| react | 71 / 225 | 360 / 44 | **29 / 553** † |
| post | 36 / 446 | 32 / 500 | 29 / 549 |
No failed transactions in any run.

† Re-measured at 100k after two further fixes found by this test (the first 100k pass showed search 1,057 ms single / 9,027 ms at 16 clients, and react 277 ms / 2,745 ms):
- **search**: under RLS Postgres cannot use the full-text GIN index because `@@` is not leakproof, so every row was policy-checked. `private.search_post_ids` now finds the ids of the newest 1,000 matches through the index (owner context, plan chosen by a capped probe for rare vs. common terms) and the rows are read under RLS — visibility unchanged (tests: stranger vs. follower). Measured at 100k: no match 5 ms, rare terms 40–55 ms, a word present in every post ≈ 200 ms.
- **react/thread**: the benchmark's own target-picking query cost 324 ms per transaction; targets now come from precomputed tables, so the numbers are the RPC alone (`toggle_reaction` 4.5 ms).
The 10k column was measured before these two fixes and with the heaviest machine contention (load average 17–27), which explains the 10k > 100k anomalies for best/search/react.

### Other read paths at 100k (single call, ms)
media 6.5 · tag 49 · hashtag 1.5 · profile likes 5.8 · profile replies 4.2 · bursts 0.8 · hot 17 · top 17 · rising 19 · search suggest (typeahead) 52.

## Interpretation
- **Scales flat from 1k to 100k beings** for every read path: index-backed candidate sets mean the work per request depends on the page size, not on the table size.
- **The heaviest path is `following`** (≈ 45 ms single, 50 tps on 4 shared vCPUs at 100k): fan-in on read costs one index probe per followed being. With 25 follows it is fine; a being following thousands of accounts costs proportionally more. Next step if needed: fan-out-on-write timelines (not required at the current scale).
- **Writes are cheap** (post 3 ms, reaction 4.5 ms) including validation, rate-limit attempt log, counters, notifications and the realtime broadcast.
- Throughput numbers are a **floor**: 4 vCPUs shared with builds, browsers and other test runs. A dedicated Supabase instance (even the small compute tier) has more headroom; concurrency is ultimately bounded by the Supabase pooler and compute size.
- Front-end: route JS (gzip, incl. shared and layout chunks) is 199–215 KB for the heaviest creative routes after lazy-loading the engines (`/games` 234 → 214 KB, `/beams/create` 233 → 199 KB); public pages are server-rendered and cached (60 s revalidate).

## Not covered / limits
- No test against production or a staging Supabase project (no access granted) — Supabase compute size, pooler limits and network latency are not included.
- No browser-level load test (Amplify SSR concurrency); Amplify scales SSR compute automatically, and public pages are cacheable.
- Realtime fan-out at scale (thousands of connected clients) was not load-tested; the design avoids per-client RLS checks (broadcast topics), which is the known Supabase Realtime bottleneck.

Raw outputs are kept outside the repository (session scratchpad: `bench_final.txt`, re-run at 100k recorded above).
