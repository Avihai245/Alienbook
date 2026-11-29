# X / Twitter recommendation algorithm — grounded study for our exposure model

Status: research input for design. Nothing here is a design decision yet.
Source studied: local clone at `/home/user/twitter/the-algorithm` (single commit `c54bec0`, 2025-09-03, "update for-you recommendations code"). Licence of the source: AGPL-3.0 (`COPYING`).

## 0. How to read this document

- Every claim cites a file in the clone plus a parameter name or a short quote. Paths are relative to the repo root. Abbreviations:
  - `HM/` = `home-mixer/server/src/main/scala/com/twitter/home_mixer/`
  - `TM/` = `tweet-mixer/server/src/main/scala/com/twitter/tweet_mixer/`
  - `EB/` = `src/java/com/twitter/search/`
  - `SC/` = `src/scala/com/twitter/simclusters_v2/`
  - `RG/` = `src/scala/com/twitter/interaction_graph/`
  - `TC/` = `src/scala/com/twitter/graph/batch/job/tweepcred/`
  - `VF/` = `visibilitylib/src/main/scala/com/twitter/visibility/`
  - `FRS/` = `follow-recommendations-service/`
- "Default" means the default written in code. Almost every number is a *feature-switch parameter*: production overrides it remotely and the live value is not in the repo. Treat defaults as "the value an engineer thought was a sane fallback", not as "what X runs today".
- Three confidence levels are used: **verified in repo**, **verified in companion repo** (fetched from `twitter/the-algorithm-ml`, not part of the clone), and **not verified** (listed in section 14).
- Important caveat about the snapshot: the top-level `README.md` and `home-mixer/README.md` describe the 2023 architecture (Earlybird + UTEG + CR-Mixer + FRS). The code in this snapshot is newer: `cr-mixer` is still present, but home-mixer now calls `tweet-mixer`, and there are new stages (Phoenix scorer, Grok-based filters, content exploration tiers) that the READMEs do not mention. Where README and code disagree, the code is reported and the disagreement is flagged.

---

## 1. Pipeline: how "what a user sees" is decided

### 1.1 Stages (verified)

`home-mixer/README.md` lists the For You stages: "Candidate Generation … Feature Hydration — Fetch the ~6000 features needed for ranking … Scoring and Ranking using ML model … Filters and Heuristics (Author Diversity, Content Balance (In network vs Out of Network), Feedback fatigue, Deduplication / previously seen Tweets removal, Visibility Filtering) … Mixing (Ads, Who-to-follow modules, Prompts)".

`RETREIVAL_SIGNALS.md`: candidate sourcing narrows "from approximately 1 billion to just a few thousand".

The actual order in code, `HM/product/scored_tweets/ScoredTweetsRecommendationPipelineConfig.scala`:

| # | Step | What it does | Evidence |
|---|------|--------------|----------|
| 1 | Query features | follow graph, RealGraph scores, impressions (bloom filter), feedback history, user state, languages, "low signal user" flag | `fetchQueryFeatures` |
| 2 | Candidate pipelines | run in parallel, then dedup keeping the first source | `candidatePipelines`, comment "Order matters. Duplicated candidates take the first occurrence" |
| 3 | Global filters | age, author present, own posts, retweet dedup, location, previously seen, previously served, feedback fatigue, blocked/muted authors | `globalFilters` |
| 4 | Scoring | heavy model, then reranking, then heuristic multipliers; a separate rule-based scorer for low-signal users | `scoringPipelines` |
| 5 | Post-scoring filters | slop, gore, NSFW, spam, violent, language, duplicate conversation | `postScoringFilters` |
| 6 | Selection | max 1 post per community and 3 community posts in total, sort by score, fixed-position exploration boosts, truncate | `resultSelectors`, `HM/product/scored_tweets/selector/KeepTopKCandidatesPerCommunity.scala` |
| 7 | Post-selection | visibility hydration, out-of-network NSFW drop, quote/media dedup, cold-start filter | `postSelectionFilters` |
| 8 | Mixing | `HM/product/for_you/ForYouScoredTweetsMixerPipelineConfig.scala`: debunch out-of-network, conversation modules, who-to-follow, ads, prompts | `resultSelectors` |

Candidate pipelines actually wired in this snapshot (step 2): static, cached scored tweets, Earlybird in-network, direct UTEG, tweet-mixer, content exploration, lists, backfill, communities. The FRS tweet pipeline (`ScoredTweetsEarlybirdFrsCandidatePipelineConfig`) still exists as a file but is not in the list.

### 1.2 Volumes per stage (verified defaults)

| Quantity | Default | Parameter / constant | File |
|---|---|---|---|
| In-network posts fetched | 600 (query builder asks 660) | `InNetworkMaxTweetsToFetchParam`; `MaxTweetsToFetch = 660` | `HM/product/scored_tweets/param/ScoredTweetsParam.scala`; `…/query_transformer/earlybird/EarlybirdInNetworkQueryTransformer.scala` |
| Followed accounts considered | 1500 | `MaxFollowUsers = 1500` | same transformer |
| Lookback for in-network | 24 h; 48 h for light/new user states | `DefaultSinceDuration`, `ExpandedSinceDuration`, `UserStatesForExtendedSinceDuration` | same transformer |
| Out-of-network from tweet-mixer | 400 | `TweetMixerMaxTweetsToFetchParam` | `ScoredTweetsParam.scala` |
| "Liked by people you follow" (UTEG) | 800 requested, top 300 kept | `MaxTweetsToFetch = 800`; `UTEGMaxTweetsToFetchParam = 300` | `…/query_transformer/UtegQueryTransformer.scala`; `…/filter/UtegTopKFilter.scala` |
| Lists / backfill / communities scored | 100 / 200 / 100 | `QualityFactor.*MaxTweetsToScoreParam` | `ScoredTweetsParam.scala` |
| Hard age limit for any candidate | 48 h | `CustomSnowflakeIdAgeFilter(StaticParam(48.hours))` | pipeline config |
| Posts returned by scoring | 50 | `ServerMaxResultsParam` | `ScoredTweetsParam.scala` |
| Posts per For You page | 35 | `for_you_server_max_results` | `HM/product/for_you/param/ForYouParam.scala` |
| Scored-result cache | 3 min, refetch when < 30 unseen cached | `CachedScoredTweets.TTLParam`, `MinCachedTweetsParam` | `ScoredTweetsParam.scala` |

Under load the number of candidates scored shrinks automatically: `LinearLatencyQualityFactorConfig(qualityFactorBounds = … minInclusive = 0.1, maxInclusive = 1.0 …)` multiplies each "max tweets to score" value (`ScoredTweetsModelScoringPipelineConfig.scala`).

### 1.3 In-network vs out-of-network

- Stated proportion: `README.md`, search-index row: "Find and rank In-Network posts. ~50% of posts come from this candidate source." There is no "50%" constant in code. The balance is an emergent result of four mechanisms:
  1. candidate budget (600 in-network vs 400 + 300 out-of-network);
  2. a score multiplier on out-of-network posts: `OutOfNetworkScaleFactorParam` default **0.75** (`ScoredTweetsParam.scala`; applied by `RescoreOutOfNetwork` in `HM/product/scored_tweets/scorer/RescoringFactorProvider.scala`);
  3. a layout rule: at most **2** consecutive out-of-network items, `MaxConsecutiveOutOfNetworkCandidates = 2` (`ForYouScoredTweetsMixerPipelineConfig.scala`, selector `DebunchCandidates`);
  4. a user preference that switches out-of-network off entirely: `AllowForYouRecommendationsGate` ("disables out of network candidate pipelines when the AllowForYouRecommendations user preference is set to false", `HM/functional_component/gate/AllowForYouRecommendationsGate.scala`).
- A retweet by a followed account of an out-of-network post counts as in-network for the older scaler: "In-Network Retweets of Out-Of-Network tweets should not have this multiplier applied" (`HM/functional_component/scorer/OONTweetScalingScorer.scala`, `ScaleFactor = 0.75`).

### 1.4 Where out-of-network candidates come from

`TM/product/home_recommended_tweets/HomeRecommendedTweetsRecommendationPipelineConfig.scala` lists about 35 sources. Grouped by principle:

| Family | Idea | Example pipelines |
|---|---|---|
| Social proof graph | posts liked by accounts you follow, weighted by your affinity to them | `utegCandidatePipelineConfigFactory` |
| Item-to-item collaborative filtering | "people who engaged with what you engaged with also engaged with…" | `utgTweetBased…`, `uvgTweetBased…` (user-tweet / user-video graph) |
| Community embeddings | posts popular in the communities you belong to, or similar to posts you liked | `simclustersInterestedIn…`, `simclustersTweetBased…`, `simclustersProducerBased…` |
| Dense embeddings | learned user/post vectors and nearest-neighbour search | `twHIN…`, `deepRetrieval…`, `contentAnn…` |
| Popularity | popular in your location / topic | `popularGeoTweets…`, `popularTopicTweets…`, `popGrokTopicTweets…` |
| Exploration | new/low-view posts matched by content | `contentExploration…` (several tiers) |
| Search history | posts matching recent searches | `qigSearchHistoryTweets…` |

Seeds for the item-based sources are the viewer's own recent actions, read from the user signal service (section 9). Blending across sources is round-robin or signal-priority (`TM/functional_component/TweetMixerFunctionalComponents.scala`), capped at `LightRankerMaxResultsParam = 500`.

---

## 2. Initial exposure: how a new post gets its first impressions

1. **Delivery to followers is the base case.** In-network retrieval is a recency-bounded search over the viewer's followed accounts: `EB/README.md`: "given a list of following users, find their recently posted tweets. Earlybird (Search Index) is the major candidate source for in-network tweets across Following tab and For You tab." A post with zero engagement is still a candidate for every follower who opens the app within 24–48 h.
2. **A cheap first-pass ranker orders those candidates.** `src/python/twitter/deepbird/projects/timelines/scripts/models/earlybird/README.md`: "The Earlybird light ranker is a logistic regression model which predicts the likelihood that the user will engage with a tweet." Static inputs listed there: is retweet, has link, has trend words, is reply, "A score for the static quality of the text … Based on the factors such as offensiveness, content entropy, 'shout' score, length, and readability", and "tweepcred". Real-time inputs: "Number of tweet likes/replies/retweets" and "pToxicity and pBlock scores provided by health models". The README itself warns: "the light ranker is an old part of the stack … The current model was last trained several years ago, and uses some very strange features."
3. **Engagement counters reach the index in near real time.** Same README: "Signal Ingester: the ingester for Realtime Features … mostly social engagements like retweetCount, favCount, replyCount". `EB/README.md`: "Feature Update Service feeds feature updates such as up-to-date engagement (like, retweets, replies) counts to Earlybird."
4. **Recency is a multiplier, not a filter, inside the window.** Age decay in the linear scorer is a sigmoid: `base + (maxBoost - base) / (1 + exp(slope * (age - halflife)))` with age in minutes (`EB/common/relevance/features/AgeDecay.java`). Thrift defaults: `slope = 0.003`, `halflife = 360.0` ("the age, in minutes, where the age score of a tweet is half of the latest tweet"), `base = 0.6` ("the minimal age decay score a tweet will have") — `src/thrift/com/twitter/search/common/ranking/ranking.thrift`, `ThriftAgeDecayRankingParams`. So a post never drops below 60% of its fresh score from age alone; the 24/48 h window does the hard cut.
5. **Short-window velocity features feed the heavy ranker.** Real-time aggregates keyed by post use a 30-minute half-life: `halfLives = Set(30.minutes)` and `Set(30.minutes, Duration.Top)` for `real_time_tweet_aggregates_v1…v7` (`src/scala/com/twitter/timelines/prediction/common/aggregates/real_time/TimelinesOnlineAggregationConfigBase.scala`). Negative actions ("don't like") are aggregated in the same windows (`labels = TweetLabels ++ TweetNegativeEngagementDontLikeLabels`).
6. **First step out of network needs one like from a follower-of-viewer.** UTEG request: `minUserSocialProofSizes = … MinUserSocialProofSize = 1`, `socialProofTypes = Some(Seq(SocialProofType.Favorite))` (`UtegQueryTransformer.scala`); plus `UtegMinFavCountFilter` with `UtegMinFavCount = 1` counting only non-author likers.
7. **Community-level spread needs a small number of likes.** The persistent community embedding of a post is only stored once `favoriteCount.exists(_ >= MinFavoriteCount)` with `MinFavoriteCount = 8` (`SC/summingbird/storm/PersistentTweetJob.scala`). Seeds used for item-based retrieval need `UnifiedMinSignalFavCount = 10` (`TM/param/USSParams.scala`).
8. **Explicit exploration budget for cold posts (new in this snapshot).** Content-matched exploration sources stop serving a post once it passes a view cap: `ContentExplorationMaxViewCountThreshold = 100` (tier 1) and `ContentExplorationTier2MaxViewCountThreshold = 900` (tier 2) — `TM/param/TweetMixerGlobalParams.scala`, enforced by `TM/functional_component/filter/MaxViewCountFilter.scala` ("Filters out tweets that pass max view count for specific candidate pipeline"). The exploration source scans the last 6 hours (`now - 6 * 60 * 60 * 1000L`), up to 5 viewer categories, 100 posts per category, shuffled (`HM/product/scored_tweets/candidate_source/ContentExplorationCandidateSource.scala`). It is shown probabilistically, `ContentExplorationOnceInTimesShow = 3` ("If FS returns 3, it should return true once in 3 times", `TM/functional_component/gate/ProbablisticPassGate.scala`). All of this is behind switches that default to off.

Summary of the ladder a post climbs: followers (0 engagements needed) → followers-of-likers (1 like) → community neighbours (about 8–10 likes) → embedding-based and popularity sources (model-driven). A capped exploration lane runs beside it.

---

## 3. Engagement → exposure

### 3.1 The final score is a weighted sum of predicted probabilities (verified)

`HM/product/scored_tweets/scorer/NaviModelScorer.scala`: "Compute the weighted sum of predicted scores of all engagements". Newer path: `HM/util/RerankerUtil.scala` (`computeModelScores`, `aggregateWeightedScores`). Weights are parameters `home_mixer_model_weight_*` in `HM/param/HomeGlobalParams.scala`, object `ModelWeights`.

**All weight defaults in this repo are 0.0** (bounds −10000…10000). The real values are configuration, not code. They are published only in the companion repository.

### 3.2 Predicted actions in this snapshot (verified names, weights unknown)

From `HM/model/PredictedScoreFeature.scala` (`PredictedScoreFeatures` sequence) and label definitions in `src/scala/com/twitter/timelines/prediction/features/recap/RecapFeatures.scala`:

| Predicted action | Meaning (source of definition) | Weight param | Default |
|---|---|---|---|
| favorite | like | `FavParam` | 0.0 |
| reply | reply | `ReplyParam` | 0.0 |
| retweet | repost | `RetweetParam` | 0.0 |
| reply engaged by author | "logical OR of REPLY_REPLIED, REPLY_FAVORITED, REPLY_RETWEETED" by the post's author (`RecapFeatures.scala`) | `ReplyEngagedByAuthorParam` | 0.0 |
| good click v1 | open the conversation and like or reply ("post click engagements: fav, reply") | `GoodClickV1Param` | 0.0 |
| good click v2 | open the conversation and stay (stat name `click_dwell`, label `…uam_gt_2`) | `GoodClickV2Param` | 0.0 |
| good profile click | open author profile and engage there ("union of all binary features above") | `GoodProfileClickParam` | 0.0 |
| video quality view | "50% of the video has been on-screen and playing for 10 consecutive seconds or 95% of the video duration" (`unified_user_actions/…/action_info.thrift`); only for videos ≥ 10 s (`EnableTenSecondsLogicForVQV = true`) | `VideoQualityViewParam` | 0.0 |
| video quality watch / watch time ms | longer video consumption | `VideoQualityWatchParam`, `VideoWatchTimeMsParam` | 0.0 |
| bookmark | bookmark | `BookmarkParam` | 0.0 |
| share | share | `ShareParam` | 0.0 |
| dwell | time on the post in feed | `DwellParam` | 0.0 |
| negative feedback v2 | "union of bad profile click engagements and existing negative feedback" (show less, block, mute, report from profile) | `NegativeFeedbackV2Param` | 0.0 |

Parameters also exist (not in the active list) for open link, screenshot, tweet-detail dwell 15 s, profile dwell 20 s, share-menu click, report (`ReportParam`, bounds −20000…0), weak/strong negative feedback (bounds −1000…0).

### 3.3 Weights published in the companion repo (verified there, April 5 2023; not in this repo)

Fetched from `twitter/the-algorithm-ml`, `projects/home/recap/README.md`:

| Action | Weight |
|---|---|
| like | 0.5 |
| repost | 1.0 |
| reply | 13.5 |
| good profile click | 12.0 |
| video playback 50% | 0.005 |
| reply engaged by author | 75.0 |
| good click | 11.0 |
| good click v2 (stay ≥ 2 min) | 10.0 |
| negative feedback v2 | −74.0 |
| report | −369.0 |

Same README: "the weights were originally set so that, on average, each weighted engagement probability contributes a near-equal amount to the score." Consequence: the weights are inverse-frequency normalisers as much as value judgements. A reply is rarer than a like, so its weight is larger; the 27:1 ratio does not mean one reply is "worth" 27 likes in raw counts.

These weights multiply **predicted probabilities for this viewer**, not raw counters. Copying them onto raw counts would be a misuse.

### 3.4 Other verified weightings of the same signals

| Where | Numbers | File |
|---|---|---|
| Light ranker training example weights | reply 9.0; like 1.0; repost 1.0; profile click 1.0; click 0.3; open link 0.1; photo expand 0.03; video playback 50% 0.01 | `src/python/twitter/deepbird/projects/timelines/scripts/models/earlybird/example_weights.py`, `DEFAULT_WEIGHT_BY_LABEL` |
| Per-viewer "high quality source" seed score (which of my past interactions should drive retrieval) | reply 20; repost 15; quote 15; like 10; bookmark 5; share 5; not interested −10; mute −15; block −20; report −20; exponential time decay rate 4.0 per day when enabled | `TM/param/HighQualitySourceSignalParams.scala`; formula in `TM/functional_component/hydrator/HighQualitySourceSignalQueryFeatureHydrator.scala` (`calculateScore(signal) * Math.exp(-decayRate * timeDiffDays)`) |
| Blend priority of seed types | like 0.2; bookmark, share, repost, reply 0.15 each | `TM/feature/USSFeatures.scala`, `getWeightedSignalPriority` |
| UTEG candidate ordering | `utegScore + ebScore * 2` | `HM/product/scored_tweets/filter/UtegTopKFilter.scala` |
| Earlybird linear scorer | uses `log2`-scaled counters: `retweetCountPostLog2`, `favCountPostLog2`, `replyCountPostLog2`; weights come from the request, defaults 0 | `EB/earlybird/search/relevance/scoring/LinearScoringFunction.java`, `LinearScoringParams.java` (`DEFAULT_FEATURE_WEIGHT = 0`) |

Consistent ordering across all four: reply > repost/quote > like > bookmark/share > click > passive view. Negative actions are at least as large in magnitude as the strongest positive one.

### 3.5 Negative signals — three separate mechanisms

1. **Predicted negatives inside the score.** If the weighted sum is negative the score is squashed into a tiny positive band below every positive candidate: `(combinedScoreSum + negativeModelWeightsSum) / modelWeightsSum * Epsilon` with `Epsilon = 0.001`; otherwise `combinedScoreSum + Epsilon` (`RerankerUtil.scala`). Ordering among negatives is kept; nothing is ever negative. In the reranking path, a negative head only contributes when it crosses a threshold: `NegativeScoreConstantFilterThresholdParam` default `1e-3`, `NegativeScoreNormFilterThresholdParam` default `0.15` (score divided by the max of that head in the request), each behind a switch that defaults to false (`HomeGlobalParams.scala`).
2. **Explicit "show fewer" feedback.** Hard filter for 14 days (`FeedbackFatigueFilteringDurationParam` default `14.days`, `HM/functional_component/filter/FeedbackFatigueFilter.scala`), then a recovering multiplier for 140 days: `DurationForDiscounting = 140.days`, `ScoreMultiplierLowerBound = 0.2`, upper 1.0, four increments (`HM/functional_component/scorer/FeedbackFatigueScorer.scala`). Formula: `multiplier = (daysSince / 35) * 0.2 + 0.2`. It applies to the author, and also to the people whose like/follow/repost caused the recommendation (`authorsToDiscount`, `likersToDiscount`, `followersToDiscount`, `retweetersToDiscount`).
3. **Negatives as retrieval filters.** A seed is dropped if the same post or its author has a later negative action: `negativeSignals.contains(signalId) || authorIdOpt.exists(…)` (`TM/feature/USSFeatures.scala`, `NegativeFeatures = Set(AccountMutes, AccountBlocks, TweetReports, TweetDontLikes, TweetFeedbackNotrelevant, NegativeSourceSignal)`). Blocks and mutes are hard filters at read time (`ViewerBlocksAuthorRule`, `ViewerMutesAuthorRule`, `VF/rules/VisibilityPolicy.scala`).

Pair-level negatives also feed affinity: `RG/scio/agg_negative/InteractionGraphNegativeJob.scala` unions blocks, mutes, abuse reports, spam reports and unfollows. Unfollows are limited to 90 days "to prevent permanent 'shadow-banning' in the event of accidental unfollows … we treat unfollows as less critical than above 4 negative signals".

### 3.6 Dwell, profile clicks, video

- Dwell thresholds used as labels: post detail 8/15/25/30 s; profile 10/20/30 s (`RecapFeatures.scala`, `IS_TWEET_DETAIL_DWELLED_*`, `IS_PROFILE_DWELLED_*`).
- "Good click" as a retrieval signal means dwell ≥ 2 s on the post, "good profile click" ≥ 10 s: `GoodTweetClick = 10, // … Dwell Time Threshold >=2s`, `GoodProfileClick = 120, // … >=10s` (`user-signal-service/thrift/src/main/thrift/signal.thrift`).
- A profile click only counts when followed by engagement on the profile; a profile click followed by report/mute/block counts as negative (`IS_PROFILE_CLICKED_AND_PROFILE_*` block in `RecapFeatures.scala`).
- Video: a quality view requires both visibility and duration (section 3.2). Videos under 10 s are excluded from that head by default.

### 3.7 Heuristic multipliers applied after the model (verified)

`HM/product/scored_tweets/scorer/HeuristicScorer.scala` multiplies the score by the product of all rescorers (`rescorers.map(_(query, candidate)).product`):

| Rescorer | Default | Parameter |
|---|---|---|
| out-of-network | × 0.75 | `OutOfNetworkScaleFactorParam` |
| reply | × 0.75 | `ReplyScaleFactorParam` |
| author repetition | × `(1 − floor) · decay^index + floor`, decay 0.5, floor 0.25 | `AuthorDiversityDecayFactor`, `AuthorDiversityFloor` |
| author already impressed this session | same formula, index shifted by impressions already seen; off by default | `EnableImpressionBasedAuthorDecay`, `ImpressedAuthorDecayRescoringProvider.scala` |
| same source + same seed | decay 0.9, floor 0.8; off by default | `CandidateSourceDiversityDecayFactor`, `…Floor` |
| feedback fatigue | 0.2 → 1.0 over 140 days | section 3.5 |
| follower-count normalisation | enabled; alpha 100 (÷100), beta 100 000 000, gamma 5 000 000; inputs are author followers, is-retweet, is-reply | `MtlNormalization.*`, `RescoreMTLNormalization`. Formula is in `com.twitter.timelines.util.MtlNormalizer`, which is **not in the repo** |
| low-quality ("slop") score | × decay when flagged; default 1.0 = off | `GrokSlopScoreDecayValueParam` |
| viewer topic controls | show less × 0.05; show more × 20 | `ControlAiShowLessScaleFactorParam`, `ControlAiShowMoreScaleFactorParam` |
| live content | "Disabled in production"; in-network, author > 1 000 000 followers | `RescoreLiveContent` |

---

## 4. Quality and relevance signals

### 4.1 Author reputation: TweepCred (verified)

- What it is: PageRank over the user graph, scaled to 0–100. `TC/README`: "Tweepcred … uses the PageRank algorithm to rank users based on their influence."
- Graph: follow edges, optionally weighted by RealGraph (`TC/PreparePageRankData.scala`: "flock edges Flock.Edge / real graph input for weights InteractionGraph.Edge"; `--flock_edges_only … default true`, `--weighted … default false`). The README's description ("interactions (mentions, retweets, etc.) as edges") is looser than the code.
- Iteration: `--maxiterations … Default is 20`, `--jumpprob … default is 0.1`, `--threshold … default 0.001` (`TC/WeightedPageRank.scala`). The random-jump mass is not uniform; it is the per-user prior ("user mass"): `randomPagerank(N_i) = userMass(N_i) * ALPHA + deadPagerank * (1-ALPHA)`.
- Prior, `TC/UserMass.scala`: suspended → 0; verified → 100; otherwise `0.05` base + `0.5` if a valid device is attached, multiplied by account-age factor (`age > 30` days → 1.0, else `log(1 + age/15)`), floor 0.01, × `0.1` if restricted, × 100.
- Follow-ratio penalty on the prior: when `numFollowings > 500` and `(1 + followings)/(1 + followers) > 0.6`, mass is divided by `exp(5.0 * (ratio − 0.6))` (`threshAbsNumFriendsUMass = 500`, `threshFriendsToFollowersRatioUMass = 0.6`, `constantDivisionFactorGt_threshFriendsToFollowersRatioUMass = 5.0`).
- Follow-ratio penalty after PageRank, `TC/Reputation.scala`, `adjustReputationsPostCalculation`: when `numFollowings > 2500`, divide by `exp(3.0 * (ratio − 0.6) * log(log(numFollowings)))`, clamped to `[1, 50]` (`threshAbsNumFriendsReps = 2500`, `maxDivFactorReps = 50`). Comment: "reduce pagerank of users with low followers but high followings".
- Scaling: `130 + 5.21 * ln(pagerank)`, rounded and clamped to 0–100; comment: "max pagerank -> 95 / min pagerank -> 15".
- Use: light-ranker feature; new accounts get a "goodwill" value, `GOODWILL_REPUTATION = 17` ("below overall CDF of ~10%, default value for new users", `EB/common/relevance/features/RelevanceSignalConstants.java`); anti-gaming exemption above 65 and link-spam threshold 25 (section 7).

### 4.2 Pairwise affinity: RealGraph (verified)

- Definition: `RG/README.md`: "gradient boosting tree classifier to predict the likelihood of a Twitter user interacting with another user."
- Inputs: daily counts per directed pair, "public engagements like favorites, retweets, follows, etc. as well as private engagements like profile views, tweet clicks, and whether or not a user has another user in their address book". Feature names in code include likes, reposts, replies, mentions, quotes, photo tags, tweet clicks, link clicks, profile views, `TotalDwellTime`, `NumInspectedStatuses` (`RG/scio/common/FeatureGroups.scala`, `RG/scio/agg_client_event_logs`).
- Decay: daily exponential, `ONE_MINUS_ALPHA = 0.955`, `ALPHA = 1.0` (`RG/scio/agg_all/InteractionGraphAggregationConfig.scala`): `new = 0.955 × old + today`. Half-life ≈ 15 days. Edges are dropped below `0.955^60` and kept at most 60 days (`MIN_FEATURE_VALUE`, `MAX_DAYS_RETENTION`, `RG/scio/common/InteractionGraphUtils.scala`).
- Model: BigQuery ML `BOOSTED_TREE_CLASSIFIER`, `MAX_ITERATIONS = 20`, `SUBSAMPLE = 0.01`; inputs `num_days, num_tweets, num_follows, num_favorites, num_tweet_clicks, num_profile_views, days_since_last_interaction, label_types` (`RG/bqe/training/train_model.sql`). Label: any interaction on the following day.
- Use: (a) weight of each followed author in in-network retrieval (`authorScoreMap`, `EarlybirdInNetworkQueryTransformer.scala`), top `RealGraphCandidateCount = 1000`; (b) seed weights for "liked by people you follow" (`seedsWithWeights = weightedFollowings`, `UtegQueryTransformer.scala`); (c) heavy-ranker features; (d) follow recommendations.

### 4.3 Community relevance: SimClusters (verified)

- `SC/README.md`: producers with similar follower sets are clustered ("Producer-producer similarity is computed as the cosine similarity between users who follow each producer … Metropolis-Hastings sampling-based community detection"). Scale: "the Known For dataset covers the top 20M producers and k ~= 145000".
- Job defaults: `minActiveFollowers = 400`, `topK = 20000000`, `maxNeighbors = 400` (`SC/scalding/update_known_for/UpdateKnownFor20M145K2020.scala`). A producer is "Known For" at most one community.
- Viewer vector ("InterestedIn") = follow matrix × KnownFor, with `socialProofThreshold = 2` and `maxClustersPerUser = 50` (`SC/scalding/InterestedInFromKnownFor.scala`).
- Post vector: "When a tweet is created, its tweet embedding is initialized as an empty vector. Tweet embeddings are updated each time the tweet is favorited. Specifically, the InterestedIn vector of each user who Fav-ed the tweet is added to the tweet vector."
- Online job constants (`SC/summingbird/common/Configs.scala`): `HalfLife = 8.hours`, `topKTweetsPerCluster = 1600`, `topKClustersPerEntity = 50`, `OldestTweetFavEventTimeInMillis = 3.days`, `MinFavoriteCount = 8`.
- Retrieval thresholds (`TM/param/SimClustersAnnParams.scala`): post-to-post similarity ≥ 0.5 (`TweetBasedMinScoreParam`), author-based ≥ 0.7 (`ProducerBasedMinScoreParam`), 200 candidates each. `simclusters-ann/README.md` explains why cosine rather than dot product: "it avoids the bias of tweet popularity."

### 4.4 Topic and social proof (verified)

- `topic-social-proof/README.md`: the service "determines if the content falls under topics … while also providing relevance scores based on SimClusters Embedding".
- `graph-feature-service/README.md`: "how many of A's followings have favorited C", "how many of A's followings are following C".
- An older path required visible proof for out-of-network items: kept only if in-network, a reply, or it has liked-by / followed-by / topic context (`HM/product/scored_tweets/filter/ScoredTweetsSocialContextFilter.scala`). In this snapshot that filter is defined but not referenced by the main pipeline; `SocialContextFilter` is used only by the alternative `ForYouTimelineScorerCandidatePipelineConfig`.

---

## 5. New users and new creators (cold start)

### 5.1 Viewer with no graph

- Definition of "low signal": fewer than `LowSignalUserMaxSignalCount = 10` explicit actions (like, repost, reply, bookmark, share) in `LowSignalUserMaxSignalAge = 90.days`, **and** following fewer than `SmallFollowGraphSize = 5` accounts (`HM/product/scored_tweets/feature_hydrator/LowSignalUserQueryFeatureHydrator.scala`, `HM/util/SignalUtil.scala`). Gated by `EnableLowSignalUserCheck`, default false. (tweet-mixer uses 15 actions: `TM/param/USSParams.scala`.)
- For these viewers the ML scorer is skipped (`DenyLowSignalUserGate` on the model pipeline) and a rule-based scorer orders by source position with one post per author (`HM/product/scored_tweets/scorer/LowSignalScorer.scala`, `deduplicateAuthors`).
- Their feed is a fixed blend of non-personalised sources: popular topic posts 0.7, community-based 0.15, popular in location 0.15, everything else 0.01 (`LowSignalUserGrokTopicRatioParam`, `LowSignalUserSimclustersRatioParam`, `LowSignalUserPopGeoRatioParam`, `LowSignalUserBackfillRatioParam`, `TM/param/TweetMixerGlobalParams.scala`; selector comment: "Weave candidates together from non-personalized sources").
- Light and new viewer states get a 48 h in-network window instead of 24 h (section 1.2).
- Who-to-follow module is injected in the feed (`for_you_enable_who_to_follow = true`, minimum interval `1800.minutes`, `ForYouParam.scala`).
- Follow recommendation sources suited to an empty graph (`FRS/server/…/flows/post_nux_ml/PostNuxMlCandidateSourceRegistry.scala`, group `geoSources`): popular in country, popular in geohash, "quality follow" popularity, top organic follows, most searched accounts, PPMI locale follow. "Quality follow" is defined in `FRS/common/…/candidate_sources/geo/README.md`: a follow "that leads to visible engagement … on the day of the follow or within one subsequent day" with "no unfollowing, blocking, muting, or reporting".
- Other groups: `socialSources` (address book, mutual-follow prediction, triangular loops) and `activitySources` (repeated profile visits, recent engagement, similar-to-recent-follows).

### 5.2 Author with no followers

- Nothing in the base ranking boosts a new author. Their reputation prior is low (age factor `log(1 + age/15)` under 30 days, section 4.1) and the light ranker uses that feature.
- The follower-count normaliser (`MtlNormalization`, enabled by default) takes author followers as input; direction and size cannot be confirmed because the formula is outside the repo.
- The exploration lane in section 2 item 8 is the designed cold-start channel for posts: tiered eligibility (`ColdStartPostStatus.Tier1Ineligible` etc., `HM/product/scored_tweets/feature_hydrator/IsColdStartPostFeatureHydrator.scala`), view caps of 100 and 900, and viewer eligibility limited to accounts under `ContentExplorationViewerMaxFollowersParam = 100000` followers.
- A rule keeps cold-start posts out of the out-of-network slots in the normal path when enabled (`IsOutOfNetworkColdStartPostFilter`, `EnableColdStartFilterParam` default false): exploration posts only enter through their own lane and fixed positions (`ContentExplorationBoostPosParam = 100`, `SortFixedPositionCandidates.scala`).
- An in-network exploration slot surfaces followed authors the viewer has not been shown recently: pick followed authors not in recently served authors, take each one's best post by total engagement, show 1 at random (`HM/product/for_you/ForYouExplorationTweetsCandidatePipelineConfig.scala`; position 15, min interval 30 min; off by default).

---

## 6. Virality mechanics (how a post leaves the follower graph)

1. **Weighted social proof.** `src/scala/com/twitter/recos/user_tweet_entity_graph/README.md`: "UTEG generates the 'XXX Liked' out-of-network tweets … takes a user's weighted follow graph … returns the top-weighted tweets engaged based on # of users that engaged the tweet, as well as the engaged users' weights." Memory window: "in-memory user engagements over the past 24-48 hours". Each additional liker inside a viewer's follow set raises the post for that viewer; strong ties count more.
2. **Community embedding accumulation.** Each like adds the liker's community vector to the post (section 4.3) with an 8 h half-life. The post becomes retrievable for every viewer whose interests overlap those communities, through `topKTweetsPerCluster = 1600` per-community lists. Because the score decays, a post must keep collecting likes to stay in the list.
3. **Item-to-item co-engagement.** `src/scala/com/twitter/recos/user_tweet_graph/README.md`: "collaborative filtering & random walks … 1-hop, 2-hop, or even 3+hop traversals on the engagement graph". Defaults: `MinCoOccurrenceParam = 3`, `TweetBasedMinScoreParam = 0.5`, similarity `LogCosine` (`TM/param/UTGParams.scala`).
4. **Popularity lists** by location and topic (`TM/param/PopularGeoTweetsParams.scala`, 400 candidates).
5. **Brakes that every out-of-network candidate still passes:** × 0.75 score, max 2 consecutive, stricter safety policy (section 7), no replies unless to someone the viewer follows (`HM/product/scored_tweets/filter/OONReplyFilter.scala`: "removes recommended replies to not followed users"), and the viewer's own predicted negative reaction.

There is no "viral boost" constant. Spread is the sum of personalised retrieval hits; a post is viral when it qualifies for many viewers' candidate sets and then wins their individual ranking.

---

## 7. Anti-manipulation, spam, fake engagement

### 7.1 Reputation-gated rules in the search index (verified)

- Per-author cap: `maxHitsPerUser = 3` — "for anti-gaming we want to limit the maximum amount of hits the same user can contribute"; exemption: `maxTweepcredForAntiGaming = 65` — "if the tweepcred of the user is bigger than this value it will not be excluded by the anti-gaming filter" (`ranking.thrift`; `EB/earlybird/search/AntiGamingFilter.java`).
- Link spam vector (`EB/earlybird/search/relevance/scoring/SpamVectorScoringFunction.java`): a post with a non-media, non-news link from an author with reputation below `min_tweepcred_with_non_whitelisted_link = 25` is scored as spam unless it has at least `ENGAGEMENTS_NO_FILTER = 1` engagement or the author is verified. Comment: "Contains a non-media non-news link, definite spam vector."
- Scoring dampers exist for flagged authors and content: `offensiveDamping`, `spamUserDamping`, `nsfwUserDamping`, `botUserDamping`, `multipleHashtagsOrTrendsDamping` (`EB/earlybird/search/relevance/scoring/FeatureBasedScoringFunction.java`). Thrift defaults are 1.0 (no effect); live values are sent per request.
- Out-of-network reply penalty: "subtractive penalty applied after boosts for out-of-network replies", `outOfNetworkReplyPenalty = 10.0` (`ranking.thrift`).
- Text quality score at ingestion: weights length 0.5, entropy 0.25, readability 0.1, "shout" 0.1, links 0.05; offensive term/name damping 0.2 (`EB/common/relevance/scorers/TweetTextScorer.java`).

### 7.2 Engagement is never counted at face value

- Ranking uses predicted probability for the viewer, not raw counts; counters enter only as model features and in `log2` form (section 3.4).
- Social proof is weighted by the viewer's affinity to the liker (section 6.1); a like from an account nobody has affinity with moves nothing in UTEG.
- Community propagation adds the liker's *interest vector*; accounts with no real follow graph have an empty or weak vector (`socialProofThreshold = 2`).
- Reputation itself penalises follow-spam patterns (section 4.1).
- Signals fed to embeddings pass an account-quality filter in some variants (`TrafficAttributionProfile_30D_DecayedVisit_WithoutAgathaFilter` implies the default has the filter, `signal.thrift`).

### 7.3 Trust and safety models (verified scope only)

`trust_and_safety_models/README.md` open-sources training code for four models: pNSFWMedia, pNSFWText, pToxicity ("marginal content like insults and certain types of harassment. Toxic content does not violate Twitter's terms of service"), pAbuse. It also states: "We have several more models and rules that we are not going to open source at this time because of the adversarial nature of this area." Spam and fake-engagement detection are therefore **not** in the repo; only their output labels are visible.

### 7.4 Visibility rules (verified)

`visibilitylib/README.md`: "a centralized rule engine … hard-filtering, visible product treatments, and coarse-grained downranking." Structure: a policy per surface (`SafetyLevel`), each an ordered rule list; a rule = condition → action (`Drop`, `Interstitial`, `Tombstone`, `Downrank`, `Avoid`, `ConversationSectionLowQuality`, `ConversationSectionAbusiveQuality`, `LimitedEngagements`; `VF/rules/Action.scala`).

Key design point for us: **recommendations use a stricter policy than the follower feed.**

- Follower feed (`TimelineHomePolicy`): block, mute, protected, suspended, deactivated, muted keywords, sensitive-media rules.
- Recommendations (`RecommendationsPolicy`, same file) add author-level drops: `AbusiveRule`, `LowQualityRule`, `ReadOnlyRule`, `CompromisedRule`, `RecommendationsBlacklistRule`, `SpamHighRecallRule`, `DuplicateContentRule`, `EngagementSpammerRule`, `EngagementSpammerHighRecallRule`, `DoNotAmplifyNonFollowerRule`, `NotGraduatedNonFollowerRule`; and post-level drops: `LowQualityTweetLabelDropRule`, `SpamHighRecallTweetLabelDropRule`, `DuplicateContentTweetLabelDropRule`, `DoNotAmplifyDropRule`, `SmyteSpamTweetLabelDropRule`.
- Several rules apply only to non-followers (`AuthorLabelAndNonFollowerViewerRule`, `VF/rules/UserLabelRules.scala`): a flagged account keeps reaching its followers but loses out-of-network reach. `NotGraduated` is a label for accounts that have not yet passed a trust period.
- Reply ranking: toxic, spammy, untrusted-URL, crypto-spam replies are moved to lower sections rather than deleted (`VF/rules/DownrankingRules.scala`), with an exemption for close connections (`ConditionWithNotInnerCircleOfFriendsRule`).
- Score thresholds (`ModelScoreThresholds`) are referenced but the object is **not in the repo**; README: "part of the code has been removed".

### 7.5 Newer content filters in home-mixer

Post-scoring filters `SlopFilter`, `GrokSpamFilter`, `GrokNsfwFilter`, `GrokGoreFilter`, `GrokViolentFilter` (all switched off by default). `SlopFilter` removes out-of-network posts from authors whose health score exceeds `SlopMaxScore = 0.3` and who have more than `SlopMinFollowers = 100` followers, for new/low-activity viewers (`HM/functional_component/filter/SlopFilter.scala`). Viewer-level rate limiting exists (`RateLimitGate`).

---

## 8. Diversity

| Rule | Default | Evidence |
|---|---|---|
| Same author, n-th post in one response | × 1.0, 0.625, 0.4375, 0.344, … → 0.25 | `AuthorBasedListwiseRescoringProvider.scala`: `(1 - floor) * Math.pow(decayFactor, index) + floor`, decay 0.5, floor 0.25 |
| Separate knobs for small follow graphs | viewer follows ≤ 50 (`MinFollowed = 50`) | same file, `SmallFollowGraphAuthorDiversity*` |
| Light ranker per-author limits | max 2 consecutive, max 3 blended | `maxConsecutiveSameUser = Some(2)`, `maxUserBlendCount = Some(3)`, `HM/util/earlybird/RelevanceSearchUtil.scala` |
| Out-of-network run length | max 2 consecutive | `DebunchCandidates`, `MaxConsecutiveOutOfNetworkCandidates = 2` |
| Community posts | 1 per community, 3 total | `KeepTopKCandidatesPerCommunity.scala` |
| Same source and seed | × 0.9^n, floor 0.8 (off) | `CandidateSourceDiversityListwiseRescoringProvider.scala` |
| Already seen | removed (client list + bloom filter + recently engaged) | `HM/functional_component/filter/PreviouslySeenTweetsFilter.scala` |
| Already served | removed when paginating older | `PreviouslyServedTweetsFilter.scala`; `ExcludeServedTweetIdsDurationParam = 10.minutes` |
| Two reposts of one post | keep the first | `RetweetDeduplicationFilter.scala` |
| Conversation duplicates | drop a post that is an ancestor of a selected reply; one reply per root, highest score | `HM/product/scored_tweets/filter/DuplicateConversationTweetsFilter.scala` |
| Quote/media duplicates | `QuoteDeduplicationFilter`; media-id and visual-cluster dedup (off) | pipeline `postSelectionFilters` |
| Replies in feed | only if replying to a followed account, not to self, not to a reply/repost | `HM/product/scored_tweets/filter/QualifiedRepliesFilter.scala` |
| Replies overall | × 0.75 | `ReplyScaleFactorParam` |
| Who-to-follow / prompts frequency | minimum interval per module (e.g. 1800 min) | `ForYouParam.scala` |
| Topic/category diversity | rescoring weights default 0.0 (off) | `TwhinDiversityRescoringWeightParam`, `CategoryDiversityRescoringWeightParam` |

Feedback fatigue is covered in section 3.5.

---

## 9. Relevance over time: what is logged and how it feeds back

- **One unified action stream.** `unified_user_actions/README.md`: "a centralized, real-time stream of user actions … public actions such as favorites, retweets, replies and implicit actions like bookmark, impression, video view." Action types (`unified_user_actions/thrift/…/action_info.thrift`, enum `ActionType`) include: render impression and linger impression (with start/end times); like/unlike; reply; quote; repost/undo; click on post; click on profile; photo expand; open link; share (copy link, DM, bookmark); bookmark/unbookmark; screenshot; video playback 25/50/75/95, quality view, complete; follow/unfollow, block/unblock, mute/unmute; report; "not interested in", "not relevant", "not recent", "see fewer", each with an Undo counterpart; notification open/click/dismiss; search typeahead click; app exit.
- **A signal store per user.** `user-signal-service/README.md`: "explicit signals, such as favoriting, retweeting, and replying, as well as implicit signals, including tweet clicks, video views, profile visits". Lookback windows are part of each signal's definition (`signal.thrift`): like/repost/reply/original post 540 days (and 90-day variants "from user with recent engagement"); share 14 days; video quality view 90 days; follow "infinite lookback window"; repeated profile visit ≥ 2 in 14 days, ≥ 6 in 90 or 180 days; don't-like, see-fewer, report 90 days; block and mute as standing lists.
- **Usage matrix** (`RETREIVAL_SIGNALS.md`): follow, like, repost, quote are used as both features and labels in most components; reply, click, video watch mainly as features/labels in ranking; unfollow, mute, block, don't-like, report as features/filters only.
- **Feedback loops and their speeds:**

| Loop | Latency | Evidence |
|---|---|---|
| Post counters into light ranker | seconds | signal ingester (section 2) |
| Post/author/viewer aggregates | 30 min half-life, also 2 h, 24 h, 48 h, 72 h | `TimelinesOnlineAggregationConfigBase.scala` |
| Post community vector | 8 h half-life | `SC/…/Configs.scala` |
| Engagement graph for social proof | 24–48 h memory | UTEG README |
| Pair affinity | daily job, ~15-day half-life, 60-day retention | section 4.2 |
| Long-term viewer/author aggregates | 50-day half-life (23 groups), some 14 days | `src/scala/com/twitter/timelines/prediction/common/aggregates/TimelinesAggregationConfigDetails.scala` |
| Community membership, reputation | batch | sections 4.1, 4.3 |
| Explicit "show fewer" | immediate filter 14 days, discount 140 days | section 3.5 |

- **Served/seen logging.** Every response writes served candidates, scores and feature keys (`resultSideEffects` in both pipeline configs: `servedCandidateKeysKafkaSideEffect`, `scribeScoredCandidatesSideEffect`, `publishClientSentImpressionsEventBusSideEffect`). This is what makes training and the "seen" filters possible.
- **Controlled noise for learning.** Weights can be perturbed per user per day: `presetWeight * (1 + betaDist.draw())` with Beta(2, 2), seed = hash(userId, startOfDay) — "Let's us freeze the weight for one day and observe UAS impact" (`HM/functional_component/feature_hydrator/HeavyRankerWeightsQueryFeatureHydrator.scala`; off by default).

---

## 10. What needs massive scale and what works at any size

| Mechanism | Needs scale / ML infra? | Why | Small-network substitute |
|---|---|---|---|
| Heavy ranker (multi-task neural net, ~6000 features, GPU serving) | Yes | needs billions of labelled impressions | weighted sum of observed, smoothed rates |
| Light ranker (logistic regression in the index) | Partly | needs labels, but is linear | hand-set linear score |
| SimClusters (145k communities from top 20M producers, min 400 active followers) | Yes | empty below thousands of producers | explicit interests / groups / tags; later, small-k clustering |
| TwHIN, deep retrieval, content ANN | Yes | embedding training and vector index | none at first; later pgvector on text embeddings |
| GraphJet in-memory graphs (UTEG/UTG) | Infra yes, idea no | the idea is a 2-hop join | SQL: "posts liked in last 48 h by accounts I follow, weighted by affinity" |
| RealGraph GBDT | Model yes, counters no | decayed pair counters are trivial | decayed weighted sum of pair interactions |
| TweepCred PageRank | No | 20 iterations on a small graph is cheap | same algorithm, nightly; or skip below ~1k users |
| Trust & safety classifiers | Yes | training data and adversarial upkeep | rules, rate limits, reports, manual review |
| Real-time aggregates with half-lives | No | counters with exponential decay | columns updated by trigger or periodic job |
| Out-of-network scale, reply scale | No | one multiplier | same |
| Author diversity decay | No | sort + multiply | same |
| Debunching, dedup, seen filter | No | list operations | same |
| Feedback fatigue | No | table of (viewer, target, time) | same |
| Stricter policy for recommendations than for followers | No | label + rule | same |
| Follow-ratio penalties | No | arithmetic | same |
| Low-signal viewer fallback blend | No | fixed ratios | same |
| Exploration lane with view cap | No | counter + cap | same; most valuable at small size |
| Per-author cap with reputation exemption | No | count per author | same |
| Weight tuning by experiment | Needs traffic | statistical power | choose by principle, review with logs |

Rule of thumb from the code: everything in `HeuristicScorer`, the filters, the selectors and the reputation job is arithmetic on a few counters. Everything that produces a *probability* or an *embedding* needs data volume.

---

## 11. Master table of verified signals, weights and parameters

| Topic | Parameter | Value | File |
|---|---|---|---|
| Heavy-ranker weights in repo | `home_mixer_model_weight_*` | all default 0.0 | `HM/param/HomeGlobalParams.scala` |
| Heavy-ranker weights published (2023-04-05) | like 0.5, repost 1.0, reply 13.5, profile click+engage 12.0, video 50% 0.005, reply engaged by author 75.0, good click 11.0, good click v2 10.0, negative feedback −74.0, report −369.0 | companion repo | `twitter/the-algorithm-ml` `projects/home/recap/README.md` |
| Light-ranker label weights | reply 9.0, like 1.0, repost 1.0, profile click 1.0, click 0.3, open link 0.1, photo expand 0.03, video 50% 0.01 | default | `…/models/earlybird/example_weights.py` |
| Seed-quality weights | reply 20, repost 15, quote 15, like 10, bookmark 5, share 5, not interested −10, mute −15, block −20, report −20 | default | `TM/param/HighQualitySourceSignalParams.scala` |
| Out-of-network multiplier | `OutOfNetworkScaleFactorParam` | 0.75 | `ScoredTweetsParam.scala` |
| Reply multiplier | `ReplyScaleFactorParam` | 0.75 | same |
| Author diversity | decay / floor | 0.5 / 0.25 | same |
| Max consecutive out-of-network | `MaxConsecutiveOutOfNetworkCandidates` | 2 | `ForYouScoredTweetsMixerPipelineConfig.scala` |
| Candidate age limit | `CustomSnowflakeIdAgeFilter` | 48 h | pipeline config |
| In-network window | default / light users | 24 h / 48 h | `EarlybirdInNetworkQueryTransformer.scala` |
| Feedback fatigue | filter / discount / floor | 14 d / 140 d / 0.2 | `FeedbackFatigueFilter.scala`, `FeedbackFatigueScorer.scala` |
| Negative score squash | `Epsilon` | 0.001 | `RerankerUtil.scala` |
| Age decay (light ranker) | slope / halflife / base | 0.003 / 360 min / 0.6 | `ranking.thrift` |
| Real-time aggregate half-life | post-level | 30 min | `TimelinesOnlineAggregationConfigBase.scala` |
| Post community vector half-life | `HalfLife` | 8 h | `SC/summingbird/common/Configs.scala` |
| Likes before community vector persists | `MinFavoriteCount` | 8 | `SC/summingbird/storm/PersistentTweetJob.scala` |
| Likes before a post can be a seed | `UnifiedMinSignalFavCount` | 10 | `TM/param/USSParams.scala` |
| Social proof minimum | `MinUserSocialProofSize`, `UtegMinFavCount` | 1 | `UtegQueryTransformer.scala`, `UtegMinFavCountFilter.scala` |
| Co-engagement minimum | `MinCoOccurrenceParam` | 3 | `TM/param/UTGParams.scala` |
| Pair affinity decay | `ONE_MINUS_ALPHA` | 0.955 per day | `RG/scio/agg_all/InteractionGraphAggregationConfig.scala` |
| Pair affinity retention | `MAX_DAYS_RETENTION` | 60 d | `RG/scio/common/InteractionGraphUtils.scala` |
| Unfollow as negative | max age | 90 d | `RG/scio/agg_negative/InteractionGraphNegativeJob.scala` |
| PageRank | iterations / jump / threshold | 20 / 0.1 / 0.001 | `TC/WeightedPageRank.scala` |
| Reputation scale | `130 + 5.21·ln(pr)` | 0–100 | `TC/Reputation.scala` |
| Follow-ratio penalty (prior) | followings > 500, ratio > 0.6, k = 5.0 | — | `TC/UserMass.scala` |
| Follow-ratio penalty (post) | followings > 2500, k = 3.0, max ÷50 | — | `TC/Reputation.scala` |
| New-account reputation | `GOODWILL_REPUTATION` | 17 | `RelevanceSignalConstants.java` |
| Account age factor | full weight after | 30 d | `TC/UserMass.scala` |
| Per-author cap / exemption | `maxHitsPerUser` / `maxTweepcredForAntiGaming` | 3 / 65 | `ranking.thrift` |
| Link-spam reputation threshold | `min_tweepcred_with_non_whitelisted_link` | 25 | `SpamVectorScoringFunction.java` |
| Out-of-network reply penalty (light ranker) | `outOfNetworkReplyPenalty` | 10.0 (subtractive) | `ranking.thrift` |
| Low-signal viewer | actions / window / follows | < 10 / 90 d / < 5 | `LowSignalUserQueryFeatureHydrator.scala`, `SignalUtil.scala` |
| Low-signal blend | topic-popular / community / geo-popular / other | 0.7 / 0.15 / 0.15 / 0.01 | `TM/param/TweetMixerGlobalParams.scala` |
| Exploration view caps | tier 1 / tier 2 | 100 / 900 | same |
| Exploration frequency | `ContentExplorationOnceInTimesShow` | 1 in 3 requests | same |
| Good click / good profile click | dwell | ≥ 2 s / ≥ 10 s | `signal.thrift` |
| Video quality view | 10 s continuous at 50% visible, or 95% | — | `action_info.thrift` |
| Community posts per page | per community / total | 1 / 3 | `KeepTopKCandidatesPerCommunity.scala` |
| Dismissed follow suggestion memory | `LookBackDuration` | 180 d | `FRS/common/…/predicates/dismiss/DismissedCandidatePredicateParams.scala` |
| Inactive account threshold (follow recs) | `DefaultInactivityThreshold` | 60 (days, by name) | `FRS/common/…/predicates/InactivePredicateParams.scala` |

---

## 12. Principles to adopt for a small-to-large network

Each rule is implementation-agnostic. "Start" values are suggestions derived from the defaults above, not copies of code. Stages: **S** < 1k users, **M** 1k–100k, **L** 100k–millions.

1. **Followers first; recommendations are a second lane.**
   Every post is a candidate for all followers inside a time window, with zero engagement required. Start: window 7 days at S (little content), 72 h at M, 24–48 h at L. Keep a pure reverse-chronological "Following" view at every stage.

2. **Rank on reactions per impression for this kind of viewer, never on raw counts.**
   X multiplies probabilities; raw counts favour whoever already has reach. At S: score = Σ wᵢ · smoothed rate (actions ÷ impressions with a Bayesian prior, e.g. prior of 20 impressions at the network average). At M: add per-viewer affinity as a multiplier. At L: replace rates with a trained model. Requires logging impressions from day one.

3. **Order of signal strength: conversation > redistribution > approval > passive.**
   Start weights on smoothed rates: reply 9, repost/quote 3, like 1, bookmark/share 1, qualified click (≥ 2 s) 0.3, qualified video view 0.1. Add "reply that the author answered or liked" as the strongest positive (×3–5 of a plain reply), capped per author-viewer pair per day to prevent reply rings. Revisit weights whenever average rates shift; the published X weights are frequency normalisers, so re-derive rather than copy.

4. **Negative feedback outweighs any single positive, and decays slowly.**
   Start: "not interested"/"show fewer" = −10 × like weight on the post, hard-hide that author for the viewer for 14 days, then multiplier rising from 0.2 to 1.0 over 140 days. Mute/block = permanent hard filter. Report = strongest negative at post level (start −20 × like) but only after a distinct-reporter threshold weighted by reporter reputation, to avoid brigading. At S a single report should trigger review, not automatic suppression.

5. **Out-of-network content pays a tax and cannot bunch.**
   Start: × 0.75 on score, max 2 consecutive. At S there is no "network" to be out of: treat everything as one pool and show non-followed posts freely (say up to 70% of the feed), then move toward roughly half as follow graphs fill in. Always give users a switch to turn recommendations off.

6. **One author cannot fill a page.**
   Multiplier `0.25 + 0.75 · 0.5^n` for the n-th post by the same author in a response; max 2 consecutive. At S relax (floor 0.5) because there are few authors; tighten at M.

7. **Replies are second-class in the main feed.**
   × 0.75; show a reply only when the viewer follows the person replied to, or as part of a conversation unit with its parent. Never recommend replies to strangers out of network.

8. **Affinity is a decayed, weighted pair counter.**
   Start: per ordered pair, daily `score = 0.955 · score + Σ weights(today)` (≈ 15-day half-life), weights in the order of rule 3 plus profile visit and dwell as small positives; drop pairs untouched for 60 days. Negative pair events (mute, block, report, recent unfollow) stored separately; unfollow expires after 90 days. Use affinity (a) to order followed authors and (b) to weight social proof. At L, learn the weights.

9. **First step of spread = "liked by people you have affinity with".**
   Candidate = post from last 48 h liked/reposted by ≥ 1 account the viewer follows (not the author); rank by Σ affinity to those accounts. This is one SQL join at S and M. Show the reason ("X liked") because it is both explanation and accountability.

10. **Reputation is graph-based, age-aware, and punishes follow-spam.**
    Nightly PageRank over follows (damping 0.9, ≤ 20 iterations) with a prior that grows with account age (full after 30 days) and verified contact method, zero for suspended. Divide when following > 500 and following/followers > 0.6. Map to 0–100 on a log scale. Below ~1k users PageRank is noisy: at S use only the prior and the ratio rule; switch PageRank on at M. Use reputation to (a) weight a user's likes and reports, (b) gate link posts and recommendation eligibility, (c) exempt trusted authors from per-author caps. Do not use it as a direct ranking boost.

11. **Reach restrictions are graduated: followers keep access, strangers do not.**
    Keep two policies. Follower feed: only hard safety and the viewer's own blocks/mutes. Recommendations: additionally exclude new ("not graduated") accounts for the first days, accounts flagged as engagement spammers or low quality, duplicate content, and posts with unresolved reports. This limits damage from false positives and removes the incentive for fake engagement, since it cannot buy out-of-network reach.

12. **Give every new post a small, capped exploration budget.**
    Reserve a few slots (start: 1 in 10 feed positions at S, 1 in 20 at M, 1 in 30+ at L) for posts under a view cap (start: 100 impressions, second tier to 900 if the first tier's smoothed rate beats the network median). Match by declared interests or language at S, by content/community at M+. This is the cold-start channel for authors without followers and the only unbiased source of rate estimates.

13. **Viewers without history get a fixed, non-personalised blend.**
    Definition: < 10 explicit actions in 90 days and < 5 follows. Feed: mostly "popular in declared interests", some "popular near you/in your language", one post per author, plus follow suggestions. Popularity must be rate-based and time-decayed (rule 2). Leave this mode automatically once thresholds are passed.

14. **Decay everything; store half-lives as configuration.**
    Post velocity 30 min–6 h; post interest footprint 8 h; pair affinity 15 days; long-term preferences 50 days; hard age limit for recommendations 48 h at L. At S multiply all short half-lives by 5–10 because events are sparse (a 30-minute window on 70 accounts is empty). Shrink them as volume grows.

15. **Never show the same thing twice; log served and seen.**
    Record served IDs per viewer and client-confirmed impressions (with linger time). Filter seen posts, dedupe reposts of the same original, keep one reply per conversation root. The same log is the denominator for rule 2 and the training set for any future model. Every tunable above should be a remotely changeable parameter with bounds, as in the source, so tuning does not need a deploy.

Evolution summary:

| Stage | Retrieval | Ranking | Reputation / safety |
|---|---|---|---|
| S (< 1k) | followers + whole-network recent pool + exploration | linear score on smoothed rates; heuristics 5–7 | prior + ratio rule; manual review; rate limits |
| M (1k–100k) | + liked-by-affinity join, interest/tag popularity, co-engagement | + affinity multiplier; tuned half-lives | nightly PageRank; two-tier policy; reporter weighting |
| L (100k+) | + community detection, embeddings, vector search | learned multi-action model; heuristics stay as post-processing | classifiers for spam/toxicity; experiments for weights |

---

## 13. Licence note (AGPL-3.0)

Not legal advice; confirm with counsel before launch.

- The repository is under the GNU Affero GPL v3 (`COPYING`). Copyright protects the *expression* (source text, structure of specific files, comments), not ideas, algorithms, mathematical formulas or facts such as numeric parameter values.
- **We may:** read the code; describe how it works; cite file paths and short quotations for analysis (as this document does); reuse ideas, published formulas and parameter values in an independent implementation written from this description; keep this study in our private repository.
- **We must not:** copy, translate or port source files, functions or substantial code fragments into our codebase (a line-by-line port to SQL/TypeScript is a derivative work); copy the repo's file/class structure as our own design; paste long comments or documentation passages into our product docs.
- **If we ever did** include AGPL code or a derivative, the whole combined work offered to users over a network would have to be released under AGPL with source. That is incompatible with a closed-source product, hence the clean separation.
- Practical hygiene: implement from this document and from our own design notes, not with the X source open side by side; name things in our own vocabulary; keep the quotes here short; do not vendor the clone into our repository.
- Separate from copyright: "X", "Twitter", "Tweet", "TweepCred", "SimClusters" and similar names may be trademarks or distinctive names. Do not use them in product, code identifiers or marketing. Patents are a further, separate question that copyright licence terms do not settle for an independent reimplementation.

---

## 14. What could not be verified in this repo

- **Production values of every feature-switch parameter.** Only code defaults are visible. Heavy-ranker weights default to 0.0 here; the 2023 values come from the companion repo and may be outdated relative to this 2025 snapshot, whose active action list is different (adds bookmark, share, dwell, video quality view; `report` is no longer in the active list).
- **The heavy-ranker model itself** (architecture, features, training) — companion repo only. The newer "Phoenix" scorer is called as a remote service; its model is not here.
- **`MtlNormalizer` formula** (follower-count normalisation) — class `com.twitter.timelines.util.MtlNormalizer` is imported but absent. Only its inputs and defaults (alpha 1.0 after ÷100, beta 1e8, gamma 5e6) are known.
- **Safety score thresholds** — `ModelScoreThresholds` is referenced in `VF/rules/DownrankingRules.scala` but not defined in the repo. Spam, bot and fake-engagement detection models are explicitly withheld.
- **Light-ranker request weights** — `LinearScoringParams` take weights from each request; thrift defaults are 0 / 1.0. The trained logistic-regression coefficients are not in the repo.
- **Defaults held in external classes** — e.g. `ProbabilityRandomTweet.default`, `MaxFollowedUsers.default` in timelineranker.
- **Definitions of viewer states** (`UserState.NearZero`, `New`, `VeryLight`, `Light`, …) — used but defined in an external library.
- **"~50% in-network"** is a README statement about the 2023 system; no constant enforces it and the current real proportion is unknown.
- **Whether switched-off features are live** — content exploration, cold-start filter, low-signal mode, slop/Grok filters, impression-based author decay all default to off in code.
- **Weights of follow-recommendation sources** — parameter names exist (`PostNuxMlCandidateSourceWeightParams.scala`); values were not extracted.
- **cr-mixer's current role** — the directory and README remain, but home-mixer in this snapshot calls tweet-mixer; cr-mixer was only sampled.
- **Not studied:** `pushservice` (notifications), `navi`, `twml`, `tweetypie`, `representation-manager/scorer`, ads injection.
- `docs/` contains only `system-diagram.png`; there is no additional written documentation.
