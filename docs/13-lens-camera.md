# The lens camera, stories and reels

`/lens` is the camera; `/lens/<id>` opens it with a lens on (this is the link people send each other, with its own share card).
It takes photos and videos (up to 60 s, 720×1280) and posts them as a story, a reel or a feed post, or hands the file to other apps.

| Part | Where |
|---|---|
| The lenses: names, colours, hashtags | `src/features/lens/lenses.ts` |
| Live engine (WebGL2) and its shaders | `src/features/lens/engine.ts`, `shaders.ts` |
| Face tracking and person cut-out | `src/features/lens/tracker.ts` |
| Camera and review screens | `src/features/lens/LensCamera.tsx` |
| "Try it" under stories, reels and posts | `src/features/lens/TryLens.tsx` |

- **Privacy.** Everything runs on the device. The camera picture is never uploaded; only a photo or video the person chooses to share is.
  The tracking library tries to send usage statistics to Google; our Content-Security-Policy blocks it. Keep it that way.
- **Files.** `scripts/vision-assets.mjs` copies the MediaPipe runtime (Apache-2.0) into `public/vision/<version>/` before every build. The two
  models in `public/vision/` are committed. When updating `@mediapipe/tasks-vision`, change `VERSION` in `tracker.ts` too (a unit test checks).
  A first visit downloads about 8 MB, only when a lens is used.
- **How a lens spreads.** A post made with a lens ends with its hashtag (`#ReptilianLens`). There is no extra column: the hashtag is what shows the "Try it" button.
- **Adding a lens.** Add an entry to `LENSES` (a `look` repaints the face, a `scene` changes the world around it) and a card
  `public/lenses/<id>-card.jpg` (1200×630).
- **Slow phones.** The engine follows the face less often and then lowers the picture size; never during a recording.
- **Words.** People see "Story" and "Reel". In code and in the database they are still `burst` and `beam`.
