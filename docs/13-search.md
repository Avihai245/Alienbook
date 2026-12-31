# 13. Search

How people who search for aliens, UFOs, space and the ancient world find Alienbook.

- **Sitemaps:** `/sitemap.xml` lists every public page worth finding. `/news-sitemap.xml` lists Wire stories from the last two days (Google News format). `/feed.xml` is the RSS feed. All three are built from live data.
- **Answers:** `src/features/answers/answers.ts`. One page per question people really ask, each checked against its sources on the date shown. Update the answer and `checked` together. Do not add pages that only repeat a keyword: Google treats that as spam.
- **Countries and the Open Record:** `src/features/atlas/country.ts`, built from the tracker and the timeline. `/open-record` offers the data as CSV and JSON, and a card (`/embed/today`) other sites can show. Only `/embed` may be framed (`next.config.ts`).
- **First view:** screens that load their data in the browser get a server-rendered first view (`src/features/seo/first.tsx`) with the same words, so they are not empty to a search engine. It reads as a signed-out visitor.
- **Thin pages:** short posts and empty profiles carry `noindex` (`src/features/seo/quality.ts`). They still open and share as before.
- **IndexNow:** `.github/workflows/indexnow.yml` tells Bing and others about new stories every six hours. Google does not use it.
- **Search Console:** needs the owner's Google account. Submit both sitemaps there.
