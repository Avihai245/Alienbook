#!/usr/bin/env bash
# Runs pgbench scenarios inside the local Supabase Postgres container (isolated stack only).
set -euo pipefail
USERS=${USERS:-100000}; CLIENTS=${CLIENTS:-40}; SECONDS_EACH=${SECONDS_EACH:-30}
C=${DB_CONTAINER:-supabase_db_sblocal}
docker exec $C rm -rf /tmp/perf && docker cp "$(dirname "$0")" $C:/tmp/perf >/dev/null   # fresh copy (cp into an existing dir nests it)
# Pre-computed targets so react/thread scenarios measure only the RPC (not a target-picking query).
docker exec -e PGPASSWORD=postgres $C psql -h 127.0.0.1 -U postgres -d postgres -q -c "
  drop table if exists public.perf_targets; drop table if exists public.perf_thread_targets;
  create table public.perf_targets as select row_number() over (order by x.created_at desc) as k, x.id from (
    select t.id, t.created_at from public.transmissions t where t.parent_id is null and t.visibility = 'public'
       and t.moderation_state = 'visible' and t.author_id in (select id from public.perf_users) order by t.created_at desc limit 2000) x;
  create table public.perf_thread_targets as select row_number() over (order by x.created_at desc) as k, x.id from (
    select t.id, t.created_at from public.transmissions t where t.parent_id is null and t.visibility = 'public'
       and t.moderation_state = 'visible' and t.reply_count > 0 order by t.created_at desc limit 500) x;
  create index on public.perf_targets (k); create index on public.perf_thread_targets (k); analyze public.perf_targets; analyze public.perf_thread_targets;"
for s in ${SCENARIOS:-latest best following profile thread search react post}; do
  out=$(docker exec -e PGPASSWORD=postgres $C pgbench -h 127.0.0.1 -U postgres -d postgres -n -c "$CLIENTS" -j 4 -T "$SECONDS_EACH" -D users="$USERS" -f /tmp/perf/bench_$s.sql 2>&1 | grep -E "^tps|latency average|latency stddev|failed|aborted|ERROR" | head -6 | tr '\n' ' ' || true)
  echo "$s: $out"
done
