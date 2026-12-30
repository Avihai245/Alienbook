# Ali, the AI agent

| Part | Where |
|---|---|
| Agent, tools, pictures, voice, public answers | `supabase/functions/ali` (`index.ts`, `tools.ts`, `prompt.ts`, `lib.ts`) |
| Chat screen, voice mode, action buttons, limit card | `src/features/extras/ali` |
| What Ali knows about the site itself | `src/features/extras/ali/site-index.ts`, served at `/ali-index.json` |
| Memberships, quotas, rich answers, @ali queue | `supabase/migrations/20261230120000_ali_agent.sql` (tests: `supabase/tests/ali_agent.test.sql`) |

**Rules that must stay true**
- Ali reads with the member's own token, so row security decides what it sees. It has no tool that reads private messages.
- Ali never changes an account. It offers an action, and the browser runs it when the member presses the button.
- Photos and voice recordings are sent to OpenAI for the answer and are not stored by Alienbook. Pictures Ali makes are stored in `post-media/<uid>/ali-*.jpg`.

**Requests.** Every message, picture request, voice turn or public @ali counts as one; pressing an action does not. A failed answer is given back. The numbers live in `app_settings` (`limits.ali_per_day`, `limits.ali_images_per_day`, and the same with `_plus`, `_premium`, `_authority`) and the tier in `public.memberships`, written only by the server.

**Deploy order:** 1. the migration, 2. the function `ali` with JWT verification **off** (the database calls it for @ali; members' tokens are checked inside), 3. the site, 4. `studio` and `cosmos-ingest` (they must not post as Ali).

**Secrets:** `OPENAI_API_KEY` (required), `ELEVENLABS_API_KEY` (without it the browser's own voice reads). Optional: `OPENAI_ALI_MODEL`, `OPENAI_ALI_PUBLIC_MODEL`, `OPENAI_IMAGE_MODEL`, `OPENAI_TRANSCRIBE_MODEL`, `ELEVENLABS_ALI_MODEL`, `ELEVENLABS_ALI_VOICE_ID`.

**Switches:** `features.ali` turns everything off, `features.ali_mentions` only the public answers.
