#!/usr/bin/env bash
# Simulates the AWS Amplify build of this repository as closely as possible without AWS:
# clean clone of the committed tree → the exact commands of amplify.yml (preBuild + build) → artifact checks →
# `next start` of the artifact → HTTP smoke test (routes, security headers, private no-store, /admin gate, SSR HTML).
# LOCAL ONLY: builds against the local Supabase stack (http://127.0.0.1:54321) on port 3100.
#   bash scripts/qa/amplify-sim.sh [workdir]
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
WORK=${1:-$(mktemp -d)}; PORT=${PORT:-3100}
# SIM_NO_CONSOLE=1 simulates an Amplify app whose console has no environment variables: the build must still pass with
# the committed public defaults (.env.production) and the branch domain, and is checked at artifact level only (the
# HTTP smoke test is skipped because that bundle talks to the real project).
if [ "${SIM_NO_CONSOLE:-0}" = 1 ]; then
  unset NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY NEXT_PUBLIC_SITE_URL
  export AWS_APP_ID=dsimulated0001 AWS_BRANCH=main
else
  export NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL:-http://127.0.0.1:54321}
  export NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_ANON_KEY:-$(grep '^NEXT_PUBLIC_SUPABASE_ANON_KEY=' "$ROOT/.env.local" | cut -d= -f2)}
  export NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL:-http://localhost:$PORT}
  case "$NEXT_PUBLIC_SUPABASE_URL" in http://127.0.0.1:*|http://localhost:*) ;; *) echo "refusing: local stack only"; exit 2;; esac
fi
FAILS=0; ok() { echo "PASS  $*"; }; bad() { echo "FAIL  $*"; FAILS=$((FAILS+1)); }

echo "== clean clone of $(git -C "$ROOT" rev-parse --short HEAD) into $WORK/app"
rm -rf "$WORK/app"; git clone -q --no-hardlinks "$ROOT" "$WORK/app" || exit 1
cd "$WORK/app"
# SIM_ENV_PRODUCTION=<file>: use this .env.production (e.g. one not committed yet) instead of the committed one.
if [ -n "${SIM_ENV_PRODUCTION:-}" ]; then cp "$SIM_ENV_PRODUCTION" .env.production && echo "   (using .env.production from $SIM_ENV_PRODUCTION)"; fi
[ -f .env.local ] && { bad ".env.local is committed"; } || ok "no .env.local in the clone (Amplify gets env vars from the console)"

echo "== amplify.yml commands"
python3 - > "$WORK/cmds.txt" <<'PY'
import yaml
y = yaml.safe_load(open("amplify.yml"))
f = y["frontend"]
for ph in ("preBuild", "build"):
    for c in f["phases"][ph]["commands"]:
        print(ph + "\t" + c)
print("artifacts\t" + f["artifacts"]["baseDirectory"])
PY
BASE=$(grep '^artifacts' "$WORK/cmds.txt" | cut -f2)
while IFS=$'\t' read -r phase cmd; do
  [ "$phase" = artifacts ] && continue
  run="$cmd"
  if [[ "$cmd" == nvm* ]] && ! command -v nvm >/dev/null 2>&1; then
    want=$(echo "$cmd" | grep -o 'nvm use [0-9]*' | awk '{print $3}')
    run="node -v | grep -q '^v$want\.'"; echo "-- ($phase) $cmd   [no nvm here: asserting node $want]"
  else echo "-- ($phase) $cmd"; fi
  t0=$(date +%s)
  if bash -c "$run" > "$WORK/step.log" 2>&1; then ok "$phase: $cmd ($(( $(date +%s) - t0 ))s)"; else bad "$phase: $cmd"; tail -20 "$WORK/step.log"; exit 1; fi
done < "$WORK/cmds.txt"
if [ -f .env.production ]; then
  grep -q '^NEXT_PUBLIC_SUPABASE_URL=' .env.production && ok ".env.production holds the public defaults" || bad ".env.production missing NEXT_PUBLIC_SUPABASE_URL"
else
  echo "NOTE  no .env.production in the tree: the build relies on console values (the public defaults are committed once production is upgraded)"
fi
grep -vE '^\s*(#|$)' .env.production .env.production.local 2>/dev/null | grep -qvE ':NEXT_PUBLIC_' && bad "env files contain non-public variables" || ok "env files contain only NEXT_PUBLIC_* variables"
grep -q '^NEXT_PUBLIC_SITE_URL=' .env.production.local && ok "site URL resolved for the build ($(grep '^NEXT_PUBLIC_SITE_URL=' .env.production.local | cut -d= -f2))" || bad "no site URL resolved"

echo "== artifact ($BASE)"
[ -f "$BASE/BUILD_ID" ] && ok "artifact $BASE/BUILD_ID exists" || bad "no BUILD_ID in $BASE"
total=$(du -sm "$BASE" | cut -f1); nocache=$(du -sm --exclude=cache "$BASE" | cut -f1); nm=$(du -sm node_modules | cut -f1)
echo "   $BASE total ${total} MB, without cache ${nocache} MB; node_modules ${nm} MB"
[ "$nocache" -lt 220 ] && ok "compute artifact without cache < 220 MB (Amplify limit)" || bad "artifact too large: ${nocache} MB"
if grep -rlE 'service_role|sb_secret_|SUPABASE_SERVICE_ROLE' "$BASE/static" >/dev/null 2>&1; then bad "secret-looking string in client bundle"; else ok "no service_role / secret key strings in the client bundle"; fi
[ -f "$BASE/server/middleware.js" ] || ls "$BASE/server/" | grep -q middleware && ok "middleware compiled (admin gate)" || bad "middleware missing"

if [ "${SIM_NO_CONSOLE:-0}" = 1 ]; then
  grep -rlq "ubkpgylpykejjeserkev.supabase.co" "$BASE/static" && ok "client bundle uses the production Supabase URL from .env.production" || bad "production URL not in the bundle"
  grep -rlq "sb_publishable_" "$BASE/static" && ok "client bundle uses the publishable key" || bad "publishable key not in the bundle"
  grep -rlq "127.0.0.1:54321" "$BASE/static" && bad "local stack address leaked into the bundle" || ok "no local stack address in the bundle"
  echo; echo "amplify-sim (no console config): $FAILS failure(s)"; exit $(( FAILS > 0 ))
fi
echo "== next start on :$PORT"
if fuser "$PORT/tcp" >/dev/null 2>&1; then bad "port $PORT is already in use (stop the old server first)"; exit 1; fi
(npx next start -p "$PORT" > "$WORK/start.log" 2>&1 &) ; for i in $(seq 1 60); do curl -s -o /dev/null "http://localhost:$PORT/legal/terms" && break; sleep 1; done
H() { curl -s -o /dev/null -D - "http://localhost:$PORT$1" | tr -d '\r'; }
body() { curl -s "http://localhost:$PORT$1"; }   # read fully: with pipefail, `curl | grep -q` fails when grep exits early (SIGPIPE)
code() { curl -s -o /dev/null -w '%{http_code}' "http://localhost:$PORT$1"; }
for r in / /feed /explore /communities /channels /auth /auth/reset /onboarding /support /legal/terms /legal/privacy /business /settings /messages /notifications /bookmarks /insights /more /shop /calls /spaces /robots.txt /sitemap.xml /manifest.webmanifest /llms.txt; do
  c=$(code "$r"); [ "$c" = 200 ] && ok "GET $r → 200" || bad "GET $r → $c"
done
handle=$(PGPASSWORD=postgres psql -h 127.0.0.1 -p 54322 -U postgres -Atc "select handle from profiles where is_demo order by followers_count desc limit 1" 2>/dev/null)
post=$(PGPASSWORD=postgres psql -h 127.0.0.1 -p 54322 -U postgres -Atc "select id from transmissions t where visibility='public' and parent_id is null and deleted_at is null and author_id is not null and moderation_state is distinct from 'removed' and exists (select 1 from profiles p where p.id = t.author_id and not p.is_protected and p.account_status = 'active') order by created_at desc limit 1" 2>/dev/null)
[ -n "$handle" ] && { c=$(code "/profile/$handle"); [ "$c" = 200 ] && ok "GET /profile/<demo> → 200" || bad "profile → $c"; grep -q "@$handle" <<<"$(body "/profile/$handle")" && ok "profile is server-rendered (handle in HTML without JS)" || bad "profile HTML lacks the handle"; }
[ -n "$post" ] && { c=$(code "/post/$post"); [ "$c" = 200 ] && ok "GET /post/<id> → 200" || bad "post → $c"; grep -q 'application/ld+json' <<<"$(body "/post/$post")" && ok "post page has JSON-LD (SSR)" || bad "post page lacks JSON-LD"; }
for r in /admin /admin/users /this-route-does-not-exist; do c=$(code "$r"); [ "$c" = 404 ] && ok "GET $r → 404" || bad "GET $r → $c"; done
c=$(curl -s -o /dev/null -w '%{http_code}' -b "ab_staff=aaaaaaaaaaaa.bbbbbbbbbbbb.cccccccccccc" "http://localhost:$PORT/admin"); [ "$c" = 404 ] && ok "forged staff pass → 404" || bad "forged pass → $c"
h=$(H /feed)
for k in "content-security-policy" "strict-transport-security" "x-content-type-options: nosniff" "x-frame-options: DENY" "referrer-policy" "permissions-policy" "cross-origin-opener-policy"; do echo "$h" | grep -qi "^$k" && ok "header $k" || bad "missing header $k"; done
echo "$h" | grep -i '^content-security-policy' | grep -q "connect-src 'self' $NEXT_PUBLIC_SUPABASE_URL" && ok "CSP connect-src includes the Supabase origin" || bad "CSP connect-src lacks the Supabase origin"
echo "$h" | grep -i '^content-security-policy' | grep -q "unsafe-eval" && bad "CSP allows unsafe-eval in production" || ok "CSP has no unsafe-eval in production"
echo "$h" | grep -qi '^x-powered-by' && bad "x-powered-by exposed" || ok "no x-powered-by"
for r in /messages /settings /notifications /bookmarks /admin; do hh=$(H $r); echo "$hh" | grep -qi '^cache-control: private, no-store' && echo "$hh" | grep -qi '^x-robots-tag: noindex' && ok "$r is private, no-store, noindex" || bad "$r lacks private/no-store/noindex"; done
grep -q "Disallow: /admin" <<<"$(body "/robots.txt")" && ok "robots.txt disallows /admin" || bad "robots.txt does not disallow /admin"
grep -q "<loc>$NEXT_PUBLIC_SITE_URL" <<<"$(body "/sitemap.xml")" && ok "sitemap uses NEXT_PUBLIC_SITE_URL" || bad "sitemap does not use the site URL"
grep -qiE "error|unhandled" "$WORK/start.log" && { bad "server log has errors"; grep -iE "error|unhandled" "$WORK/start.log" | head -5; } || ok "server log clean"
[ "${KEEP:-0}" = 1 ] && echo "server left running on :$PORT (KEEP=1)" || fuser -k "$PORT/tcp" >/dev/null 2>&1 || true
echo; echo "amplify-sim: $FAILS failure(s)"; exit $(( FAILS > 0 ))
