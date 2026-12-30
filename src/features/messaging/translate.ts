"use client";
// Translating one chat message. First choice is the browser's own on-device translator, so the text never leaves the
// phone. Where the browser has none, the message is sent once to Alienbook's translate function, and only after the
// reader said yes (the chat itself stays end-to-end encrypted; this one message is shared by its reader).
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";

type Avail = "unavailable" | "downloadable" | "downloading" | "available";
type TranslatorApi = { availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<Avail>; create(o: { sourceLanguage: string; targetLanguage: string }): Promise<{ translate(t: string): Promise<string> }> };
type DetectorApi = { create(): Promise<{ detect(t: string): Promise<{ detectedLanguage?: string; confidence?: number }[]> }> };

const CONSENT = "ab_chat_translate_ok_v1";
export const translateAllowed = () => { try { return localStorage.getItem(CONSENT) === "1"; } catch { return false; } };
export const allowTranslate = () => { try { localStorage.setItem(CONSENT, "1"); } catch { /* asked again next time */ } };

export const myLang = () => (typeof navigator !== "undefined" ? navigator.language : "en").slice(0, 2).toLowerCase();

/** null when this browser can't translate the text by itself. */
async function onDevice(text: string, lang: string): Promise<string | null> {
  const w = globalThis as unknown as { Translator?: TranslatorApi; LanguageDetector?: DetectorApi };
  if (!w.Translator || !w.LanguageDetector) return null;
  try {
    const [best] = await (await w.LanguageDetector.create()).detect(text);
    const from = best?.detectedLanguage?.slice(0, 2);
    if (!from || from === "un" || (best.confidence ?? 0) < 0.4) return null;
    if (from === lang) return text;
    const pair = { sourceLanguage: from, targetLanguage: lang };
    if ((await w.Translator.availability(pair)) === "unavailable") return null;
    return await (await w.Translator.create(pair)).translate(text);
  } catch { return null; }
}

async function onServer(text: string, lang: string): Promise<string> {
  const token = (await supabase().auth.getSession()).data.session?.access_token;
  const res = await fetch(`${env.supabaseUrl}/functions/v1/translate`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify({ text, lang }),
  });
  const out = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!res.ok || !out.text) throw new Error(out.error === "daily_limit" ? "You've reached today's translation limit." : "Couldn't translate right now.");
  return out.text;
}

/** `consent` is asked only when the text would have to leave the device. null = the reader said no. */
export async function translateMessage(text: string, consent: () => Promise<boolean>): Promise<string | null> {
  const lang = myLang();
  const local = await onDevice(text, lang);
  if (local !== null) return local;
  if (!translateAllowed()) { if (!(await consent())) return null; allowTranslate(); }
  return onServer(text, lang);
}
