#!/usr/bin/env bash
# Runs in the Amplify build (amplify.yml, preBuild) before anything is compiled.
# Resolves the public configuration the way Next.js does for a production build — process environment (the Amplify
# console), then .env.production.local, then .env.production (the committed public defaults) — and fails the build
# loudly when it is missing or wrong, instead of shipping a site that only breaks in the browser. It also refuses a
# secret key pasted by mistake anywhere: only the publishable / anon key may reach the bundle.
# Prints variable NAMES and verdicts only, never values.
set -euo pipefail
fail() { echo "amplify-check-env: $*" >&2; exit 1; }

from_file() { # $1 = name, $2 = file → value of the last assignment in that file (empty if none)
  [ -f "$2" ] || return 0
  grep -E "^$1=" "$2" | tail -n 1 | cut -d= -f2- | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}
val() { # Next.js precedence: environment > .env.production.local > .env.production
  local v="${!1:-}"
  [ -n "$v" ] || v="$(from_file "$1" .env.production.local)"
  [ -n "$v" ] || v="$(from_file "$1" .env.production)"
  printf '%s' "$v"
}
src() { if [ -n "${!1:-}" ]; then echo "Amplify console"; elif [ -n "$(from_file "$1" .env.production.local)" ]; then echo ".env.production.local"; else echo ".env.production"; fi; }

url="$(val NEXT_PUBLIC_SUPABASE_URL)"
key="$(val NEXT_PUBLIC_SUPABASE_ANON_KEY)"
site="$(val NEXT_PUBLIC_SITE_URL)"

[ -n "$url" ]  || fail "NEXT_PUBLIC_SUPABASE_URL is not set (Amplify → App settings → Environment variables, or .env.production)."
[ -n "$key" ]  || fail "NEXT_PUBLIC_SUPABASE_ANON_KEY is not set (use the project's publishable / anon key)."
[ -n "$site" ] || fail "NEXT_PUBLIC_SITE_URL is not set (the site's https origin; on Amplify it defaults to the branch domain)."

local_ok=0
case "$url" in http://127.0.0.1:*|http://localhost:*) local_ok=1 ;; esac
if [ "$local_ok" = 0 ]; then
  [[ "$url" =~ ^https://[a-z0-9-]+(\.[a-z0-9-]+)+/?$ ]] || fail "NEXT_PUBLIC_SUPABASE_URL must be an https origin such as https://<project-ref>.supabase.co (no path)."
  [[ "$site" =~ ^https:// ]] || fail "NEXT_PUBLIC_SITE_URL must start with https://"
fi

# The key that will be used must be public.
case "$key" in sb_secret_*) fail "NEXT_PUBLIC_SUPABASE_ANON_KEY holds a SECRET key (sb_secret_…). Use the publishable key (sb_publishable_…) and rotate the secret key." ;; esac
if [[ "$key" =~ ^[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+$ ]]; then
  payload="${BASH_REMATCH[1]}"
  pad=$(( (4 - ${#payload} % 4) % 4 )); payload="$payload$(printf '%*s' "$pad" '' | tr ' ' '=')"
  role=$(printf '%s' "$payload" | tr '_-' '/+' | base64 -d 2>/dev/null | grep -o '"role" *: *"[a-z_]*"' | sed 's/.*"\([a-z_]*\)"$/\1/' || true)
  [ "$role" = "service_role" ] && fail "NEXT_PUBLIC_SUPABASE_ANON_KEY is a service_role key. Use the anon/publishable key and rotate the service_role key."
  [ -z "$role" ] || [ "$role" = "anon" ] || fail "NEXT_PUBLIC_SUPABASE_ANON_KEY has role '$role'; expected 'anon'."
elif [[ ! "$key" =~ ^sb_publishable_ ]]; then
  fail "NEXT_PUBLIC_SUPABASE_ANON_KEY is neither a publishable key (sb_publishable_…) nor an anon JWT."
fi

# No secret may sit in the build environment or in any env file of the build.
for n in SUPABASE_SERVICE_ROLE_KEY SUPABASE_SECRET_KEY SERVICE_ROLE_KEY; do
  [ -z "${!n:-}" ] || fail "$n is set in the Amplify environment. Remove it: the web app never needs it."
done
jwt_role() { # role claim of a JWT-looking value (empty if it is not one)
  [[ "$1" =~ ^[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+$ ]] || return 0
  local p="${BASH_REMATCH[1]}"; local pad=$(( (4 - ${#p} % 4) % 4 )); p="$p$(printf '%*s' "$pad" '' | tr ' ' '=')"
  printf '%s' "$p" | tr '_-' '/+' | base64 -d 2>/dev/null | grep -o '"role" *: *"[a-z_]*"' | sed 's/.*"\([a-z_]*\)"$/\1/' || true
}
for f in .env .env.production .env.production.local .env.local; do
  [ -f "$f" ] || continue
  while IFS= read -r line; do                     # assignments only; comments may mention the words
    case "$line" in ''|'#'*) continue ;; esac
    name="${line%%=*}"; value="${line#*=}"
    if [[ "$name" =~ SERVICE_ROLE|SECRET ]] || [[ "$value" == *sb_secret_* ]] || [ "$(jwt_role "$value")" = "service_role" ]; then
      fail "$f contains a secret ($name). Remove it from the file (and rotate the key)."
    fi
  done < "$f"
done
echo "amplify-check-env: OK — Supabase URL from $(src NEXT_PUBLIC_SUPABASE_URL), key from $(src NEXT_PUBLIC_SUPABASE_ANON_KEY) ($( [[ "$key" == sb_publishable_* ]] && echo publishable || echo anon JWT )), site URL from $(src NEXT_PUBLIC_SITE_URL)."
