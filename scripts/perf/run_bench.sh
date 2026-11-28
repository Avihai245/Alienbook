#!/usr/bin/env bash
# Runs pgbench scenarios inside the local Supabase Postgres container (isolated stack only).
set -euo pipefail
USERS=${USERS:-100000}; CLIENTS=${CLIENTS:-40}; SECONDS_EACH=${SECONDS_EACH:-30}
C=${DB_CONTAINER:-supabase_db_sblocal}
docker exec $C rm -rf /tmp/perf && docker cp "$(dirname "$0")" $C:/tmp/perf >/dev/null   # fresh copy (cp into an existing dir nests it)
for s in latest best following profile thread search react post; do
  out=$(docker exec -e PGPASSWORD=postgres $C pgbench -h 127.0.0.1 -U postgres -d postgres -n -c "$CLIENTS" -j 4 -T "$SECONDS_EACH" -D users="$USERS" -f /tmp/perf/bench_$s.sql 2>&1 | grep -E "^tps|latency average|latency stddev|failed|aborted|ERROR" | head -6 | tr '\n' ' ' || true)
  echo "$s: $out"
done
