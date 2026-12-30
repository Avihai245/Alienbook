// Google sign-in straight from our own domain. Supabase's hosted redirect makes Google's account chooser say
// "continue to <project>.supabase.co"; sending people to Google with a return address on this site makes it say
// "alienbook.io". Google returns a signed ID token in the URL fragment and Supabase verifies it (signInWithIdToken).
const KEY = "alienbook_google_signin";
const MAX_AGE_MS = 15 * 60 * 1000;
/** Hosts whose /auth/google address is registered on the Google OAuth client. Others use Supabase's redirect. */
const HOSTS = ["alienbook.io", "www.alienbook.io"];

export type PendingGoogle = { state: string; nonce: string; next: string; at: number; waitlist?: boolean };

export function canUseDirectGoogle(clientId: string, host: string): boolean {
  return clientId !== "" && HOSTS.includes(host);
}

export function googleAuthUrl(o: { clientId: string; origin: string; state: string; hashedNonce: string; loginHint?: string }): string {
  const q = new URLSearchParams({
    client_id: o.clientId,
    redirect_uri: `${o.origin}/auth/google`,
    response_type: "id_token",
    scope: "openid email profile",
    state: o.state,
    nonce: o.hashedNonce,
    // Someone coming back goes straight to the account they used here; everyone else chooses one.
    ...(o.loginHint ? { login_hint: o.loginHint } : { prompt: "select_account" }),
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** Reads Google's reply. The token is accepted only if it answers the request this tab started, recently. */
export function readGoogleReply(hash: string, pending: PendingGoogle | null, now: number): { token: string; nonce: string; next: string; waitlist: boolean } | { error: string } {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  if (p.get("error") === "access_denied") return { error: "Google sign-in was cancelled." };
  if (p.get("error")) return { error: "Google couldn't sign you in. Try again." };
  const token = p.get("id_token");
  if (!token || !pending || p.get("state") !== pending.state || now - pending.at > MAX_AGE_MS) return { error: "This sign-in has expired. Try again." };
  return { token, nonce: pending.nonce, next: pending.next, waitlist: pending.waitlist === true };
}

/** The address in an ID token. Only good for filling in a form: nothing here checks the signature. */
export function emailInToken(token: string): string | null {
  try {
    const b = atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"));
    const e = (JSON.parse(new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)))) as { email?: unknown }).email;
    return typeof e === "string" && e.includes("@") ? e : null;
  } catch { return null; }
}

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));

/** Leaves the page for Google. With `waitlist`, the reply only fills in an email on the waitlist: no account is made. Google gets only the hash of the nonce; Supabase checks it against the original. */
export async function startGoogleSignIn(clientId: string, next: string, waitlist = false, loginHint?: string): Promise<void> {
  const nonce = random();
  const pending: PendingGoogle = { state: random(), nonce, next, at: Date.now(), waitlist };
  const hashedNonce = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce))));
  sessionStorage.setItem(KEY, JSON.stringify(pending));
  window.location.assign(googleAuthUrl({ clientId, origin: window.location.origin, state: pending.state, hashedNonce, loginHint }));
}

/** The request this tab started, removed on read so a reply can be used once. */
export function takePendingGoogle(): PendingGoogle | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return raw ? (JSON.parse(raw) as PendingGoogle) : null;
  } catch { return null; }
}
