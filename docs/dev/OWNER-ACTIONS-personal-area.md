# Owner actions — Profile & personal area

Settings that live in the Supabase project (dashboard / `config.toml`), not in migrations. Apply them on every
hosted project (staging, then production) when this workstream ships. None of them changes data.

## 1. Re-authentication for password changes (QA-08)
The app already asks for the current password before a new password or a new email is accepted
(`src/features/settings/reauth.ts`, checked on a separate non-persisted client). That protects an unlocked,
unattended session in the app. The server-side guarantee is GoTrue's **secure password change**:

- Dashboard: **Authentication → Providers → Email → "Secure password change"** → on.
  (`config.toml`: `[auth.email] secure_password_change = true`.)
- Effect: a password change from a session older than 24 h needs a one-time code sent to the account email.
  `/settings/account` handles it: on the "reauthentication needed" error it calls `auth.reauthenticate()`,
  shows a "Code from the email we just sent" field and retries with the nonce.
- Requires working auth email (SMTP) — see the deployment doc. Until SMTP is configured, leave it off; the
  current-password check in the app still applies.

## 2. Email changes
- Keep **"Secure email change"** on (`[auth.email] double_confirm_changes = true`, the default): both the old
  and the new address must confirm. The screen explains this after the request.

## 3. Two-factor authentication
- **Authentication → Multi-Factor → TOTP**: enrol and verify enabled (local `config.toml` has both on).
- Removing a verified factor needs an aal2 session; the screen also asks for the account password first.

## 4. Sessions
- "Sign out other sessions" / "Sign out everywhere" revoke refresh tokens. Devices keep their current access
  token until it expires: **JWT expiry** (Authentication → Sessions / `jwt_expiry`) is 3600 s; lower it if
  faster lock-out is wanted.

## 5. Installable web app
- Nothing to configure. `src/app/manifest.ts` + icons in `public/icons/`. There is deliberately no service
  worker, so no signed-in content is cached on shared devices.
