#!/usr/bin/env bash
# Runs in the Amplify build (amplify.yml, preBuild) before anything is compiled.
# Fails the build loudly when the public configuration is missing or wrong, instead of shipping a site that only breaks
# in the browser. It also refuses a secret key pasted by mistake: only the publishable/anon key may reach the bundle.
# Prints variable NAMES and verdicts only, never values.
set -euo pipefail
fail() { echo "amplify-check-env: $*" >&2; exit 1; }

url="${NEXT_PUBLIC_SUPABASE_URL:-}"
key="${NEXT_PUBLIC_SUPABASE_ANON_KEY:-}"
site="${NEXT_PUBLIC_SITE_URL:-}"

[ -n "$url" ]  || fail "NEXT_PUBLIC_SUPABASE_URL is not set (Amplify → App settings → Environment variables)."
[ -n "$key" ]  || fail "NEXT_PUBLIC_SUPABASE_ANON_KEY is not set (use the project's publishable / anon key)."
[ -n "$site" ] || fail "NEXT_PUBLIC_SITE_URL is not set (the site's https origin, e.g. https://alienbook.example)."

local_ok=0
case "$url" in http://127.0.0.1:*|http://localhost:*) local_ok=1 ;; esac
if [ "$local_ok" = 0 ]; then
  [[ "$url" =~ ^https://[a-z0-9-]+(\.[a-z0-9-]+)+/?$ ]] || fail "NEXT_PUBLIC_SUPABASE_URL must be an https origin such as https://<project-ref>.supabase.co (no path)."
  [[ "$site" =~ ^https:// ]] || fail "NEXT_PUBLIC_SITE_URL must start with https://"
fi

# Secret keys must never be public.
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

# No secret-looking variables should be configured for the web build at all.
for n in SUPABASE_SERVICE_ROLE_KEY SUPABASE_SECRET_KEY SERVICE_ROLE_KEY; do
  [ -z "${!n:-}" ] || fail "$n is set in the Amplify environment. Remove it: the web app never needs it."
done
echo "amplify-check-env: public configuration OK (Supabase URL, publishable key, site URL)."
