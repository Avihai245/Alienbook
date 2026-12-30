"use client";
// Admin: record the texts that ship with the site (Academy lessons and Reading Room documents) in the studio voice, with
// the narrate Edge Function. Texts that did not change are skipped. Articles are recorded by themselves, the first time
// a member presses Listen, inside the daily budget in Settings (limits.narration_chars_per_day).
import { useState } from "react";
import { Headphones } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import * as lib from "@/features/academy/content/library";
import { READINGS } from "@/features/readings/readings";
import { readingBlocks } from "@/features/listen/items";
import { parts, perform, type Piece } from "@/features/listen/script";
import { Card, Section } from "./ui";

const PIECES: (Piece & { key: string })[] = [
  ...READINGS.map((r) => ({ key: `reading:${r.id}`, title: r.title, lede: r.lede, body: readingBlocks(r).body, question: r.question })),
  ...Object.values(lib).flatMap((c) => c.lessons.map((l) => ({ key: l.id, title: l.title, body: l.body }))),
];
const STOP: Record<number, string> = {
  401: "Sign in again.", 402: "ElevenLabs is out of credits. Add credits there, then press the button again: it goes on from here.", 403: "Admins only, with MFA.",
};

export function StudioVoice() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [chars] = useState(() => PIECES.reduce((n, p) => n + perform(parts(p), true).text.length, 0));
  const run = async () => {
    setBusy(true);
    let done = 0, failed = 0;
    try {
      for (const [i, p] of PIECES.entries()) {
        setMsg(`${i + 1} of ${PIECES.length}: ${p.title}…`);
        const token = (await supabase().auth.getSession()).data.session?.access_token;
        const res = await fetch(`${env.supabaseUrl}/functions/v1/narrate`, {
          method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify(p),
        }).catch(() => null);
        const out = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : {};
        const stop = out.error === "unavailable" ? "The ELEVENLABS_API_KEY secret isn't set on the narrate function." : res ? STOP[res.status] : null;
        if (stop) { setMsg(`${stop} ${done} of ${PIECES.length} are recorded.`); return; }
        if (res?.ok) done++; else failed++;
      }
      setMsg(`${done} of ${PIECES.length} are recorded.${failed ? ` ${failed} failed: press the button again to retry them.` : ""}`);
    } finally { setBusy(false); }
  };
  return (
    <Section title="Studio voice" sub={`Records all ${PIECES.length} lessons and Reading Room documents once (ElevenLabs), about ${Math.round(chars / 1000)},000 characters in total. Texts that did not change are skipped. Articles are recorded when a member first presses Listen, inside the daily budget in Settings.`}>
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <button type="button" onClick={run} disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent disabled:opacity-60">
          <Headphones className="h-4 w-4" />{busy ? "Recording…" : "Record lessons and documents"}
        </button>
        {msg ? <p role="status" className="text-[14px] text-ab-text2">{msg}</p> : null}
      </Card>
    </Section>
  );
}
