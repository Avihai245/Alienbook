#!/usr/bin/env bash
# 1k -> 10k -> 100k on ONE isolated local stack (never production). Each step grows the same dataset.
set -euo pipefail
cd "$(dirname "$0")/../.."
PORT=${DB_PORT:-55322}; export DB_CONTAINER=${DB_CONTAINER:-supabase_db_sbrehearsal}
P() { PGPASSWORD=postgres psql -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
if [ "$PORT" = "54322" ] && [ -z "${ALLOW_MAIN_STACK:-}" ]; then echo "refusing: 54322 is the main dev stack; use the isolated rehearsal stack" >&2; exit 1; fi
# Synthetic load writes far more per being than real users: lift the write rate limits for the run only.
P -q -c "update public.app_settings set value = '1000000'::jsonb where key in ('limits.posts_per_hour','limits.replies_per_hour','limits.reactions_per_hour')"
trap 'P -q -c "update public.app_settings set value = case key when '"'"'limits.posts_per_hour'"'"' then '"'"'30'"'"' when '"'"'limits.replies_per_hour'"'"' then '"'"'120'"'"' else '"'"'600'"'"' end::jsonb where key in ('"'"'limits.posts_per_hour'"'"','"'"'limits.replies_per_hour'"'"','"'"'limits.reactions_per_hour'"'"')"' EXIT
prev=${START_PREV:-0}
for users in ${SCALES:-1000 10000 100000}; do
  if [ "$users" -gt "$prev" ]; then
    echo "== seed users=$users (prev=$prev)"; s=$(date +%s)
    P -q -v users="$users" -v prev="$prev" -f scripts/perf/seed_scale.sql 2>&1 | grep -E "^ *[0-9]+ \|" || true
    echo "seed seconds: $(( $(date +%s) - s ))"
  fi
  P -Atc "select 'dataset: profiles=' || (select count(*) from public.profiles) || ' transmissions=' || (select count(*) from public.transmissions) || ' follows=' || (select count(*) from public.follows) || ' reactions=' || (select count(*) from public.reactions)"
  echo "== bench users=$users clients=${CLIENTS:-20} seconds=${SECONDS_EACH:-20} loadavg_before=$(cut -d' ' -f1-3 /proc/loadavg)"
  echo "-- single client (latency of one request)"
  USERS=$users CLIENTS=1 SECONDS_EACH=${SINGLE_SECONDS:-8} bash scripts/perf/run_bench.sh
  echo "-- ${CLIENTS:-20} concurrent clients (throughput)"
  USERS=$users CLIENTS=${CLIENTS:-20} SECONDS_EACH=${SECONDS_EACH:-20} bash scripts/perf/run_bench.sh
  echo "loadavg_after=$(cut -d' ' -f1-3 /proc/loadavg)"
  prev=$users
done
