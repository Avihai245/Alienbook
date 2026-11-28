# Alienbook

The social network for every being — production build of the Alienbook v2 design.

- **App:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS v4 (design tokens from the handoff)
- **Data & auth:** Supabase (Postgres + RLS, Auth, Realtime, Storage, Edge Functions)
- **Hosting:** AWS Amplify Hosting (SSR)

See `docs/` for architecture, database, security, deployment and QA reports.

## Local development

```bash
npm ci
cp .env.example .env.local   # point at a local Supabase stack (supabase start) or a staging project
npm run dev
```
