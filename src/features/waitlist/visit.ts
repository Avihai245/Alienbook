"use client";
// What the waitlist remembers in this browser: the private token that opens your place, and how you arrived. The way you
// arrived has to survive a trip to Google and back.
export const NOT_IN_YET = "This email hasn't been let in from the waitlist yet. Use the email you joined with, or join the waitlist.";

const TOKEN = "ab_waitlist", VISIT = "ab_waitlist_visit", GOOGLE = "ab_waitlist_google";
const quiet = <T,>(f: () => T): T | null => { try { return f(); } catch { return null; } };   // storage can be blocked

export const readToken = () => quiet(() => localStorage.getItem(TOKEN));
export const keepToken = (t: string | null) => void quiet(() => (t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN)));

export type Visit = { ref: string; source: string };
/** Where this visitor came from: the campaign on the address, or the site that linked here. */
export function visitFrom(search: string, referrer: string, host: string): Visit {
  const q = new URLSearchParams(search);
  let from = "";
  try { from = referrer ? new URL(referrer).hostname.replace(/^www\./, "") : ""; } catch { /* not an address */ }
  if (from === host.replace(/^www\./, "") || from === "accounts.google.com") from = "";
  return { ref: (q.get("ref") ?? "").trim().slice(0, 40), source: ([q.get("utm_source"), q.get("utm_campaign")].filter(Boolean).join(" / ") || from).slice(0, 80) };
}
export function currentVisit(): Visit {
  const v = visitFrom(location.search, document.referrer, location.hostname);
  const old = quiet(() => JSON.parse(sessionStorage.getItem(VISIT) ?? "null") as Visit | null);
  const out = { ref: v.ref || old?.ref || "", source: v.source || old?.source || "" };
  quiet(() => sessionStorage.setItem(VISIT, JSON.stringify(out)));
  return out;
}

/** The address Google returned ("" when they cancelled), read once by the waitlist page. */
export const keepGoogleEmail = (email: string | null) => void quiet(() => sessionStorage.setItem(GOOGLE, email ?? ""));
export function takeGoogleEmail(): string | null {
  return quiet(() => { const e = sessionStorage.getItem(GOOGLE); sessionStorage.removeItem(GOOGLE); return e; });
}
