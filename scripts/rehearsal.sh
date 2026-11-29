#!/usr/bin/env bash
# Migration rehearsal on the ISOLATED local Supabase stack (destroys local data!).
# baseline (prod snapshot) + demo seed → checksums → forward migrations → checksums → tests
# → rollbacks (reverse) → rollback checks → forward again → tests.
set -uo pipefail
SCRATCH=${SCRATCH:?set SCRATCH to the scratch dir holding sblocal/ and seed/}
DB_PORT=${DB_PORT:-54322}
PROJECT_DIR=${PROJECT_DIR:-$SCRATCH/sblocal}
DB="postgresql://postgres:postgres@127.0.0.1:${DB_PORT}/postgres"
case "$DB" in *ubkpgylpykejjeserkev*) echo "refusing"; exit 2;; esac
P() { psql "$DB" -v ON_ERROR_STOP=1 -q "$@"; }
step() { echo; echo "== $*"; }
CHECK="select json_build_object(
  'profiles', (select count(*) from public.profiles), 'demo', (select count(*) from public.profiles where is_demo),
  'posts', (select count(*) from public.transmissions where parent_id is null), 'replies', (select count(*) from public.transmissions where parent_id is not null),
  'follows', (select count(*) from public.follows), 'reactions', (select count(*) from public.reactions),
  'content_md5', (select md5(string_agg(id::text || content || author_id::text || created_at::text || coalesce(parent_id::text,''), '|' order by id)) from public.transmissions),
  'counters_md5', (select md5(string_agg(id::text || resonate_count || '/' || activate_count || '/' || transmit_count || '/' || codex_count || '/' || dissonance_count, '|' order by id)) from public.transmissions),
  'follows_md5', (select md5(string_agg(follower_id::text || following_id::text || coalesce(created_at::text,''), '|' order by follower_id, following_id)) from public.follows),
  'profiles_md5', (select md5(string_agg(id::text || handle || display_name || coalesce(species::text,'') || coalesce(bio,'') || is_demo::text, '|' order by id)) from public.profiles))"

step "reset local database"
if [ "${SKIP_RESET:-0}" != "1" ]; then (cd "$PROJECT_DIR" && "$SCRATCH/sbcli/node_modules/.bin/supabase" db reset --no-seed >/dev/null 2>&1) || { echo "db reset failed"; exit 1; }; else echo "(fresh stack, reset skipped)"; fi
step "baseline schema (production snapshot) + grants"
( echo "set check_function_bodies = off;"; cat supabase/baseline/prod_schema_2026-11-28.sql ) | P -1 -f - 2>&1 | grep -v NOTICE | grep -i error && exit 1
P -f supabase/baseline/prod_grants_2026-11-28.sql
step "demo seed"
P -f "$SCRATCH/seed/seed_demo.sql"
BEFORE=$(psql "$DB" -At -c "$CHECK"); echo "before: $BEFORE"
step "forward migrations"
for f in supabase/migrations/*.sql; do
  s=$(date +%s%N); out=$(P -1 -f "$f" 2>&1 | grep -v NOTICE); rc=$?; e=$(( ($(date +%s%N)-s)/1000000 ))
  if echo "$out" | grep -qi error; then echo "FAIL $f"; echo "$out"; exit 1; fi; echo "ok  $f (${e} ms)"
done
AFTER=$(psql "$DB" -At -c "$CHECK"); echo "after:  $AFTER"
python3 -c "import json,sys; a=json.loads(sys.argv[1]); b=json.loads(sys.argv[2]); d={k:(a[k],b[k]) for k in a if a[k]!=b[k]}; print('DATA UNCHANGED' if not d else 'DIFF: '+json.dumps(d)); sys.exit(1 if d else 0)" "$BEFORE" "$AFTER" || exit 1
step "tests"
DATABASE_URL="$DB" node scripts/run-sql-tests.mjs || exit 1
step "rollbacks (reverse order)"
for f in $(ls -r supabase/rollback/2026*.down.sql); do
  out=$(cd . && P -f "$f" 2>&1 | grep -v NOTICE); if echo "$out" | grep -qi "error"; then echo "FAIL $f"; echo "$out"; exit 1; fi; echo "ok  $f"
done
step "rollback restored previous behaviour?"
psql "$DB" -At -c "set role anon; select count(*) as anon_visible_followers_posts from public.transmissions where visibility='followers';"
ROLLED=$(psql "$DB" -At -c "$CHECK"); python3 -c "import json,sys; a=json.loads(sys.argv[1]); b=json.loads(sys.argv[2]); print('DATA PRESERVED AFTER ROLLBACK' if all(a[k]==b[k] for k in a) else 'DIFF AFTER ROLLBACK')" "$BEFORE" "$ROLLED"
step "forward again"
for f in supabase/migrations/*.sql; do out=$(P -1 -f "$f" 2>&1 | grep -v NOTICE); if echo "$out" | grep -qi error; then echo "FAIL $f"; echo "$out"; exit 1; fi; done; echo "re-applied"
DATABASE_URL="$DB" node scripts/run-sql-tests.mjs || exit 1
echo; echo "REHEARSAL PASSED"
