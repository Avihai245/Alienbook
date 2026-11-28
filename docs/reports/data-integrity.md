# Data integrity report

## Production baseline (read-only checks; production was not modified during development)
| Metric | Session start (2026-11-28 ~20:35 UTC) | Re-check 2026-11-28 22:18 UTC |
|---|---|---|
| Demo profiles | 62 | 62 |
| Real profiles | 5 | 5 |
| auth.users | 67 | 67 |
| Posts (parent_id null) | 1,048 | 1,048 |
| Comments (parent_id not null) | 1,165 | 1,165 |
| Follows | 848 | 848 |
| Reactions | 9 | 9 |
| Notifications | 12 | 12 |
| Messages (E2EE) / user keys | 3 / 30 | 3 / 30 |
| Communities / members | 12 / 56 | 12 / 56 |
| Content checksum (md5 of id+content+author+created_at+parent) | — | `d545811b2c26c5e9efde4a9a734f0236` |
| Latest transmission | 2026-11-28 13:56 UTC | 2026-11-28 13:56 UTC (daily automation runs ≈14:30 UTC with back-dated rows) |

Pre-release data facts verified on production: 0 legacy `⟦poll⟧`/`⟦vote⟧` rows, 0 non-conforming handles, 0 case-insensitive handle duplicates, 0 self-follows, 0 duplicate reactions, 1 followers-only post. Legacy notification types `follow` / `resonate` are mapped by the new UI.

## Migration impact (rehearsal on a copy of the production schema + all demo content)
See `docs/reports/migration-rehearsal.md` — row counts and checksums of content, counters, follows and profiles are compared before and after applying every migration, after rolling everything back, and after re-applying.

## Post-deploy verification query (run after each deployment step)
```sql
select (select count(*) from profiles where is_demo) demo, (select count(*) from profiles where not is_demo) real,
       (select count(*) from transmissions where parent_id is null) posts, (select count(*) from transmissions where parent_id is not null) comments,
       (select count(*) from follows) follows, (select count(*) from reactions) reactions,
       (select md5(string_agg(id::text || content || author_id::text || created_at::text || coalesce(parent_id::text,''), '|' order by id))
          from transmissions where inserted_at < '<deploy time>') content_md5_before_deploy;
```
Counts may only grow by the automation's daily rows; the checksum over rows inserted before the deploy must equal the pre-deploy value.
