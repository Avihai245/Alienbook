# Species, portraits, translation — December 2026 upgrade

## What changed
| Area | Change |
|---|---|
| Species | One canonical list of 29 lineages in 9 families (`src/features/species/species.ts`). DB enum extended (`20261206153438`). `SpeciesPicker` used in onboarding and Edit Profile. |
| Photo → species | `species-portrait` Edge Function (OpenAI GPT Image edits). The person becomes a full character of the being, in that being's clothes, place and light (`worlds.ts`), and is not meant to be recognisable. Photo never stored; result in `profile-images/<uid>/portrait-<job>.jpg` (1024x1536), the profile picture is the head cut from it. Jobs, cap and kill switch in `20261206153503`. |
| Onboarding | Lineage → Aura → Portrait → Identity → Tune in. |
| Explore | "The Gathering": real profiles drifting across a stage (demo beings labelled). |
| Demo portraits | `demo-portraits` Edge Function + Admin → Automation button: invented-face portraits for demo beings without a picture. |
| Academy | All 57 lessons rewritten as full lessons (~20k words) with sections, practice and a question; ids unchanged. |
| Navigation | Mobile bar Home · Explore · Create · Messages · Me with labels; grouped drawer; rail reordered (Academy, My Species). |
| Translate | `translate` Edge Function + "Translate" under posts in another script; cached per post/language/text (`20261206153506`). |
| CI | GitHub Actions: typecheck, lint, unit tests, build, and signed-out screenshots at 390/1440 px with layout checks. |

## Go-live checklist (owner)
1. ✅ Applied to production on 6 Dec 2026: migrations `20261206153438`, `20261206153503`, `20261206153506` (all additive; rollbacks in `supabase/rollback/`).
2. Supabase → Edge Functions → Secrets: `OPENAI_API_KEY` (required), optionally `OPENAI_IMAGE_MODEL` (default `gpt-image-2.5-sunburst`), `OPENAI_TEXT_MODEL` (default `gpt-6-luna`), and `ALLOWED_ORIGINS` (the site origin).
3. Deploy functions: `species-portrait`, `demo-portraits`, `translate`.
4. Flip `features.portraits` and `features.translate` to `true` (Admin → Settings).
5. Admin → Automation → "Generate demo portraits" (≈64 images; roughly $0.05–0.20 each depending on model/quality).
6. Supabase Auth: turn on leaked-password protection (security advisor warning).

## Costs and limits
- Portraits: 3 per being per 24 h (`limits.portraits_per_day`), failed jobs don't count.
- Translations: 200 per being per day (`limits.translations_per_day`), cached so repeated reads are free.
