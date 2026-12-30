# 08 — Organic exposure model ("For you")

Implementation: `supabase/migrations/20261130000100_ranking_v2.sql` (`private.for_you`, `private.viewer_context`,
`private.post_signals`, `private.compute_reputation`). Tests: `supabase/tests/ranking.test.sql` (39 checks).
Research: `docs/research/x-algorithm-study.md` — a study of X's open-source recommendation code. That code is
AGPL-3.0; **nothing was copied**. We adopted principles and re-implemented them independently in SQL.
Sponsored content is a separate system (`docs/04-business-ads.md`) and never enters this pipeline.

## What decides what a being sees
```
candidate sources ─► scoring ─► heuristics ─► page
```
| Stage | What happens | Why (principle from the study) |
|---|---|---|
| **Sources** (bounded, index-backed, read under the viewer's RLS) | global quality (top by ranking key, 30 days) · in-network (≤10 newest posts per followed being, 7 days) · social proof (posts that beings you follow resonated with or transmitted, 72 h) · communities you joined · exploration (newest posts, 48 h) | followers first; recommendations are a second lane; "liked by people you follow" is the first step of spread |
| **Scoring** | `score = (quality + fresh_base) × decay × author × relationship × feedback` | below |
| **Heuristics** | same-author decay; reserved exploration slots; low-reputation authors are not recommended to strangers | one author cannot fill a page; every post gets a capped chance; graduated reach |
| **Page** | offset paging over one stable ordering; each item carries `rank_reason` (following · affinity · trending · new_voice · lineage) | explain why a post is shown |

### Scoring terms
- **Engagement** `E = 1·Resonate + 1.5·Activate + 2·Transmit + 1.5·Codex + 3·Reply − 10·Dissonance − 20·report − young reactions`
  (conversation > redistribution > approval; negative feedback outweighs any single positive).
  `quality = ln(1 + E)` — log-damped so popularity has diminishing returns — adjusted ±30 % by **engagement per view**
  once a post has ≥ 20 views (reactions per impression, not raw counts, so reach alone does not win).
- **Time**: `decay = 0.5^(age / half-life)`, half-life 24 h. `fresh_base` gives a brand-new post a non-zero score.
- **Author** `= (0.6 + 0.4 × reputation) × reach`. Reputation ∈ [0,1] from account age, follow-ratio dampening
  (mass-following accounts), confirmed email, platform strikes in 90 days, and how many beings blocked/muted the author.
- **Paid reach**: a member's `reach` is multiplied by their plan (Plus ×1.10, Premium ×1.25, Authority ×1.40; `private.member_reach`).
  It is stated on `/membership` and in the terms. It scales quality, it never replaces it.
- **Relationship**: following ×1.5 · affinity `1 + 0.35·ln(1 + your reactions/replies to this author in 30 days)` ·
  social proof `1 + 0.25·ln(1 + followed beings who engaged)` · same lineage ×1.1 (out-of-network only).
- **Viewer feedback**: already seen in 3 days ×0.4 · "Not interested" hides the post and lowers the same author ×0.5
  per signal for 30 days · mutes, muted words and blocks are hard filters.

### How content gets first exposure, and how it goes viral
1. A new post is immediately a candidate for every follower (no engagement required).
2. It is also in the exploration pool: one slot in every 8 positions is reserved for the best **low-exposure** post
   (exposure = views + weighted engagement, budget 30; eligibility ends at 3× the budget or after 48 h), ordered by
   recency × author reputation, with a ×1.3 lift for authors younger than 14 days. This is the channel for new
   creators with no followers.
3. Reactions from followers put the post in *their* followers' feeds through social proof.
4. Enough engagement per view lifts it into the global quality source, where everyone can see it.

### Manipulation, spam, fake engagement
- Reactions made while the reacting account is younger than 48 h are tracked (`transmission_stats.young_eng`) and
  subtracted from ranking — sock puppets cannot buy reach (they still show in the visible counter).
- Reports count only from established beings; staff posts are never auto-hidden (000820).
- Reputation: mass-following, strikes, blocks/mutes received all lower how widely an author is recommended.
  Authors with reputation < 0.1 are shown to their followers but not recommended to strangers.
- Trending counts **distinct established authors** per hashtag, so one account (or a batch of new ones) cannot push a tag.
- Rate limits count attempts (000820). Staff can apply a transparent **reduced reach** (×0.5 / ×0.25 / followers only):
  audited, the being is notified and can appeal — never a secret shadow-ban.

### Diversity
Same-author decay `0.25 + 0.75 × 0.6^n` for the n-th post of an author on a page; exploration slots; sources mix
in-network and out-of-network; "Following" remains a pure chronological feed, and Hot / New / Rising / Top are
explicit sorts the user controls.

## Interests: what each being likes
Migration `20261230220000_interests.sql`, tests `supabase/tests/interests.test.sql`, browser code `src/features/interests/`.
Follows and affinity say *who* someone likes. Interests say *what*:

1. **Subjects.** A post is matched to subjects (17: Space, Dreams and sleep, Consciousness …) by word patterns when it is
   written (`private.transmission_topics`). No AI call, no cost per post. On the live posts of Dec 2026, 91 % matched at
   least one subject. The browser holds the same list (`topics.ts`; a unit test keeps them equal) for articles and courses.
2. **A score per subject and being**, computed on request, so a like changes the next page and an undo takes it back.
   Repost 2 · reply 2 · own post 1.5 · save 1.5 · like 1 · opened 0.8 · really read 0.4 · "Show more like this" 3 ·
   "Not interested" −2, each split over the post's subjects and halved every 21 days. Scrolling past a subject counts
   softly against it, and only when the being does like other things. A choice in `/settings/interests` wins.
3. **Use.** For you: multiplier `e^(0.9 × fit)`, and a source of unseen posts (120 days) about liked subjects which age
   slower, so a small network has something to show. Beams (`get_beams`), Who to follow, and, in the browser, knowledge
   cards, the Reading Room, courses, communities and popular posts follow the same scores.
4. **Not a bubble.** Same-subject decay (each further post keeps 70 %, never below 30 %), the exploration slots and everything else stay, so other subjects keep appearing.
5. **Private.** Reading is stored as a daily total per subject, never as a list. The being can see, change, reset or turn
   it all off; it is in their data export and is never used for ads.

## Tuning without a deploy
Every number above is a row in `private.ranking_params` (default, min, max). Staff change them in
**Admin → Ranking** (`admin_set_ranking`, audited; reset = default), preview "the feed as this being sees it" with
the score breakdown per post (`admin_ranking_preview`) and watch exposure health (`admin_ranking_health`):
share of views going to the top 1 % of authors, share going to new creators, share of posts reaching 5 views,
dissonance and report rates.

## From a new network to millions
| Stage | What to change | Already in place |
|---|---|---|
| < 1k beings (today) | long half-life (24–48 h), exploration every 8, relaxed author decay | all sources work on a tiny graph; everything is one pool |
| 1k – 100k | shorten half-life (12–24 h), exploration every 15–20, raise `rate_weight`, raise `trust_min_age_hours` | affinity, social proof, reputation, reduced reach, index-backed pools |
| 100k + | precompute per-viewer candidate tables (fan-out on write), nightly graph reputation (PageRank), community/embedding sources, a learned ranker replacing the score formula | the pipeline contract (sources → score → heuristics) and `private.for_you` signature stay; `private.rank_score` remains for Hot/Top/Rising |

## Measured
39/39 behaviour and permission tests. One "For you" request on the demo dataset: ≈ 45 ms through RLS (pool of
~180 candidates). Scale behaviour of the candidate indexes: `docs/reports/performance.md`.

## Known limits
- Impressions are per being per day (`post_views`), not per feed position. Reading time feeds the reader's own interests
  only; a post's "quality" still uses explicit reactions and views.
- Subjects come from words, so irony and pictures without text are not understood.
- Reputation is a formula, not a graph algorithm, until the network is large enough for PageRank to be meaningful.
- Affinity and social proof are computed per request with caps (400 reactions, 300 follows); beyond that they need
  a maintained table.
