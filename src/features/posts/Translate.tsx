"use client";
// "Translate" under a transmission written in another script than the reader's language (like X). Shown only to
// signed-in beings while features.translate is on; the translation is cached server-side per post and language.
import { useState } from "react";
import { Languages } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { useFeatureFlag } from "@/features/extras/shared/api";
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import { scriptOf } from "./script";

const scriptOfLang = (lang: string) => (["he", "ar", "ru", "ja", "zh", "hi"].includes(lang) ? lang : lang === "uk" ? "ru" : "latin");

export function TranslateLink({ id, content }: { id: string; content: string }) {
  const { user } = useAuth();
  const on = useFeatureFlag("features.translate", false);
  const [state, setState] = useState<{ text?: string; busy?: boolean; err?: string; shown?: boolean }>({});
  const lang = (typeof navigator !== "undefined" ? navigator.language : "en").slice(0, 2).toLowerCase();
  const src = scriptOf(content);
  if (!user || !on || !src || src === scriptOfLang(lang)) return null;

  const go = async () => {
    if (state.text) { setState((s) => ({ ...s, shown: !s.shown })); return; }
    setState({ busy: true });
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token;
      const res = await fetch(`${env.supabaseUrl}/functions/v1/translate`, { method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify({ id, lang }) });
      const out = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !out.text) throw new Error(out.error === "daily_limit" ? "You've reached today's translation limit." : "Couldn't translate right now.");
      setState({ text: out.text, shown: true });
    } catch (e) { setState({ err: (e as Error).message }); }
  };

  return (
    <div className="mt-1.5">
      <button type="button" onClick={(e) => { e.stopPropagation(); void go(); }} disabled={state.busy} className="inline-flex items-center gap-1 text-[13px] font-semibold text-ab-ink hover:underline disabled:opacity-60">
        <Languages className="h-3.5 w-3.5" aria-hidden />{state.busy ? "Translating…" : state.shown ? "Show original" : "Translate"}
      </button>
      {state.err ? <p role="alert" className="mt-1 text-[13px] text-ab-danger">{state.err}</p> : null}
      {state.shown && state.text ? (
        <p lang={lang} dir="auto" className="mt-1.5 whitespace-pre-wrap break-words border-l-2 border-ab-accent/60 pl-3 text-[15px] leading-5 text-ab-text2">{state.text}</p>
      ) : null}
    </div>
  );
}
