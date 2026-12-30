// What this browser remembers about a person, so nothing has to be done twice: who was signed in here last, and how far
// they got in setting up. No password, token or date of birth is ever kept here.
import type { User } from "@supabase/supabase-js";

const ACCOUNT = "alienbook_last_account", EMAIL = "alienbook_last_email", DRAFT = "ab_setup_draft:";
const read = <T,>(key: string): T | null => { try { const v = JSON.parse(localStorage.getItem(key) ?? "null") as T; return v && typeof v === "object" ? v : null; } catch { return null; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode or full */ } };
const drop = (key: string) => { try { localStorage.removeItem(key); } catch { /* private mode */ } };

/** `how` is the way they signed in, when it is certain; null means the sign-in page offers every way. */
export type LastAccount = { id: string; email: string; how: "google" | "email" | null; handle: string; display_name: string; species: string | null; aura_color: string | null; avatar_url: string | null };

export function signedInWith(accessToken: string, providers: string[]): LastAccount["how"] {
  try {
    const amr = (JSON.parse(atob(accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { amr?: { method?: string }[] }).amr ?? [];
    const social = providers.filter((p) => p !== "email" && p !== "phone");
    if (amr.some((a) => a.method === "oauth")) return social.length === 1 && social[0] === "google" ? "google" : null;
    return amr.some((a) => a.method === "password" || a.method === "otp") ? "email" : null;
  } catch { return null; }
}

export const lastAccount = {
  get: (): LastAccount | null => { const a = read<LastAccount>(ACCOUNT); return a && typeof a.email === "string" && typeof a.handle === "string" ? a : null; },
  save: (user: User, accessToken: string, p: Pick<LastAccount, "handle" | "display_name" | "species" | "aura_color" | "avatar_url">) => {
    if (!user.email) return;
    write(ACCOUNT, { id: user.id, email: user.email, how: signedInWith(accessToken, (user.app_metadata.providers as string[] | undefined) ?? []), handle: p.handle, display_name: p.display_name, species: p.species, aura_color: p.aura_color, avatar_url: p.avatar_url } satisfies LastAccount);
  },
  forget: () => { drop(ACCOUNT); drop(EMAIL); },
};

/** `own`: the username was typed by hand, so it does not follow the name. */
export type SetupDraft = { step: number; name: string; handle: string; own: boolean; chosen: string[] };
export const setupDraft = {
  get: (userId: string): Partial<SetupDraft> | null => read<Partial<SetupDraft>>(DRAFT + userId),
  save: (userId: string, d: SetupDraft) => write(DRAFT + userId, d),
  clear: (userId: string) => drop(DRAFT + userId),
};
