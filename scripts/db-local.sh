#!/usr/bin/env bash
# Builds the full schema (baseline + every migration, in order) in an EMPTY LOCAL Supabase database.
#   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres scripts/db-local.sh
# The production URL inside cron job bodies is replaced, so a local database never calls production.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
case "$DB" in *@127.0.0.1:*|*@localhost:*) ;; *) echo "Refusing: only a local database (127.0.0.1 / localhost)." >&2; exit 2;; esac
run() { PGOPTIONS="-c client_min_messages=warning" psql "$DB" -X -q -v ON_ERROR_STOP=1 -o /dev/null "$@"; }

(echo "set check_function_bodies = off;"; cat supabase/baseline/prod_schema_*.sql) | run -1
run -f <(cat supabase/baseline/prod_grants_*.sql)
for f in supabase/migrations/*.sql; do
  case "$f" in *_content_seed.sql) run -f supabase/tests/fixtures/guides.sql;; esac   # its rows belong to Guide profiles that exist only in production
  sed 's#https://ubkpgylpykejjeserkev.supabase.co#http://127.0.0.1:9#g' "$f" | run -1 || { echo "FAILED: $f" >&2; exit 1; }
done
echo "schema ready"
