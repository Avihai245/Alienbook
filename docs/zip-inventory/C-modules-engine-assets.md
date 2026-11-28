# Zip inventory C: helper modules, engine, data, assets

This covers everything in the prototype bundle **except** `Alienbook v2.dc.html`, which other inventories document.

- **Source (read-only, untrusted):** `/tmp/claude-0/-home-user-Alienbook/15fb86f3-03f3-547f-a13d-3a054c13686e/scratchpad/zip/alienboook/project/` (269 files, 13 MB)
- **Method:** I read the files and analysed them statically. Nothing in the bundle was executed. Counts come from reading the source. Where a number depends on a seeded random draw, it is marked as an estimate.
- **Bundle provenance (`github.md`):** the bundle was synced from the repo `alienbook-your-cosmic-haven` (branch `main`) on 2026-10-26. `tmp_probe.txt` is a 54-byte scratch line (`ali: { open: false, … }`) with no other meaning.

---

## 0. Key findings

1. **v2 does not talk to Supabase.** `ab-runtime.js` defines `SUPABASE_URL` and the publishable key but never uses them. `AB.supabase` is `await window.ABLocal.createClient(AB)`, an IndexedDB emulator. The `github.md` claims of a "live Supabase backend" and "live presence on real Supabase data" are not what the code does. Presence runs over `BroadcastChannel`.
2. **`ab-localdb.js` seeds a heavily fabricated network** on first load: about 340 fake profiles, an estimated 20k–30k fake posts and replies (most of them generated replies), about 9k community memberships, about 2k follows, 60 dating profiles, 38–39 communities, and invented follower counts of up to 2.48M. It also logs every visitor in as a hardcoded **founder account** and grants a **2,000,000-star bonus**.
3. **`ab-life.js` runs a bot network.** Fake users like posts, comment, follow the user and reply to DMs. The DM replies come from an LLM (`window.claude.complete`) prompted to act as "a real person… never say you are an AI". This must not ship.
4. **`ab-soulmatch.js` fakes a dating population** of 10,000 deterministic members. It also simulates likes, matches and Super Resonances every 22 s, shows a fake "Online now" status (27% of members), fakes photo verification (it passes automatically when `FaceDetector` is missing) and sells paid tiers ($9.99/$19.99) with no payment step.
5. **`src/lib/feedPosts.ts` is in use.** `github.md` says it "was not used", but `ab-runtime` loads it and `seedFeed()` writes its 135 posts (26 invented authors, 1,204–21,847 "resonances" each) and 112 comments into the local DB.
6. **No RPCs are emulated.** `ABLocal` has no `.rpc()`. Server-side behaviour is emulated only as JS "triggers": reaction counters, notifications and `last_message_at`.
7. **Tables not in production:** `calls`, `dating_profiles`, `dating_swipes`, `ai_messages` (the production equivalent is `oracle_messages`) and `users` (this is Supabase Auth). The engine and avatar SQL add 12 more tables that are not in production (section 2.6).
8. **Secrets:** only the expected Supabase publishable key, plus well-known **public demo keys** for Giphy and Tenor (Tenor v1 is retired) and the **hardcoded founder password**. There are no service-role, OpenAI, ElevenLabs, Stripe, Anthropic or fal keys. Several features ask users to paste their **own** OpenAI, fal or Seedance keys into `localStorage`, which is an anti-pattern.
9. **The `handoff/` routes for TTS and podcast have no authentication and no quota.** Deployed as written, they would be open proxies to paid APIs.
10. **Assets:** the `uploads/` images are competitor reference screenshots (Higgsfield, X/Twitter including a real political ad and Elon Musk's post) and a **watermarked Dreamstime stock image**. None is referenced by any code. v2 references no image file in the bundle; it uses an inline SVG favicon and remote Unsplash and Mixkit URLs.
11. **The Industry design system (`_ds/`) is not what v2 renders.** v2 uses `ab-theme.css`: lime `#d3f82b`, Figtree, 14 px radius. That file's header comment wrongly says "Industry tokens (steel, Barlow, square corners)". Only v1, the Karma Lab and the v1 TransmissionCard link `_ds`.

---

## 1. Helper scripts

### 1.1 How they load into v2

- `Alienbook v2.dc.html` has 27 `<script src>` tags:
  - `support.js`
  - every `ab-*.js` **except** `ab-localdb.js`
  - `dna-live.js`, `dna-morph.js`, `freq-field.js`
- `ab-runtime.js` loads the rest dynamically:
  - `ab-localdb.js`
  - `src/**/*.src` (16 files, transpiled in the browser with Babel)
  - `src/styles.css` and `ab-theme.css`
  - Tailwind browser, Lucide, Babel standalone and html2canvas from CDNs
- **Academy install chain**, polling every 300 ms: NW, then More, Deep, Hidden, Lineage1, Lineage2, Awaken. `ab-runtime` installs Plus and NW synchronously. Each module splices its channels into `AB.channels.CHANNELS` and its lessons into `AB.lessons.CHANNEL_LESSONS`.

### 1.2 Summary table

"Portable" means the logic can move into a React app largely as-is. Wrapping a global or custom element as an ES module or component is assumed.

| File | Purpose | Global / element | Public API (main) | Portable? | Persists (where) | External calls | Fabricated data |
|---|---|---|---|---|---|---|---|
| `support.js` | **Claude Design "DC runtime"**, generated from `dc-runtime/src/*.ts`. Parses `<x-dc>` templates plus `<script data-dc-script>` (`class Component extends DCLogic`). Handles `sc-if`, `sc-for`, `dc-import`, `x-import`, helmet and design-mode `postMessage`. | `window.__dcContentKeyed` | Internal | **No, replace it.** It is prototype tooling, not app code. | — | unpkg: `react@18.3.1`, `react-dom@18.3.1`, `@babel/standalone@7.29.0` | — |
| `ab-runtime.js` | Boots the "real repo source" in the browser: Tailwind v4 browser build with `src/styles.css`, Lucide `<ab-icon>`, a mini CommonJS loader for `.ts`/`.tsx` (Babel), the auth store, the data layer and avatar adapters. | `window.AB`, `window.AB_Lucide`, `window.__AB_BOOT`, `<ab-icon>` | `AB.auth{user,session,profile,isLoading,isGuest}`, `AB.subscribe/emit`, `AB.species/identity/views/useNow/tribes/reactions/channels/lessons/feed/verified`, components `AB.AlienSpeciesAvatar`, `AB.MyAvatar`, `AB.AlienbookLogo`, `AB.SpeciesTagByHandle`, `AB.VerifiedBadge`, `AB.AliMark`, `AB.AvatarStudio`, **`AB.supabase` (ABLocal client)**, `AB.data.{fetchTransmissions, fetchCommentCount, uploadMedia, createTransmission, toggleReaction, toggleFollow, fetchMyFollowing, subscribeToTransmissions, transmissionToPost, isUuid}` | **Partly.** The `AB.data` functions map 1:1 to a real Supabase data layer. The loader, shims and Tailwind CDN must be replaced by the build. | localStorage `alienbook_theme`, `ab_owned`, `alienbook_dna_portrait`, `alienbook_profile_avatar` | `cdn.jsdelivr.net/npm/@tailwindcss/browser@4` (unpinned major), `unpkg.com/lucide@0.575.0` (falls back to `@latest`), `unpkg.com/@babel/standalone@7`, `cdn.jsdelivr.net/npm/html2canvas@1.4.1`, Google Fonts Figtree. Dead constants: `https://ubkpgylpykejjeserkev.supabase.co` and the publishable key. | Other users' avatars come from `NW.persona()`: stock Unsplash faces of real people, morphed. |
| `ab-localdb.js` | In-browser Supabase emulator plus seeding. See section 2. | `window.ABLocal` (`createClient`, `reset`, `_db{mem,write,uuid,now}`), `window.__ABVAL` | `.from().select/insert/upsert/update/delete/filters`, `auth.*`, `storage.from()`, `channel()` | **No.** Replace with real Supabase. The query-builder surface is the contract to keep. | IndexedDB `alienbook-local` (stores `tables` and `media`); session/localStorage `ab-local-session`; localStorage flags `ab_eng_v1`, `ab_eng_v2`, `ab_team_v1`, `ab_guides_v1`, `ab_founder`, `ab_bonus`, `ab_verified`, `ab_premium` | `assets.mixkit.co/videos/<id>/<id>-720.mp4` (stock videos attached to fake posts) | **Massive.** See section 2.4. |
| `ab-names.js` | Deterministic international name generator. | `window.ABNAMES` | `R` (40 regional first/last name sets), `mk(h,h2)` returns `{fn,ln,region}`, `ascii(s)` | Yes | — | — | Used only to name fake users. |
| `ab-newworld.js` | "New World" business logic: frequency levels, karma score, species DNA prompt library, persona avatars, dating helpers, portrait generation. | `window.NW` | `LEVELS` (7 levels, 3D to 12D, karma 0–4000, 174–963 Hz), `levelFor`, `WEIGHTS`, `ACTIONS`, `local/bumpLocal`, `fetchKarma(sb,uid)`, `score`, `STATE_META`, `channelLevel`, `DNA` (12+12 species prompts), `buildPrompt`, `beingPrompt`, `signature`, `get/setRef`, `AVATAR_TO_ID`, `FACES`, `POOL`, `persona/personaCached`, `ALL` (22 lineages), `CITIES`, `INTERESTS`, `INTENTS`, `COMPLEMENT`, `km`, `PROMPTS/ANSWERS/promptFor`, `openers`, `dateCompat`, `apiBase`, `photo`, `engine/setEngine`, `generateDirect`, `generateBeing`, `generatePortrait`, `STUDIO`, `toSquare` | **Mostly yes** for levels, karma math, prompts and dating math. **No** for direct AI calls and personas. | localStorage `alienbook_karma_local` (lessons, practices, shares and game points stay client-side), `alienbook_species_ref_<k>`, `ab_persona_v5:<handle>:<id>` (data-URL JPEGs), `alienbook_api_base`, **`ab_ai_engine` (user's OpenAI or fal API key in plain text)** | **Directly from the browser with the user's key:** `api.openai.com/v1/images/edits` (gpt-image-1) and `fal.run/fal-ai/flux-pro/kontext/max`. Otherwise `${apiBase}/api/dna-portrait`. `images.unsplash.com` (48 portrait IDs in `POOL`, 12+ in `FACES`, topic photo library). | `POOL` is described as "real people who sequenced their DNA". They are stock photos of real people used as avatars for fake users. `dateCompat` never shows less than 52%. `signature()` produces a fake "DNA code" such as `RPT-3Δ-0412`. Karma blends real counts with local-only counters. |
| `ab-e2ee.js` | End-to-end encrypted DMs: X3DH-style setup plus Double Ratchet on WebCrypto (P-256 ECDH, ECDSA signed prekey, HKDF-SHA256, HMAC chains, AES-256-GCM, `MAX_SKIP` 200). | `window.E2E` | `ensure(sb,uid)`, `encryptTo(sb,me,peer,pt)` returning `{h,c}`, `decryptFrom`, `sealSelf/openSelf` (sender copy), `safetyNumber`, `cacheGet/cachePut` | **Logic portable, but needs a security review before production.** No one-time prekeys and single device only. Private keys are **extractable JWKs in localStorage** (XSS can steal them). A **plaintext cache in localStorage** (`ab_pt_v1:<uid>`) undermines encryption at rest. | localStorage `ab_e2e_v1:<uid>` (identity, prekey and signing private keys; sessions), `ab_pt_v1:<uid>` | DB tables `user_keys` (`user_id, ik, spk, spk_sig, sign_pub`) and `messages.envelopes` | — |
| `ab-safety.js` | Pre-publication text screening for violence, threats and terrorism (regex rules, leetspeak normalisation, idiom, fiction and news softeners). Adds strikes (3 in 24 h pauses posting for 60 min), holds, a mod log and appeals. Monkey-patches `AB.data.createTransmission`. | `window.ABSafety` (fires `ab-safety` CustomEvent) | `scan`, `gate`, `state`, `paused`, `strike`, `hold/held/release/dismissHeld`, `log/modlog`, `appeal/appeals`, `report/reports`, `raw` | **Rules are portable**, but they must run server-side too (Edge Function or DB trigger). The file itself says a client-side check is only a first line. | localStorage `ab_strikes`, `ab_modlog`, `ab_held`, `ab_appeals`, `ab_reports` | — | — |
| `ab-voice.js` | Studio voice: on-device neural TTS (Kokoro-82M, q8, WASM), with an optional cloud route, podcast scheduling, ambient pad, chime and per-sentence cache. | `window.ABVoice` | `voices(g)`, `defaultVoice`, `warm`, `get(text,{voice,speed})` (returns an AudioBuffer), `prefetch`, `say`, `schedule`, `stopAll`, `stop`, `episode(lines,title)`, `bed`, `duck`, `chime`, `cloudOn`, `supported`, `phase/pct/err/engine/onchange` | **Yes** for the on-device path (heavy model download, about 90 MB). | IndexedDB `ab-voice` (Float32 PCM cache); localStorage `ab_voice_cloud`, `alienbook_api_base` | `cdn.jsdelivr.net/npm/kokoro-js@1.2.0/+esm`, falling back to `esm.sh/kokoro-js@1.2.0`. Model `onnx-community/Kokoro-82M-v1.0-ONNX` (Hugging Face hub, implicit). Cloud: `${apiBase}/api/tts`, `${apiBase}/api/podcast`. | — |
| `ab-life.js` | **"Living network" bot simulator.** Fake users like your posts (3–12 likes, boosted for first and media posts), comment, follow you (up to 8 a day, plus "welcome waves" when your profile changes), follow you back (55%), join your communities, send typing indicators and **reply to your DMs**. | `window.ABLife` | `start(app)`, `state()` (2.5 s tick) | **No. Delete it.** It writes straight into `ABLocal._db`. | localStorage `ab_life_v1` | **`window.claude.complete`** (Claude Design LLM bridge, which does not exist in production). The prompt says "You are \<name\>, a real person… never say you are an AI." | **100% fabricated activity.** |
| `ab-soulmatch.js` | Soul Match (dating) extras: moments, circles, boost, tiers, safety, gifts, verification, voice intro, plus a **simulated population**. | `window.ABSM` | `S/set`, `gen(i)`, `N` (10,000), `counts`, `window`, `ensure`, `traffic/tick`, `simMoments`, `simComments`, `circlePosts`, `engageMe`, `reply`, `onl`, `vm`, `boostTick`, cam helpers | **UI and state logic only.** The population and traffic simulation must go. | localStorage `ab_sm_<uid>` (tier, blocked, reports, moments, notes, contact, voice and more), `ab_stars_spent`; reads `ab_bonus`. DB: `dating_profiles`, `dating_swipes`, and **inserts fake `profiles` rows** (`sim-N` ids) when a fake member "matches". | `getUserMedia` (camera and mic), `window.FaceDetector` | 10,000 generated members; random "likes you", matches and Super Resonances every 22 s; "Online now" for 27%; simulated moments, comments and circle posts; verification passes without a face detector; Plus/Gold tiers at $9.99/$19.99 set with no payment. |
| `ab-games.js` | Four canvas arcade games (`snake`, `breaker`, `runner`, `echo`), plus animated covers including `match`, `trivia` and `pulse`. | `<ab-game game>`, `<ab-cover>` | Events `score` and `gameover` (`{detail:{score}}`) | Yes | — | — | — |
| `ab-arcade.js` | 44 compact canvas games on 17 mechanics (dodge, catch, flap, stack, whack, shoot, hop, merge, lanes, pong, stroop, nback, odd, math, orbit, recall, chase). | `window.ABG` | `has`, `get`, `CATALOG`, `div`, `reg`, `h` (drawing helpers) | Yes | — | — | — |
| `ab-brain.js` | 8 brain-training games registered into `ABG`: `dualnback`, `nback2`, `sequence`, `pulse`, `gonogo`, `span`, `span_rev`, `rotate`. The header says nine. | Extends `ABG` | — | Yes | — | — | — |
| `ab-reelstudio.js` | "Beam Studio" video engine: 540×960 canvas compositing, filter presets, FX, text and captions, 6 synthesised music tracks, scene templates, WebM export through `MediaRecorder` and `captureStream`. | `window.ABReel` | `create(canvas)` returns an Engine with `set`, `load`, `play`, `pause`, `seek`, `setMusicFile`, `startMusic`, `stopMusic`, `export(onProgress)`, `loadScene`, `exportScene`, `destroy`; plus `PRESETS`, `TRACKS`, `SCENES`, `thumb`, `W`, `H` | Yes | — | — | — |
| `ab-templates.js` | Reel template catalogue (13 families such as quote, this-or-that, checklist, gauge, meme, affirm) and tips. | `window.ABINS`; adds `ABReel.CATALOG` and `CATS` | `ABINS` has 10 categories × 8 tips | Yes | — | — | — |
| `ab-stickers.js` | Generated SVG sticker packs: `alienmoji` (12 moods + 12 symbols), `moods`, `lineages`, `symbols`, plus "My alien". | `window.ABSticker` | `packs`, `mine(spKey)`, `get(id)`, `parse(":ab_id:")` | Yes | — | — | — |
| `ab-stage.js` | Avatar "stage" on a canvas: the portrait composited into 8 scenes, 9 outfits, 6 headwear options and 5 extras. | `<ab-stage src color scene outfit head extras tint>`, `window.ABStage` | `snapshot(type,q,crop)`; `SCENES`, `OUTFITS`, `HEADS`, `EXTRAS` | Yes | — | Loads `src` with `crossOrigin` set | — |
| `ab-academy-plus.js` | 6 paths (24 lessons) and auto-generated visuals for every lesson. | `window.ABAcademyPlus` | `install(AB)`, `channels`, `lessons` | Yes (it is content) | — | `images.unsplash.com` | Invented "tuned" counts (8,640–18,740), invented holders (`draco_prime`, `nova_pleiades`, `sirian_wave`, `arcturus_rex`), star prices 100–150. |
| `ab-academy-newworld.js` | 6 paths, 19 lessons (origins, DNA, consciousness, contact). | `window.ABAcademyNW` | Same as above | Yes | — | Unsplash | "Tuned" 33,190–52,740; holders `enki_archive`, `tone_keeper` and others. |
| `ab-academy-more.js` | 6 paths, 24 lessons. | `window.ABAcademyMore` | Same | Yes | — | Unsplash | "Tuned" 29,870–40,310 |
| `ab-academy-deep.js` | 6 paths, 24 lessons (Anunnaki tablets and others). | `window.ABAcademyDeep` | Same | Yes | — | Unsplash | "Tuned" 39,120–61,230 |
| `ab-academy-hidden.js` | 6 paths, 24 lessons (Hermetic laws and others). | `window.ABAcademyHidden` | Same | Yes | — | Unsplash | "Tuned" 37,640–52,190 |
| `ab-academy-lineage1.js` | 7 lineage courses, 21 lessons. | None (self-installs) | — | Yes | — | Unsplash | "Tuned" 25,210–58,300 |
| `ab-academy-lineage2.js` | 7 lineage courses, 21 lessons. | None (self-installs) | — | Yes | — | Unsplash | "Tuned" 26,330–42,970 |
| `ab-academy-awaken.js` | 2 paths, 10 lessons (third-eye protocol, lost civilisations). | None (self-installs) | — | Yes | — | Unsplash | "Tuned" 68,930 and 71,240 |
| `dna-morph.js` | On-device "lineage" face transform: MediaPipe FaceLandmarker (478 points), then per-species skin grade, scale lattice, irises, veins and aura, revealed by a scan line. | `<dna-morph src species mode progress intensity boost classname>`, `window.DNAMorph` | `analyse(src)`, `render(d,species,k)`, `renderFrame`, `geoFromLandmarks`, `getLandmarker`, `boostCur` | Yes (client ML) | — | `cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14` (bundle and wasm); model from `storage.googleapis.com/mediapipe-models/face_landmarker/…/face_landmarker.task` | — |
| `dna-live.js` | Live and uploaded-video version of DNAMorph (VIDEO mode at 24 fps), recorded to WebM with the clip's audio. | `window.DnaLive` (class) | `new DnaLive(canvas)`, `attach(video)`, `stop`, `record`, `stopRecording` | Yes | — | Same MediaPipe CDN and model | — |
| `freq-field.js` | Decorative custom elements. | `<freq-field>` (rising sine waves, 7.83 Hz motif), `<ab-clock>` (UTC clock), `<ab-count value>` (animated number), `<ab-video src feed fit>` (lazy, muted autoplay in feed), `<ab-space>` (starfield), `<ab-ali size>` (Ali mark), `<ab-reel-art seed color kind>`, `<ab-carousel srcs>`, `<ab-diagram data color>` (lesson visuals: torus, helix, galaxy, grid), `<ab-art>`; also a `[data-reveal]` scroll-reveal observer | Attributes only | Yes | — | — | `<ab-count>` animates whatever number it is given. It is honest only if the input is. |

### 1.3 Notes on specific modules

- **Karma.** `NW.score` computes karma from "given" (posts ×4, replies ×2, reactions given ×1, shares ×2), "learning" (lessons ×15, practices ×5, game points) and "received" (resonance ×0.5, replies received ×1, followers ×2). Shares, lessons, practices and game points come only from the **client-side** `alienbook_karma_local`. A real backend needs those events server-side, through `user_missions`, `game_scores` or `post_events`. "Flow" is computed as received ÷ given, which yields the states balanced, giving or taking.
- **Frequency levels** are 3D Dormant (0), 4D Awakening (50), 5D Heart Coherence (200), 6D Seer (500), 7D Guardian (1000), 9D Architect (2000) and 12D Source (4000). The Academy gates channels by level through `NW.channelLevel`; six foundation channels are always open.
- **AI generation paths.** There are three:
  - BYO key, calling OpenAI or fal directly from the browser.
  - `/api/dna-portrait`.
  - `avatar/studio-engine.js`, which uses a Supabase Edge Function or a direct OpenAI call (section 3.4).

  Only the server routes are acceptable for production.

---

## 2. `ab-localdb.js` in depth

### 2.1 Architecture

- **Storage.** In-memory arrays (`mem[table]`) are persisted **whole** per table into IndexedDB database `alienbook-local` v1, store `tables` (key = table name). Uploaded media is stored as data URLs in store `media`.
- **Cross-tab sync.** `BroadcastChannel("ab-local-db")` carries row changes, media and broadcast messages. `BroadcastChannel("ab-local-presence")` carries presence heartbeats every 4 s, with a 12 s timeout.
- **Boot.** On boot it loads only the 22 tables in `TABS`. A table written under any other name is persisted but **not reloaded**.
- **Unique constraint.** It is emulated only for `follows (follower_id, following_id)` and returns code `23505`.
- **`users` table.** It holds `email`, `pw_hash` (SHA-256 of `"ab:"+password`, a static salt) and `meta`. Any `.from("users")` returns `forbidden`. `pw_hash` is stripped from every result.
- **Embeds.** Only `alias:fk(cols)` is supported, and it always resolves to `profiles`, for example `profiles:author_id (display_name, handle, species)`.

### 2.2 Emulated tables (the `TABS` list, 22)

Fields come from `DEFAULTS`, seed rows and every call site in the prototype (v2 plus helpers). The prototype has no schema, so treat these as the fields the client expects.

| # | Table | Fields used by the prototype | Defaults set by the emulator | In production list? |
|---|---|---|---|---|
| 1 | `users` | `id, email, pw_hash, meta, created_at` | — | **No.** This is Supabase `auth.users`. |
| 2 | `profiles` | `id, handle, display_name, species, bio, aura_color, created_at, verified, premium` (star/pro/gold), `official, guide, follower_base, following_base, small, seeded_community, seeded_value, names_v2, qs_v2, avatar_url` | `bio:""`, `species:"human"`, `aura_color:"#d3f82b"` | Yes. The seed and fabrication columns (`follower_base`, `seeded_*`, `small`, …) must **not** be ported. |
| 3 | `transmissions` | `id, author_id, content, media_urls[], frequency_tag` (StarMessage, Mission, Activation, EarthReport, CosmicArt), `parent_id, visibility, resonate_count, activate_count, transmit_count, codex_count, dissonance_count, created_at, viral, seeded_awk, seeded_myst, seeded_truth, seeded_guide` | all counts 0, `media_urls:[]`, `visibility:"public"`, `parent_id:null`, `frequency_tag:"StarMessage"` | Yes. Polls are stored **inside `content`** as `⟦poll {"o":[…],"e":ts}⟧`, and votes as replies starting `⟦vote`. Production has `polls`, `poll_options` and `poll_votes`. |
| 4 | `reactions` | `id, transmission_id, user_id, type` (resonate, transmit = repost, activate, codex, dissonance), `created_at` | — | Yes |
| 5 | `follows` | `id, follower_id, following_id, created_at` | — | Yes |
| 6 | `notifications` | `id, user_id, actor_id, type` (resonance, repost, follow, reply), `payload{handle,display,text,post_id,snippet}`, `read, created_at` | `read:false`, `payload:{}` | Yes |
| 7 | `channels` | Read only: `id, title, teaser, species, tag, tag_color, price, holder_handle, image_url, for_humans, created_at`. Never seeded, so the empty result falls back to `AB.channels.CHANNELS`. | — | Yes |
| 8 | `channel_members` | `channel_id, user_id` (upsert) | — | Yes |
| 9 | `conversations` | `id, type` (direct, group, community), `title, description, icon_color, announce, created_by, last_message_at, created_at` | `type:"direct"`, `title:null`, `last_message_at:now` | Yes |
| 10 | `conversation_members` | `id, conversation_id, user_id, role, last_read_at` | `last_read_at:now` | Yes |
| 11 | `messages` | `id, conversation_id, sender_id, envelopes` (E2E: per-recipient `{h,c}` plus a self copy), `expires_at` (disappearing messages), `sim_pt` (bot plaintext from ab-life), `created_at` | — | Yes. `sim_pt` must not exist. |
| 12 | `user_keys` | `user_id` (upsert key), `ik, spk, spk_sig, sign_pub` (JWK) | — | Yes |
| 13 | `ai_messages` | `id, user_id, role` (user, assistant), `content` (with `[image]`/`[video]` markers), `created_at` | — | **No.** The production equivalent is `oracle_messages`. |
| 14 | `ad_campaigns` | `id, owner_id, brand, headline, body, url, cta, image, lineage` (targeting), `budget, status, impressions, clicks, created_at` | `status:"active"`, `impressions:0`, `clicks:0` | Matches `ad_*` (verify exact names) |
| 15 | `ad_events` | `campaign_id, type` (impression, click), `viewer_id` (or `"guest"`) | — | Matches `ad_*` |
| 16 | `calls` | `id, caller_id, callee_id, kind` (audio, video), `status` (ringing, answered, …), `answered_at, ended_at, duration, created_at`. Signalling goes over broadcast channel `ab-calls` (WebRTC SDP and ICE). | — | **No** |
| 17 | `blocks` | Declared but never queried | — | Yes (`blocks`; production also has `user_blocks`) |
| 18 | `mutes` | Declared but never queried | — | Yes |
| 19 | `dating_profiles` | `id, user_id, handle, display_name, species, age, city, lat, lon, identity, seeking, intent, interests[], bio, prompt_q, prompt_a, visible, seeded, sm_verified, created_at` | — | **No** |
| 20 | `dating_swipes` | `id, from_id, to_id, kind` (like, super, pass), `created_at` | — | **No** |
| 21 | `communities` | `id, slug, name, description, tags[], color, cover, category, welcome, visibility, owner_id, owner_handle, rules` (newline text), `seeded, seeded2, boosted, deep, vt, created_at` | — | Yes. Production has separate `community_rules` and `community_flair`. |
| 22 | `community_members` | `id, community_id, user_id, role` (owner, member), `joined_at` | — | Yes |

Realtime channel names used: `alienbook:presence`, `ab-typing`, `ab-msgs`, `ab-calls` and `feed:transmissions-<rand>`. The storage bucket used is `profile-images`, at paths `<uid>/studio/<ts>-<rand>.<ext>`.

### 2.3 Emulated server behaviour

**There is no RPC layer.** The client object exposes only `from`, `auth`, `storage`, `channel`, `removeChannel`, `local` and `_mem`. No prototype file calls `.rpc(…)`.

| Emulated "trigger" or function | Behaviour |
|---|---|
| Reaction counter | On `reactions` INSERT or DELETE: `transmissions.<type>_count` goes up or down by 1, never below 0. |
| Notification: resonance | On a `reactions` INSERT with `type=resonate`, notify the author (`type:"resonance"`, with snippet). |
| Notification: repost | On a `reactions` INSERT with `type=transmit`, notify the author (`type:"repost"`). |
| Notification: follow | On a `follows` INSERT, notify `following_id` (`type:"follow"`). |
| Notification: reply | On a `transmissions` INSERT with a `parent_id` (not a `⟦vote` row), notify the parent's author (`type:"reply"`). |
| Conversation bump | On a `messages` INSERT, set `conversations.last_message_at`. |
| Duplicate follow | Returns error `23505`. |
| `.single()` with no row | Returns error `PGRST116`. |
| Query builder | `select` (with `count:'exact'` and `head`), `insert`, `upsert(onConflict)`, `update`, `delete`, `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `is`, `like`, `ilike`, `contains`, `match`, `not`, `or("a.eq.x,b.eq.y")`, `filter`, `order`, `limit`, `range`, `single`, `maybeSingle`. **RLS is not emulated.** Any client can update or delete any row. |
| `auth` | `getSession`, `getUser`, `onAuthStateChange`, `signUp` (handle derived from the email), `signInWithPassword`, **`signInWithOtp` (signs in immediately with no email; creates the user if missing)**, `signInWithOAuth` (returns an error), `signOut`, `updateUser({password})`. Sessions are `access_token:"local.<uuid>"`. |
| `storage` | `upload` (stored as a data URL in IDB), `getPublicUrl`, `remove` |
| `channel` | `on("postgres_changes",{table,event})` (row **filters are ignored**), `on("presence")`, `on("broadcast",{event})`, `subscribe`, `track`, `presenceState`, `send`, `unsubscribe` |
| `ABLocal.reset()` | Wipes all tables and the session, then reloads the page. |

### 2.4 Seeding

`createClient()` runs these steps in order, each guarded so it runs once. Afterwards it **auto-signs-in a founder account**.

| Order | Function | Guard | What it creates | Approx. volume | Fabricated? |
|---|---|---|---|---|---|
| 1 | `seed(AB)` | Profile `alienbook` exists | The `@alienbook` "Alienbook Team" profile (`official:true`). One post per Academy channel: lesson-1 excerpt plus a hashtag, spaced 3.7 h apart. | 1 profile; about 32–66 posts, depending on how many academy modules installed first | Editorial content, but backdated. |
| 2 | `seedFeed(AB)` | Profile `nova_pleiades` exists | All of `FEED_POSTS` from `src/lib/feedPosts.ts`, with invented authors marked `verified` and given `premium` star/pro/gold by tier, plus each post's comments. | 135 posts, 112 replies, 29 profiles; counts carried over: resonances 1,204–21,847, amplifies, crystals, vortex | **Yes**: fake users and fake engagement. |
| 3 | `seedCommunity(AB)` | Any `seeded_community` profile | **300 fake members**: international names, one of 22 species, a role, a city, `small` for 45%, `verified` for 6%. Each posts 1–3 times (62% from 41 canned "own" lines, 20% "Day N of …", 18% questions). Up to 140 posts get 1–3 replies. Follow graph: 0–4 follows for small accounts, 4–17 for others. | 300 profiles; about 600 posts; up to about 280 replies; about 2,000 follows | **Yes** |
| 4 | `seedValue(AB)` | Any `seeded_value` profile | 10 topics × 3 tips, each posted 3 times by different fake members, plus 2–4 canned replies each. Defines `window.__ABVAL`. | 90 posts; about 270 replies | **Yes**: likes 20–440 |
| 5 | `seedTruth()` | Any `seeded_truth` post | "Deep truth" posts (Anunnaki, star dust …), each with a Mixkit stock video and 3 replies. | 48 posts; 144 replies | **Yes**: likes 800–24,800 |
| 6 | `seedMysteries()` | Any `seeded_myst` post | 40 "hidden history" posts, 3 of every 4 with a stock video, plus 3–5 replies each. | 40 posts; about 160 replies | **Yes**: likes 1,200–39,200 |
| 7 | `seedAwaken()` | Any `seeded_awk` post | 12 third-eye and lost-civilisation posts with video, plus 3–5 replies each. | 12 posts; about 48 replies | **Yes**: likes 1,200–39,200 |
| 8 | `seedDating()` | Any `dating_profiles.seeded` | Dating profiles for the first 60 non-team profiles: age 24–45, one of 12 cities, interests, intent, bio. | 60 `dating_profiles` | **Yes** |
| 9 | `seedComms()` | Any `communities.seeded2` | 28 communities owned by `@alienbook`, each with 40–300 members and 4 posts. | 28 communities; about 4,700 memberships; 112 posts | **Yes**: memberships |
| 10 | `seedCommsBoost()` | Any `communities.boosted` | 10 more communities (Breathwork and Calm, Sleep Lab, …, Newcomers Welcome). **Every** community is topped up to at least 140 members and gets 18–25 posts with 2–4 replies. | +10 communities; about 9,000 memberships in total; about 820 posts; about 2,400 replies | **Yes** |
| 11 | `seedDeep()` | Any `communities.deep` | Adds "Anunnaki and Sumerian Texts" and marks "Ancient Mysteries"; 80% of all profiles join both; 23 sourced posts with scripted replies. | +1 community; about 540 memberships; 23 posts plus replies | **Yes**: memberships and likes 80–600 |
| 12 | `renameIntl()` | `alienbook.names_v2` | Renames the 300 community profiles (and their dating rows) to `ABNAMES` international names. | Updates only | — |
| 13 | `upgradeQs()` | `alienbook.qs_v2` | Rewrites "New here…?" question posts into tip posts and rewrites their replies. | Updates only | — |
| 14 | `boostReplies()` | localStorage `ab_eng_v2` | "Viral posts get real conversation": every seeded top-level post gets fake replies up to a random target. 18% of posts get 18–63; 37% get 6–17; 45% get 1–5. Media posts may be flagged `viral`. | **Estimated 15k–20k replies** (about 1,900 top-level posts × about 10) | **Yes** |
| 15 | `normalizeEngagement()` | `ab_eng_v1 === "3"` | **Overwrites** every seeded post's `resonate/transmit/codex/activate_count` with formulas scaled to reply count (comment: "so counts stay believable"). Sets each fake profile's `follower_base` and `following_base`: verified ×2.5–5.5, `small` ×0.35. | Every seeded row | **Yes**: invented metrics |
| 16 | `teamAccounts()` | `ab_team_v1` | Gives `verified`, `premium:"gold"` and fake audiences to `alienbook` (2.48M), `founder` (1.27M), `ali` (1.86M), `enki_archive` (612k), `orion_watch` (538k), `helix_lyra` (447k), `arcturus_rex` (503k), `luna_veil` (391k), `gaia_signal` (356k), `nova_pleiades` (284k). Applied only where the profile exists. | Up to 10 profiles | **Yes** |
| 17 | `seedGuides()` | `ab_guides_v1` | 8 **"Alienbook Guides"** (Sol Astra, Kael Soulpath, Mira Frequency, Dr. Enlil Codex, Vega Atlas, Tara Karma, Zeno Lineages, Noor Awaken): verified, gold, 286k–528k followers. 4 posts each (60% with stock video), 14–63 fan replies per post, guide answers on 18% of them, 140 guide replies in other threads, all guides follow each other. | 8 profiles; 32 posts; about 1,200 replies; about 220 guide replies; 56 follows | **Yes**: personas presented as real mentors |
| 18 | **Founder auto-login** | localStorage `ab_founder` | If nobody is signed in, creates or uses `founder@alienbook.app` with a hardcoded password (redacted: `alienb…`), signs in, sets `ab_bonus=2000000` stars, `verified`, `premium:"gold"`, species `hybrid`, and `ab_verified`/`ab_premium` flags. | 1 user | **Yes**: free paid status and a currency grant |

**Estimated totals after first boot.** These are estimates; the code was not executed.

| Table | Rows |
|---|---|
| `profiles` | about 340 |
| `transmissions` | about 20k–30k (fewer than 2.5k top-level) |
| `community_members` | about 9k–10k |
| `follows` | about 2k |
| `communities` | 39 |
| `dating_profiles` | 60, plus 10,000 virtual members in `ab-soulmatch` |
| `reactions`, `notifications`, `messages`, `conversations` | None at boot. Later created by `ab-life` bots and the user. |

### 2.5 Prototype tables compared with the production schema

**Prototype tables that do not exist in production:**

| Prototype table | Status | Recommendation |
|---|---|---|
| `users` | Emulates `auth.users` | Use Supabase Auth. Do not create a public `users` table. |
| `ai_messages` | Missing | Map to `oracle_messages`, with `ai_usage` for quotas. |
| `calls` | Missing | New table (call log) plus Realtime broadcast signalling, or drop the feature. |
| `dating_profiles` | Missing | New table, only if Soul Match ships. Needs RLS, location privacy and age gating. |
| `dating_swipes` | Missing | New table, only if Soul Match ships. Match detection should be server-side. |
| `ad_campaigns`, `ad_events` | Probably covered by `ad_*` | Confirm the exact production names and columns (`lineage` targeting, `budget`, `cta`). |

**Production tables with no prototype table.** The prototype fakes or stores these elsewhere:

| Production table(s) | Prototype stand-in |
|---|---|
| `message_reactions` | None |
| `reports` | localStorage `ab_reports` (ab-safety) and `ab_sm_<uid>.reports` |
| `user_blocks`, `privacy_settings` | `blocks` and `mutes` declared but unused; `ab_sm_<uid>.blocked` |
| `community_rules`, `community_flair` | `communities.rules` as text |
| `votes` | None (reddit-style) |
| `polls`, `poll_options`, `poll_votes` | Encoded in `transmissions.content` with the `⟦poll …⟧` and `⟦vote` markers |
| `award_types`, `award_gifts` | Soul Match "gifts" priced in stars, localStorage |
| `lists`, `list_members`, `custom_feeds`, `custom_feed_communities` | None |
| `post_views` | localStorage `post_views_<id>` (`views.ts`) |
| `post_events` | The engine's `events` table (separate schema) |
| `space_items`, `user_space` | localStorage `alienbook.space.showcase` and `.backdrop` (`spaceShowcase.ts`) |
| `user_inventory`, `shop_items`, `purchases` | `shop-items.json` plus localStorage `ab_owned`; star balance is `50 + ab_bonus + karma − ab_stars_spent` |
| `missions`, `user_missions`, `badges`, `user_badges`, `game_scores` | localStorage `alienbook_karma_local` (`gamePts`, `lesson`, `practice`) |
| `oracle_messages`, `ai_usage` | `ai_messages` |
| `announcements` | Conversations with `announce:true` |
| `avatars` | localStorage `alienbook_avatar_config`, `alienbook_dna_portrait`, `alienbook_profile_avatar`, plus the avatar migration's `avatar_*` tables |
| `onboarding_sessions`, `neural_credentials`, `user_roles` | None |

### 2.6 Other SQL in the bundle compared with production

| Source | Creates | In production? | Notes |
|---|---|---|---|
| `engine/schema.sql` | enums `intent_mode`, `trust_state`, `post_tone`, `post_status`, `checkin_phase`; tables `users`, `posts`, `events` (append-only via rules), `user_karma`, `viewer_state`, `post_stats`, `integrity_flags`, `checkins`, `follows(follower, followee, ts)`; RLS on `events` and `checkins` | **None of the tables exist.** The `follows` columns conflict with production (`follower_id`, `following_id`). | Map `users` to `profiles` (add `interests`, `intent_mode`, `trust_state`), `posts` to `transmissions` (add `topics`, `topic_weight`, `tone`, `stimulation`, `classifier_version`, `status`), and `events` to `post_events`. Add `user_karma`, `post_stats`, `viewer_state`, `integrity_flags` and `checkins` as new tables. |
| `supabase/migrations/20261031_avatar_studio.sql` | `species`, `avatar_sources`, `avatar_jobs`, `avatar_variants`; private buckets `avatar-sources` and `avatar-results`; storage policy by uid folder; functions `avatar_jobs_today(uid)` and `avatar_purge_sources()` (SECURITY DEFINER, **no `search_path` set**); realtime publication | **No** (production has `avatars`) | 30-day retention through `pg_cron` (scheduled manually). `species` rows are not seeded; they come from `avatar/species.json`. Includes a DOWN script. |
| Referenced but **missing** from the bundle | `handoff/2033_polls.sql`, `supabase/2032_official_channels.sql`, `supabase/profile_images_storage.sql` | — | Ask for these from the repo. |

---

## 3. Engine, sim, tests, avatar, handoff, supabase, src

### 3.1 `engine/`: Karma-Uplift Engine (pure TypeScript, no DOM, no network)

| File | Role |
|---|---|
| `config.ts` | Every tunable, in `DEFAULT_CONFIG`. Signal values: lift +1, drain −1.5, save 0.6, hide −0.6, mute −1.2, confirmed_report −3, like 0.1, helped 1 … Karma: 90-day half-life, `n0`=8, priors, weights light .35, give .25, truth .2, depth .2. Rater weight 0.2–2.0. Reach multiplier 0.75–1.5. Modes Focus, Heal, Grow, Connect with score weights. Slate of 20 with 70/20/10 taste/stretch/surprise quotas, author cap 2 per 10, 48 h window. Governor (60 items or 30 min; Heal mode). Exploration cohort K=30. Integrity modules (rings, concentration, velocity, sybil, raterBudget, influenceCap). Simulator and tune settings. |
| `types.ts` | `User`, `Post`, `EngineEvent`, `Checkin`, `Follow`, `Store`, `KarmaVector`, `PostStats`, `IntegrityFlag`, `ViewerState`, `Candidate`, `ScoreBreakdown`, `FeedResult` and related types |
| `util.ts` | `clamp`, `sigmoid`, `logit`, `mulberry32`, `hash32`, `gaussian`, `percentileRank`, `gini`, `pearson`, `median`, `deepMerge`, `getPath`, `setPath`, `now` |
| `signals/index.ts` | Event taxonomy (`ENERGY_TYPES`, `REACTION_TYPES`, `KARMA_TYPES`, `ENGAGEMENT_TYPES`), `signalValue`, `replyType` (thoughtful means more than 25 words and answered), `readSignal` (80% read), `makeEvent` |
| `indexer.ts` | `buildIndex(store,cfg,upTo)`: point-in-time lookup maps |
| `karma/index.ts` | `computeKarma`, with geometric frequency F = exp(Σwᵢ ln(dᵢ+1)) − 1, saturation, Bayesian shrinkage, `raterWeight`, `reachMult`, `isNewAuthor`, `eventWeight` |
| `post/index.ts` | `RuleClassifier` (topic lexicon, tone and stimulation; designed so an LLM can replace it), `computePostStats` (posterior, LCB, tension), `thompsonSample` |
| `viewer/index.ts` | `energyMap` (EMA of check-ins), `computeViewerState` (topic affinity), `targetStim`, `fit` |
| `integrity/index.ts` | `runIntegrity`: reversible flags for mutual rings, concentration, velocity bursts from new accounts, sybil device/signup groups, rater budget and influence cap |
| `safety/index.ts` | `SAFETY_RULES`: removed status, 2+ confirmed reports, threat lexicon, more than 2 links, 5+ mentions, links from accounts under a day old. Returns ALLOW, LIMIT or DROP. Never reads karma. |
| `explain/index.ts` | `explainCandidate` ("Why am I seeing this?") in **English and Hebrew** |
| `derive.ts` | `computeAll(store,cfg,now)` builds everything from the append-only log. `karmaHistory` |
| `pipeline/index.ts` | Staged feed: sources (in-network, out-of-network, exploration), hydrator, filters, scorers (`KarmaUpliftScorer`, `XLikeScorer`, `ChronoScorer`), `KarmaSlateSelector` (MMR, quotas, energy arc), `TopKSelector`, `ImpressionSideEffect`, `runFeed`, `governorOnCheckin`, 5% holdout |
| `index.ts` | Re-exports all of the above |
| `loader.js` | Browser loader (`window.KUE_load`): fetches `.ts`, strips types with Babel, links relative imports. Comment: "Same .ts files run unchanged in Deno / Supabase Edge Functions." |

- **Portability:** yes. The logic can move unchanged into a server module (Node, Deno or an Edge Function).
- **Backend needs:**
  - a real append-only event log, for example `post_events`
  - check-ins
  - batch or incremental jobs to materialise `user_karma` and `post_stats`, because `computeAll` rebuilds from the full store in memory and will not scale
- **v2 does not use the engine.** Only the Karma Lab does. v2's feed ranking is a separate `rank.why` path inside v2.

### 3.2 `sim/` and `tests/`

- **`sim/index.ts`** is the synthetic population simulator. The header says "ALL DATA HERE IS SYNTHETIC". Contents:
  - `genPopulation`: 1,000 users with honest, bait and botnet strategies plus bot raters, and topic text lists
  - `runSim`
  - `comparePolicies` (karma, chrono, xlike)
  - `autoTune`: random search under Gini and tension limits
  - `makeDemoStore`
  - `SIM_EPOCH` = 2026-10-01

  It is portable as a dev and QA tool only.
- **`tests/index.ts`** has 17 engine tests:
  - Karma (5): diminishing returns, shrinkage, 90-day decay, no self-influence, geometric frequency
  - Score (3): monotonic in lift and in drain, tension penalised
  - Slate (3): 70/20/10, at most 2 per author in 10, energy arc
  - Integrity (2): rings cut, new-account burst blocked
  - Cold start (2)
  - System (2): deterministic; 5,000 candidates in under 200 ms

  They run in the Lab's Tests tab or in any JS runtime after transpiling, so they can be ported to Vitest or Jest.

### 3.3 `avatar/`: Avatar Transformation Studio engine (used by `AvatarStudio.dc.html`)

| File | Contents |
|---|---|
| `species.json` | v1. **15 species**: reptilian, alpha-draconian, grey, nordic, tall-white, mantis, arcturian, sirian, lyran, andromedan, orion, blue-avian, anunnaki, hybrid, cetacean. Each has `id, app, sort, name_en, name_he, origin, description, skin, skin_spec, eyes, head, features, preserve, avoid, palette, look, render, defaults`. Species can be added without code changes. |
| `studio-engine.js` | `window.ABAvatar`: `CONFIG` (15 MB max, at least 768 px, 4 variants, 3 attempts, 30-day retention, 5 a day or 20 if verified, QA thresholds), `loadSpecies`/`addSpecies`, `buildPrompt`/`buildOpenAIPrompt`, `ingest` (EXIF strip and checks), `analyze` (MediaPipe face and selfie multiclass segmentation), `providers` (described below), `renderMock`, `qa` (SSIM, human-skin coverage, tone delta, identity geometry), `runJob`, `refine`, `crops`, `sources` (**AES-GCM encrypted** source photos with a non-extractable key in IndexedDB), `history`, `todayCount`/`dailyLimit`, `setAvatar`/`removeAvatar`, `speciesPreview` |
| `tests.js` | `window.ABAvatarTests`: 9 tests (catalogue, prompt template, 4 QA metrics, retry logic, demo provider, deterministic textures) plus a QA benchmark |

- **Providers:**
  - `mock`: on-device procedural skin
  - `remote`: Supabase Edge Function URL taken from localStorage `ab_avatar_endpoint`, bearer `ab_avatar_anon`
  - `openai`: **direct browser call** to `api.openai.com/v1/images/edits` with a BYO key in localStorage `ab_openai_key`
- **Persistence:**
  - IndexedDB `ab-avatar-studio` (stores `jobs`, `sources`, `keys`, `previews`)
  - localStorage `ab_species_extra`, `alienbook_avatar_meta`, `alienbook_dna_portrait`, `alienbook_dna_species`, `ab_avatar_provider`
- **External:** `cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14`, plus the `face_landmarker` and `selfie_multiclass_256x256` models from `storage.googleapis.com`
- **Portable?** The client pipeline (ingest, QA, mock and masks) is. The remote provider path needs the Edge Function. The direct OpenAI path must be removed.

### 3.4 `handoff/*.ts.txt`: server route drafts (TanStack Start `createFileRoute` server handlers)

| File, then route | What it does | Upstream API and model | Secrets and env vars | Auth / quota | Issues |
|---|---|---|---|---|---|
| `api-dna-portrait.ts.txt`, `/api/dna-portrait` (`src/routes/api/dna-portrait.ts`) | POST `{image (data URL), prompt, species, reference?}`. With a photo it calls OpenAI **image edits** (face plus an optional reference image). Without one it calls **generations** (1024×1536). Returns `{image}` as a data URL. | `api.openai.com/v1/images/edits` and `/generations`, `gpt-image-1`, `input_fidelity: high` | `OPENAI_API_KEY` | `requireUser`, `withinAiQuota(user,"dna-portrait",6/day)` from `src/lib/apiGuard` (not in the bundle) | Prompt capped at 2,000 characters. No image size or type limit beyond a regex. No content screening (faces of minors, nudity). |
| `api-podcast.ts.txt`, `/api/podcast` | POST `{lines:[{who:'a'/'b', text}]}`, up to 400 lines. Chunks at about 1,900 characters, calls ElevenLabs **Text-to-Dialogue**, concatenates the MP3 frames. | `api.elevenlabs.io/v1/text-to-dialogue`, `eleven_v3`, `mp3_44100_128` | `ELEVENLABS_API_KEY`, optional `ELEVENLABS_VOICE_A` and `ELEVENLABS_VOICE_B` (defaults are public voice IDs `9BWtsM…` and `IKne3m…`) | **None** | Open, unauthenticated cost proxy. |
| Same file, commented block, then `/api/podcast-script` | POST `{prompt}` (up to 60k characters) to Claude Messages; returns the text. The client first tries `window.claude.complete`. | `api.anthropic.com/v1/messages`, model `ANTHROPIC_MODEL` or `claude-sonnet-4-5`, `max_tokens` 8000 | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | **None** | Open proxy. It is commented out, so it is not deployable as-is. |
| `api-tts.ts.txt`, `/api/tts` | POST `{text (up to 1,200), voice}`, maps Kokoro voice IDs to OpenAI voices, streams MP3. | `api.openai.com/v1/audio/speech`, `gpt-4o-mini-tts` | `OPENAI_API_KEY` | **None** | Open proxy. |

Routes that v2 calls but that have **no handoff draft** in this bundle:

- `/api/ali-image` and `/api/ali-video` (with polling)
- `/api/podcast-script` (commented out only)
- Seedance video, called directly at `https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks` with a **BYO key** or a proxy URL

### 3.5 `supabase/`

| Path | Creates or does | Secrets | Notes |
|---|---|---|---|
| `migrations/20261031_avatar_studio.sql` | See section 2.6 | — | — |
| `functions/avatar-generate/index.ts` | Deno Edge Function. Authenticates the caller from its JWT through `supabase-js@2` (`esm.sh`). Calls RPC `avatar_jobs_today`; the limit is `AVATAR_DAILY_LIMIT` (default 5) ×12. Calls the OpenAI image edit with an optional mask, then a **VLM judge** through `gpt-4o-mini` chat completions (JSON scores: skin_realism, identity, species_fidelity, …). Returns `{image (data URL), vlm, provider, cost: 0.04}`. | `SUPABASE_URL`, `SUPABASE_ANON_KEY` (auto-injected), `OPENAI_API_KEY`, `IMAGE_PROVIDER` (default `openai`), `AVATAR_DAILY_LIMIT` | **Bugs and risks:** it never inserts `avatar_jobs` rows, so the daily limit can never trigger. CORS is `*`. No content screening (a TODO says nudity and minors, plus C2PA). Results are not stored in `avatar-results`. No body validation. |

### 3.6 `src/**`: repo source copies

Files with a `.src` twin are identical copies. Only the `.src` versions are loaded, through `ab-runtime`'s `FILES` list. The plain `.ts`/`.tsx` duplicates are unused copies.

| File | What it is | Loaded by v2? | Fabricated data? |
|---|---|---|---|
| `lib/species.ts(.src)` | Avatar species system: 22 keys (8 core + grey, nordic, tall_white, yahyel, essassani, hybrid, blue_avian, felinoid, draconian, insectoid, aquatic, time_traveler, interdimensional). `BACKGROUNDS` (19), `MARKINGS` (14), `EXPRESSIONS` (6), `AURA_INTENSITIES` (4), `AURA_FX` (6), `FRAMES` (7), avatar config persisted in `alienbook_avatar_config`, `HANDLE_SPECIES` (9 mock handles) | Yes (`AB.species`) | `HANDLE_SPECIES` maps mock users |
| `lib/speciesIdentity.ts(.src)` | Declared "species identity" layer: 12 identities (human, reptilian, hybrid, pleiadian, arcturian, sirian, andromedan, zeta, draconian, insectoid, lyran, other). `resolveSpeciesIdentity`, `speciesIdentityInfo`, `avatarSpeciesForIdentity`, `load/saveMySpecies` (`alienbook_profile_species[_custom]`). `HANDLE_IDENTITY` (17 mock handles). | Yes (`AB.identity`) | `HANDLE_IDENTITY` mock map |
| `lib/reactions.ts.src` | Cosmic reaction set (resonate ✦, ignite 🔥, awe 🌌, laugh 😆). Per-post choice in localStorage `ab_post_reactions_v2`. **`reactionBreakdown()` invents a split of the total across the four reactions.** | Yes | **Yes**: the breakdown |
| `lib/verified.tsx.src` | `VerifiedBadge` and `OfficialBadge`; `HANDLE_VERIFIED` is a **hardcoded list of 20 handles** labelled "Verified member, Alienbook paid subscriber". | Yes | **Yes**: fake paid-verified status |
| `lib/channels.ts.src` | 20 core "Frequency Channels" (reptilian-bloodline-files, pleiadian-light-codes, …, dream-navigation) with `price` (0–450 stars), **`tuned` counts (5,620–48,900)**, `holder` mock handles (9). `transmissionsFor()` builds a pinned welcome post plus lesson posts. | Yes (`AB.channels`) | **Yes**: tuned counts and holders |
| `lib/channelLessons.ts.src` | About 139 lessons across 33 keys (20 channels + 13 lineage courses). `lessonsForChannel`, `lessonsFor` (species fallback). Header: "100% local mock data". | Yes (`AB.lessons`) | Lessons carry **fake recency labels** ("2h ago", "1d ago"). Content-risk note: the "Reptilian bloodline" lessons echo conspiracy tropes about families controlling banks and media; they need editorial and legal review. |
| `lib/feedPosts.ts(.src)` | `FEED_POSTS`: header says "80 high-quality posts" but there are **135**, with 112 comments by 29 invented handles and invented resonance counts. Also `SPECIES_META`, `TYPE_META`, `emojiForHandle`. | **Yes** (`AB.feed`, then seeded into the DB) | **Yes** |
| `lib/tribes.ts.src` | 10 tribes with **invented member counts** (All 2.4M, Human 612k, Pleiadian 486k …), `formatMembers` | Yes | **Yes** |
| `lib/views.ts.src` | `formatCompact`; views start at 0 and are stored in localStorage `post_views_<id>` (per device) | Yes | No (honest, but local only) |
| `lib/useNow.ts.src` | Shared 20 s ticking clock, `formatRelative` | Yes | No |
| `components/AlienSpeciesAvatar.tsx(.src)` | Pure SVG species avatar, about 30 KB (sizes sm/md/lg/xl; aura, markings, expression, accessories, backdrops) | Yes | No |
| `components/AlienbookLogo.tsx.src` | Brand mark (lime speech bubble with alien head) | Yes | No |
| `components/SpeciesBadge.tsx(.src)` | Coloured species pill | Yes | No |
| `components/SpeciesTag.tsx.src` | Species identity tag; `SpeciesTagByHandle` | Yes | Uses mock handle maps |
| `components/oracle/AliMark.tsx.src` | Ali alien-head glyph | Yes | No |
| `routes/avatar.tsx(.src)` | Avatar Studio route (species, skin, eyes, aura, expression, accessories, backdrops, markings, frames, html2canvas export, set as profile picture, share link `https://alienbook.io/@handle`). Needs `UserContext`, `store` (`useApp().owned`) and `profileAvatar`, which `ab-runtime` shims. | Yes (`AB.AvatarStudio`, legacy) | No |
| `lib/mockData.ts` | `BEINGS` (9 mock users with follower counts of 5.4k–48k), `SHOP_ITEMS` (52, identical to `shop-items.json`), `INITIAL_NOTIFICATIONS` (5), `CONVERSATIONS` (3), `RANKS`, `ACHIEVEMENTS`, `FREQUENCY_CATEGORIES`, `RARITY_META`. Header: "all mock, no backend". | No; only the shop catalogue was extracted to JSON | **Yes** (except the shop catalogue) |
| `lib/liveActivity.ts` | An ever-climbing "energy field" counter (`ab_energy_field`) and generated activity events | No | **Yes** |
| `lib/living.ts` | Phantom usernames, phantom comments and notifications, signal tiers, `estimatedReach`, streaks | No | **Yes** |
| `lib/population.ts` | "Living Network": 1,000 founding beings plus 180–640 new beings **per day** | No | **Yes** |
| `lib/officialChannels.ts` | 10 "official" accounts (team plus 9 "channel stewards"), 20 fixed UUID channels mapped to the production `channels` table (via the missing `2032_official_channels.sql`), interest mapping | No | Editorial. **Check that the stewards are real staff accounts.** |
| `lib/spaceShowcase.ts` | Profile Space showcase (localStorage `alienbook.space.showcase` and `.backdrop`). **`deterministicShowcaseFor(handle)` invents owned items for other users.** | No | **Yes** |
| `lib/profileAvatar.ts` | Profile picture store (`alienbook_profile_avatar`), square crop, upload to Supabase bucket `profile-images` | Shimmed by `ab-runtime` | No |

### 3.7 `src/styles.css` (repo theme) compared with `ab-theme.css` (what v2 renders)

**`src/styles.css`** (Tailwind v4, shadcn-style tokens through `@theme inline`; header "Cosmic neon palette"):

- **Dark (`:root`):**

  | Token | Value |
  |---|---|
  | `--background` | `#05020d` |
  | `--foreground` | `#eae6ff` |
  | `--card` | `#100826` |
  | `--popover` | `#140a2e` |
  | `--primary` | `#d3f82b` (called "teal", but it is lime) |
  | `--secondary` (magenta) | `#ff44a8` |
  | `--muted` | `#1a1140` |
  | `--muted-foreground` | `#a89ccf` |
  | `--accent` (deep purple) | `#2a1154` |
  | `--destructive` | `#ff5470` |
  | `--border` | `#2e1c5c` |
  | `--input` | `#241645` |
  | `--ring` | `#d3f82b` |
  | `--radius` | `1rem` (sm through 3xl derived) |

  Named tokens: `--teal`, `--magenta`, `--cosmic-purple`, `--cosmic-purple-light` (`#5b2a9e`), `--starlight` (`#cbb8ff`). Gradients: cosmic, neon (lime to violet to magenta), aura, magenta, teal. Glows: teal, magenta, purple. Shadows: cosmic, float.
- **`.oled`:** pure black surfaces.
- **`.light`:** white background, text `#0f1419`, primary `#4f7a00`.
- **Fonts:** display "Space Grotesk", body "Inter".
- **Utilities:** `text-gradient-neon/teal`, `bg-cosmic`, `glass`, `glow-teal/magenta`, `card-cosmic`, `neon-outline`, `hover-glow`, `aura-ring`.
- **Animations:** about 25 keyframes (float, pulse-glow, twinkle, numberPop, freqPulse, particleBurst, membership badge shimmer `mb-*`, …), a neon scrollbar and a focus ring in the "teal" colour.

**`ab-theme.css`** (loaded by `ab-runtime`; this is what v2 actually looks like):

- **Activation and fonts.** Keyed on `html[data-theme="dark"|"light"]` (localStorage `alienbook_theme`). **Font: Figtree** (400–800, headings 800, −0.015em tracking).
- **Dark:**

  | Token | Value |
  |---|---|
  | `--ab-bg` | `#000000` |
  | `--ab-surf` | `#0f0f10` |
  | `--ab-surf2` | `#1c1c1e` |
  | `--ab-line` | `#262628` |
  | `--ab-line2` | `#3a3a3d` |
  | `--ab-text` | `#f5f5f5` |
  | `--ab-text2` | `#c7c7cc` |
  | `--ab-muted` | `#a1a1a8` |
  | `--ab-accent` | `#d3f82b` (hover `#c2e620`, press `#b0d214`) |
  | `--ab-ink` | `#d3f82b` |
  | `--ab-onaccent` | `#04110e` |
  | `--ab-danger` | `#ff4d5e` |
  | `--ab-r` (radius) | **14px** |
  | `--ab-rb` (pill radius) | 9999px |
  | `--ab-grad` | lime → `#7ee081` → `#2dd4bf` |

- **Light ("warm paper"):** bg `#f5f2ea`, surf `#fbf9f3`, text `#27243a`, ink `#5a6e00`, danger `#c4162b`, grad lime → `#f0d98a` → `#cdbff5`.
- **Remapping.** It maps all shadcn tokens to `--ab-*`, forces every `rounded-*` class to 14 px and rounded-full buttons to pills, and removes the neon glows and gradients. `ab-runtime` exposes these as Tailwind colours `ab-bg`, `ab-surf`, … `ab-danger`.
- **Stale comment.** The header claims "Industry tokens (steel accent, Barlow / Barlow Condensed, square corners)". **That does not match the values.**

### 3.8 Data files

- **`shop-items.json`** has 52 items with `id, name, price (50–2,200 stars), category` (species 8, backdrop 8, accessory 6, pet 6, frame 5, effect 5, badge 5, artifact 5, aura 4), `rarity` (common 9, rare 14, epic 15, legendary 10, mythic 4), `emoji, tagline, gradient[2], description`. v2 `/shop` loads it with `fetch("shop-items.json")`. It is a product catalogue, not fabricated metrics, and maps to `shop_items`.
- **`src/data/alienbook.json`** is an older mock dataset that **no code loads**. Contents:
  - `currentUser` "@zyx.nebula" (4,820 starseeds)
  - species (6), abilities (6), ranks (3)
  - `posts` (6) and `stories` (7)
  - quests (3)
  - events with fake attendee counts (4,820 and 19,203)
  - leaderboard (4, scores 80k–98k)
  - shopItems (6)
  - `energyPacks` ($4.99/$12.99/$24.99) and `tiers` (Free, Nova $4.99, Council)
  - **`influencers`: 4 invented testimonials with follower counts (2.1M, 3.4M …)**

---

## 4. The other prototypes

| File | Purpose | Loads | Reachable from v2? | Data and fabrication notes |
|---|---|---|---|---|
| `Alienbook.dc.html` (v1, 83 KB) | First live recreation of the repo: StarField shell, PublicHome, Auth, Feed (routes `#/auth`, `avatar`, `explore`, `feed`, `messages`, `onboarding`, `post`, `profile`). Imports `TransmissionCard`. | `support.js`, `_ds/…/_ds_bundle.js`, `ab-runtime.js`, `public/favicon.png` | **No.** Not referenced from v2. Superseded. | Uses `AB.supabase`, which is ABLocal (same seeded data). |
| `AvatarStudio.dc.html` (52 KB) | "Become your species" photo studio: steps consent, photo, species, style, results, save. Includes provider settings (Edge Function URL placeholder `https://your-project.supabase.co/functions/v1/avatar-generate`, BYO OpenAI key), history and tests. | `dna-morph.js`, `avatar/studio-engine.js`, `avatar/tests.js` (which fetch `avatar/species.json`) | **Yes.** `<dc-import name="AvatarStudio">` on `#/avatar` and `#/dna` (photo tab). | Unsplash sample faces. Stores the user's OpenAI key in localStorage. |
| `Karma Engine Lab.dc.html` (67 KB) | Developer lab for the engine: tabs config, sim, feed, karma, events, attack, tests. Loads the engine, sim and tests through `KUE_load`, then runs `makeDemoStore` (synthetic). | Industry `_ds` `styles.css` and bundle, `@babel/standalone@7.24.7` (unpkg), `engine/loader.js` | **No.** v2's `#/karma` is the NW frequency page, not the lab. | All synthetic, and labelled as such. |
| `SoundHealing.dc.html` (35 KB) | "Sound Healing" player: **27 WebAudio-synthesised tracks** (solfeggio and binaural, for example "528 Hz Joy Restore", "Nervous System Reset", "Anxiety Release 4-7-8") with noise beds, bowls, visualiser, sleep timer, shuffle and repeat. | `support.js` only | **Yes.** `<dc-import name="SoundHealing">` on `#/sound` (nav item "Sound Healing"). | Persists localStorage `ab_sound_liked`, `ab_sound_recent`, `ab_sound_vol`. No external calls. **Health-claim wording** needs review. |
| `Spaces.dc.html` (34 KB) | X-style live audio "Spaces": list, create, room UI, scheduling and local recording. | `support.js`; uses `window.ABNAMES` and `AB` | **Yes.** `<dc-import name="Spaces">` on `#/spaces` (More menu and create sheet). | **Fabricated:** "live" rooms with invented hosts and listener counts (40–940, ticking), a simulated crowd and speakers. No real audio transport (no WebRTC); only the local mic is recorded to IndexedDB `ab-spaces` (localStorage `ab_spaces_recs`, `ab_spaces_sched`). |
| `TransmissionCard.dc.html` (17 KB) | v1 post card. | `_ds` bundle, `ab-runtime.js` | **No.** Used only by v1. | — |
| `TransmissionCardV2.dc.html` (17 KB) | v2 post card (tribe line, badge, species tag, actions). | `ab-runtime.js`, `freq-field.js` | **Yes.** `<dc-import name="TransmissionCardV2">`, 11 uses. | It displays whatever counts the post carries, which in v2 are fabricated. |

---

## 5. `_ds/industry-07e58652…`: Industry design system

**Files present:** only 5.

- `readme.md`
- `_ds_manifest.json`
- `styles.css`
- `_ds_bundle.js`: an empty namespace stub, `Industry_indust`, with no components
- `_adherence.oxlintrc.json`

The readme and manifest list pages that are **not in the bundle**: `components/*.html` (buttons, cards, dialog, forms, navigation, table), `foundations/*.html` (color, icons, image, layout, type), `theme.html`, `theme.json`, `thumbnail.html`, `templates/deck` (21 slides), `templates/landing` ("Holdfast" demo) and `assets/photo.jpg`.

**Tokens (`styles.css :root`):**

| Group | Values |
|---|---|
| Colour | bg `#f2f2f3`, surface `#e9e9ea`, text `#1d1f20`, **accent `#5980a6` (steel blue; a mono scheme)**, accent-2 `#728fab` (a stand-in; treat it as the same role), divider: text at 16% |
| Ramps | OKLCH 100–900 ramps for neutral, accent and accent-2 (for example accent-100 `#eef6ff` … accent-900 `#1d2d3d`) |
| Type | `--font-heading` "Barlow Condensed" 600, `--font-body` "Barlow" 400 (Google Fonts), body 15 px with 1.55 line height |
| Spacing (density 0.85×) | `--space-1..8` = 3.4, 6.8, 10.2, 13.6, 20.4, 27.2 px |
| Radius | sm 2 px, md 4 px, lg 7 px. Blueprint frames are **0**. |
| Shadows | sm, md, lg: ink-tinted `color-mix` |

**Components (classes):**

- `.btn` with `-primary`, `-secondary`, `-ghost`, `-icon`, `-block`
- `.tag` with `-accent`, `-accent-2`, `-neutral`, `-outline`
- `.field`, `.input`, `.radio`, `.seg`, `.seg-opt`
- `.card` with `-kicker`, `-title`, `-body`, `-meta`
- `.elev-sm`, `.elev-md`, `.elev-lg`
- `.nav`, `.nav-brand`
- `.table`
- `.dialog-backdrop`, `.dialog` (`-title`, `-body`, `-actions`)
- `.hr`
- `.blueprint`, with four `<i class="corner tl|tr|bl|br">` registration marks
- `.duotone`
- `.text-muted`

**Rules:**

- Wireframe look: **square corners**, hairline borders and "+" registration marks on cards, figures and the primary button.
- Cards and figures are transparent line drawings with no fill. The solid accent primary button is the only filled object.
- A visible modular grid.
- Photos are duotoned into the accent.
- Lucide icons at **stroke 1.5**.
- Themed hover, pressed and `:focus-visible` states (2 px accent outline).
- Disabled controls at 45% opacity.
- Use accent-700 for body-size accent text, because accent on the ground only reaches 3:1.
- Avoid `.hr`.

**Lint (`_adherence.oxlintrc.json`):** warns on raw hex colours, raw px values and any font family other than Barlow or Barlow Condensed.

**Where it is used:** v1 (bundle stub), the Karma Engine Lab (full `styles.css`) and the v1 TransmissionCard (bundle stub). **v2 does not use it.** v2's look (lime, black or warm paper, Figtree, 14 px radius, 2-stroke icons) contradicts these rules, so the team should decide which system is canonical.

---

## 6. Assets

| Path | Contents | Referenced by code? |
|---|---|---|
| `public/favicon.png` | 256×256 RGBA: the lime speech-bubble alien-head logo on black | Only by v1 (`<link rel="icon">`). v2 uses an **inline SVG data-URI favicon** of the same mark. |
| `.thumbnail` | 640×365 WebP: Claude Design project thumbnail of the v2 feed (fake users "Sol Astra", "Intan Pratama"; "7,582 online"; fabricated resonance counts) | No |
| `uploads/` (12 files, about 5 MB) | 9 Hebrew-named macOS screenshots ("צילום מסך", which means "Screenshot"), described below, plus 3 more. **2 byte-identical duplicate pairs** (`-dbbe141d` and `-33b8f0de` suffixes). | **No code references `uploads/`** |
| `screenshots/` (154 JPGs, about 4.4 MB) | Claude Design QA captures named `NN-<topic>.jpg` (frames 01–05) or `<topic>.jpg`. Groups by count: pages 13, nw 11, prem 8, beams 6, snap 5, then 4 each for warp, ux, studio, rept, qa–qc, morph, menu, like, final and check, and smaller groups (v2b, qd, persona-grid, lib, home, feed, explain, avs-mock, e2e, faces, lab, err, dead, board, avatar, av, games, light, vids, debug, access, avs-bench, beam-studio, …). **10 are identical 3.7 KB blank frames** (failed captures). | No |

**Contents of `uploads/`:**

- **2026-10-18 (3 files):** Higgsfield AI site, Explore page and AI Influencer page (competitor reference).
- **2026-10-21 (2 identical files):** X/Twitter home feed. Contains an Elon Musk post, a **real Israeli political ad (Gadi Eisenkot)** and a real user account.
- **2026-10-28 (4 files):** X Creator Studio: "Create your Space" and "Welcome to Spaces" dialogs, the X Premium pricing modal (₪23.90 and ₪46) and the Grok page.
- **`Screenshot 2026-11-28 at 22.16.28.png`:** the Alienbook v2 right rail ("Live now 7,428 online", "Today on Alienbook" with fabricated resonance counts, karma 30, 3D Dormant).
- **`detailed-d-rendering-reptilian-humanoid-…-414033120.webp`:** 800×800 **Dreamstime stock image with a visible watermark**. It is unlicensed and must not be used.

**What v2 actually references:**

- **Local files:**
  - all `ab-*.js` except `ab-localdb.js` (`ab-runtime` loads that), `dna-*.js`, `freq-field.js` and `support.js`
  - `shop-items.json`
  - through `ab-runtime`: `src/styles.css`, `ab-theme.css` and the 16 `src/**/*.src` files
  - through `AvatarStudio`: `avatar/*.js` and `avatar/species.json`
  - through dc-import: `AvatarStudio`, `SoundHealing`, `Spaces` and `TransmissionCardV2`
- **No raster or vector asset from the bundle is referenced.** The names `alienbook-mark*.svg`, `alienbook-avatar.jpg`, `alienbook-avatar-stage.png`, `ali-image.png`, `ali-video.mp4` and `<id>-codex.txt` are **download filenames** for content generated at runtime, not files that exist.
- **Remote media:** `images.unsplash.com` (academy, persona and topic photos; 117 distinct photo IDs across the helper, `src` and prototype files) and `assets.mixkit.co` (33 distinct stock video IDs attached to fake posts).

---

## 7. Secrets check

Values are redacted after 6 characters.

| File | Location | Type | Value (redacted) | Verdict |
|---|---|---|---|---|
| `ab-runtime.js` | line 8 | Supabase **publishable** key (`SUPABASE_ANON_KEY`), plus project URL `ubkpgylpykejjeserkev.supabase.co` | `sb_pub…` | **Expected** and safe for clients. Currently dead code, because ABLocal is used instead. |
| `Alienbook v2.dc.html` | line 4748 (GIF picker) | Giphy API key in a query string | `dc6zaT…` | Giphy's **well-known public beta key**: deprecated and heavily rate-limited. Not a leaked secret, but not usable in production. Proxy a real key server-side. |
| `Alienbook v2.dc.html` | line 4748 | Tenor v1 API key | `LIVDSR…` | Google's **public Tenor v1 demo key**. Tenor v1 is retired. Replace with Tenor v2 or Klipy through the server. |
| `ab-localdb.js` | `createClient` (line about 825) | **Hardcoded credentials**: email `founder@alienbook.app` and password | `alienb…` | Local only, but it auto-signs-in every visitor as "founder" (verified, gold, 2M stars). **Remove.** |
| `handoff/api-podcast.ts.txt` | `VOICE` defaults | ElevenLabs voice IDs | `9BWtsM…`, `IKne3m…` | Public voice-library IDs, **not secrets**. The key itself is read from `process.env.ELEVENLABS_API_KEY`. |

**Not found anywhere** (scanned all text files): `service_role` keys or secret JWTs, `sb_secret_`, OpenAI (`sk-`, `sk-proj-`), Anthropic (`sk-ant-`), ElevenLabs keys, Stripe (`sk_`, `pk_`, `rk_`), fal, Replicate, Hugging Face, GitHub, AWS, Slack or Google `AIza` keys.

**BYO-key anti-patterns.** User-supplied keys are kept in plain localStorage:

- `ab_ai_engine`: OpenAI or fal (`ab-newworld`)
- `ab_openai_key`: OpenAI (`studio-engine`, `AvatarStudio`)
- the Seedance key or proxy URL in v2's video studio settings

**Server env vars needed** (from `handoff/` and `supabase/functions/`):

- `OPENAI_API_KEY`
- `ELEVENLABS_API_KEY` (optional `ELEVENLABS_VOICE_A`, `ELEVENLABS_VOICE_B`)
- `ANTHROPIC_API_KEY` (optional `ANTHROPIC_MODEL`)
- `IMAGE_PROVIDER`
- `AVATAR_DAILY_LIMIT`
- `SUPABASE_URL` and `SUPABASE_ANON_KEY` (Edge Function, auto-injected)
- A Seedance (BytePlus Ark) key for `/api/ali-video` (implied; no draft)

---

## 8. External services and CDNs in this slice

| Host | Used by | For |
|---|---|---|
| `unpkg.com` | `support.js` (react 18.3.1, react-dom, babel 7.29.0), `ab-runtime` (lucide 0.575.0 or `@latest`, babel `@7`), Karma Lab (babel 7.24.7) | Runtime and transpiler (prototype only) |
| `cdn.jsdelivr.net` | `ab-runtime` (`@tailwindcss/browser@4`, html2canvas 1.4.1), `ab-voice` (kokoro-js 1.2.0), `dna-*` and `studio-engine` (`@mediapipe/tasks-vision@0.10.14`) | Libraries |
| `esm.sh` | `ab-voice` fallback; Edge Function `supabase-js@2` | Libraries |
| `storage.googleapis.com/mediapipe-models` | `dna-morph`, `dna-live`, `studio-engine` | Face landmarker and selfie segmenter models |
| Hugging Face hub (implicit) | `ab-voice` (`onnx-community/Kokoro-82M-v1.0-ONNX`) | TTS model |
| `fonts.googleapis.com` | `ab-runtime` (Figtree), `_ds` (Barlow, Barlow Condensed) | Fonts |
| `images.unsplash.com` | academy modules, `ab-newworld` (`FACES`, `POOL`, `photo`), `channels.ts`, `AvatarStudio` | Stock photos (including faces of real people used as fake-user avatars) |
| `assets.mixkit.co` | `ab-localdb` seeds | Stock videos on fake posts |
| `api.openai.com` | `ab-newworld` and `studio-engine` (browser, BYO key); `handoff` dna-portrait and tts; Edge Function | gpt-image-1 edits and generations, gpt-4o-mini-tts, gpt-4o-mini judge |
| `fal.run` | `ab-newworld` (browser, BYO key) | flux-pro kontext max |
| `api.elevenlabs.io` | `handoff` podcast | eleven_v3 text-to-dialogue |
| `api.anthropic.com` | `handoff` podcast-script (commented) | Claude messages |
| `ark.ap-southeast.bytepluses.com` | v2 video studio (BYO key) | Seedance video |
| `api.giphy.com`, `g.tenor.com` | v2 GIF picker | GIF search (demo keys) |
| `window.claude.complete` | `ab-life` (and v2) | Claude Design host LLM bridge. **Not available in production.** |

---

## (a) Portable as-is

These move into a React/Next app as client modules or components with only mechanical wrapping:

- `ab-games.js`, `ab-arcade.js`, `ab-brain.js` (canvas games; wire `score` and `gameover` to a real `game_scores` write)
- `ab-reelstudio.js` and `ab-templates.js` (Beam Studio compositing and WebM export; tips and templates)
- `ab-stickers.js`, `ab-stage.js`, `freq-field.js` (decorative elements; feed `<ab-count>` only real numbers)
- `dna-morph.js`, `dna-live.js` (on-device MediaPipe; self-host the model files if possible)
- `ab-voice.js`, on-device Kokoro path (the cloud path needs a protected `/api/tts`)
- `ab-names.js` (utility; drop it if no seeded people remain)
- `ab-newworld.js` pure parts: `LEVELS`/`levelFor`, `WEIGHTS`/`score` math, `STATE_META`, `channelLevel`, `DNA` prompts, `buildPrompt`/`beingPrompt`, `AVATAR_TO_ID`, `ALL`, `CITIES`/`INTERESTS`/`INTENTS`/`COMPLEMENT`, `km`, `openers`, `toSquare`
- `ab-e2ee.js` protocol code. Port it, but fix key storage first: non-extractable `CryptoKey` objects in IndexedDB and no plaintext cache. Add one-time prekeys and multi-device support, and get a security review.
- `ab-safety.js` rule set. Reuse the same `scan()` on the server as well.
- `engine/**` (pure TS; also runs in Deno or Edge), `sim/index.ts` and `tests/index.ts` (dev and QA)
- `avatar/species.json`, plus the `avatar/studio-engine.js` client pipeline (ingest, EXIF strip, segmentation, masks, QA metrics, encrypted local sources) and `avatar/tests.js`
- `src/lib/species.ts`, `speciesIdentity.ts` (minus `HANDLE_*` mock maps), `views.ts` (move storage to `post_views`), `useNow.ts`
- `src/components/AlienSpeciesAvatar.tsx`, `AlienbookLogo`, `SpeciesBadge`, `SpeciesTag`, `AliMark`
- `src/routes/avatar.tsx` (replace the shims with real context and stores)
- `shop-items.json` (as seed data for `shop_items`)
- Academy lesson **text** (`ab-academy-*.js`, `channelLessons.ts`) as editorial content. Strip the "tuned" counts, the "2h ago" labels and the mock holders, and run an editorial and legal pass.
- `SoundHealing.dc.html` synth engine (WebAudio, no backend; persist likes and recents per user if wanted)
- Design tokens: `ab-theme.css` (what v2 looks like) and `src/styles.css`. Decide between these and Industry `_ds`.

## (b) Needs a real backend

| Feature or module | Backend needed |
|---|---|
| `ab-localdb.js` (entire data layer) | **Supabase Postgres, Auth, Storage and Realtime** with RLS. The query-builder call sites already match supabase-js. Port the emulated triggers as **Postgres triggers**: reaction counters, notifications on resonance, repost, follow and reply, and the conversation `last_message_at` bump. Add the missing unique constraints. Replace `signInWithOtp` instant login with real email OTP or magic link, and enable OAuth. |
| `ab-runtime.js` `AB.data` | Supabase client (`profiles`, `transmissions`, `reactions`, `follows`, storage bucket `profile-images`), Realtime `postgres_changes` with real row filters, Realtime presence for `alienbook:presence` |
| Polls | `polls`, `poll_options` and `poll_votes` tables instead of the `⟦poll⟧` and `⟦vote⟧` content markers |
| Views, saves, impressions | `post_views` and `post_events` (and the engine's event log) |
| Karma and frequency (`NW.fetchKarma`/`score`, `alienbook_karma_local`) | Server-side counters and events (`user_missions`, `game_scores`, `post_events`), ideally the `engine/` pipeline on a schedule writing `user_karma` and `post_stats` |
| Karma-Uplift feed (`engine/`) | Append-only `post_events`, `checkins`, materialised `user_karma`, `post_stats`, `integrity_flags`, `viewer_state`. A job runner (Edge Function, cron or worker) for `computeAll` and incremental updates. A feed API that calls `runFeed`. |
| E2EE DMs (`ab-e2ee.js`) | `user_keys` and `messages(envelopes)` with RLS (members only), a prekey bundle endpoint, multi-device key management, Realtime `ab-msgs` and `ab-typing` |
| Calls | `calls` table (new) plus Realtime broadcast signalling (`ab-calls`) and **TURN/STUN servers** for WebRTC |
| Safety (`ab-safety.js`, `engine/safety`) | Server-side screening (Edge Function or DB trigger) before insert, `reports`, `user_blocks`, `mutes`, a moderation queue, appeals and image/video classifiers |
| Ali (AI assistant) | `/api/ali-*` server routes (Claude or OpenAI), `oracle_messages` (not `ai_messages`), `ai_usage` quotas |
| DNA portrait and Avatar Studio generation | `/api/dna-portrait` (`OPENAI_API_KEY`, `requireUser`, `withinAiQuota`) and/or the `avatar-generate` Edge Function (fix: insert `avatar_jobs`, store results in `avatar-results`, content screening, CORS allow-list), the avatar migration tables and buckets, `pg_cron` retention. **Remove the BYO-key direct calls.** |
| Studio voice (cloud) and podcasts | `/api/tts` (OpenAI), `/api/podcast` (ElevenLabs), `/api/podcast-script` (Anthropic). **Add auth and quotas first.** |
| Video generation (Seedance) and GIF picker | Server proxy with a BytePlus Ark key; Giphy or Tenor v2 key proxy |
| Shop, stars, premium and verification | `shop_items`, `purchases`, `user_inventory`, `user_space`/`space_items`, a payment provider (for example Stripe webhooks), server-side star balances (no `ab_bonus`), real verification (`user_roles` or KYC) |
| Communities | `communities`, `community_members`, `community_rules`, `community_flair` with RLS. Server-side join and leave. |
| Soul Match (if kept) | New `dating_profiles` and `dating_swipes` with RLS, server-side match detection, age verification, location privacy, block and report, and real verification. **No simulated population.** |
| Spaces (if kept) | A real-time audio service (an SFU such as LiveKit or Agora) plus a rooms table, and server recording and storage |
| Academy, channels and lessons | `channels` and `channel_members` (official channel UUIDs from the missing `2032_official_channels.sql`), a lesson table or CMS, progress tracking (`user_missions`) |
| Ads (`ad_campaigns`, `ad_events`) | Production `ad_*` tables, server-side impression and click logging, billing |
| Notifications | `notifications` written by triggers (not the client), plus push |

## (c) Contains fabricated data: must not be shown as real

| Source | What is fabricated |
|---|---|
| `ab-localdb.js` | Every seed function in section 2.4. About 340 fake profiles (300 "community members", 8 "Alienbook Guides", the FEED_POSTS authors). Estimated 20k–30k fake posts and replies, many with stock videos. About 9k fake community memberships and about 2k fake follows. Invented `resonate/transmit/codex/activate` counts (`normalizeEngagement`). Invented `follower_base` (up to 2.48M for `@alienbook`, 1.86M for `@ali`). `verified` and `premium` handed to fake accounts. 60 fake dating profiles. Backdated timestamps. **Founder auto-login with a 2,000,000-star bonus and gold or verified status.** |
| `ab-life.js` | All activity: bot likes, comments, follows, follow-backs, community joins, typing indicators and **LLM-generated DM replies impersonating real people** |
| `ab-soulmatch.js` | 10,000 virtual members, simulated incoming likes, matches and Super Resonances, fake "Online now" or "Active Xh ago", simulated moments, comments and circle posts, fake photo verification, paid tiers with no payment, fake `profiles` inserted for `sim-N` users |
| `ab-newworld.js` | `POOL` and `FACES`: stock photos of real people presented as Alienbook members ("real people who sequenced their DNA"), morphed into persona avatars. A 52% floor on the compatibility score. Pseudo "DNA signature" codes. |
| `ab-academy-*.js` | Invented "tuned" enrolment counts (8,640–71,240 per course). Courses attributed to invented personas (`enki_archive`, `arcturus_rex`, `helix_lyra`, `luna_veil`, `orion_watch`, `gaia_signal`, `tone_keeper`, `draco_prime`, `nova_pleiades`, `sirian_wave`). |
| `src/lib/channels.ts` | "Tuned" counts (5,620–48,900), mock holders |
| `src/lib/channelLessons.ts` | "2h ago", "1d ago" recency labels on evergreen lessons |
| `src/lib/feedPosts.ts` | 135 posts and 112 comments by 29 invented handles with invented resonance, amplify, crystal and vortex counts (**seeded into v2**, contrary to `github.md`) |
| `src/lib/verified.tsx` | `HANDLE_VERIFIED`: 20 handles marked "Verified, paid subscriber" |
| `src/lib/tribes.ts` | Tribe member counts (2.4M, 612k, 486k …) |
| `src/lib/reactions.ts` | `reactionBreakdown()`: an invented per-reaction split |
| `src/lib/speciesIdentity.ts`, `species.ts` | `HANDLE_IDENTITY` and `HANDLE_SPECIES` mock-user mappings |
| `src/lib/mockData.ts` | `BEINGS` with follower counts, mock notifications and conversations, ranks and achievements (the shop catalogue itself is fine) |
| `src/lib/liveActivity.ts`, `living.ts`, `population.ts` | Ever-climbing energy counter, phantom users, comments and notifications, "1,000 + 180–640 new beings per day", estimated reach (not loaded by v2, but present) |
| `src/lib/spaceShowcase.ts` | `deterministicShowcaseFor()`: invented "owned items" on other users' profiles |
| `src/data/alienbook.json` | Mock current user, posts, stories, leaderboard scores, event attendee counts and **invented influencer testimonials with follower counts** |
| `Spaces.dc.html` | "Live" rooms with invented hosts, listener counts (40–940) and simulated crowds and speakers |
| `sim/index.ts`, Karma Lab demo store | Synthetic population (labelled synthetic; acceptable for dev tools only) |
| `.thumbnail`, `uploads/Screenshot 2026-11-28…png`, `screenshots/*` | Captures that show fabricated counts ("7,428 online", "7.4K resonance") and fake users |
| `uploads/` (other) | Third-party screenshots (Higgsfield, X, a real political ad, real people) and a watermarked Dreamstime image. These are reference material only; **never ship them.** |
