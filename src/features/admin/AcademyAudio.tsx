"use client";
// Admin: render every Academy lesson once with the ElevenLabs studio voice (narrate Edge Function). Lessons whose
// text did not change are skipped by the function, so running it again only renders new or edited lessons.
import { useState } from "react";
import { Headphones } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import * as lib from "@/features/academy/content/library";
import { paragraphs } from "@/features/academy/content";
import { Card, Section } from "./ui";

const LESSONS = Object.values(lib).flatMap((c) => c.lessons);

export function AcademyAudio() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    let made = 0, skipped = 0, failed = 0;
    try {
      for (const [i, l] of LESSONS.entries()) {
        setMsg(`Narrating ${i + 1} of ${LESSONS.length}: ${l.title}…`);
        const token = (await supabase().auth.getSession()).data.session?.access_token;
        const res = await fetch(`${env.supabaseUrl}/functions/v1/narrate`, {
          method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey, "Content-Type": "application/json" },
          body: JSON.stringify({ lesson_key: l.id, paragraphs: paragraphs(l.body) }),
        });
        const out = (await res.json().catch(() => ({}))) as { skipped?: boolean; error?: string };
        if (res.status === 503) { setMsg("The ELEVENLABS_API_KEY secret isn't set on the narrate function."); return; }
        if (res.status === 403) { setMsg("Admins only, with MFA."); return; }
        if (!res.ok) failed++; else if (out.skipped) skipped++; else made++;
      }
      setMsg(`Done: ${made} narrated, ${skipped} already up to date, ${failed} failed.`);
    } finally { setBusy(false); }
  };
  return (
    <Section title="Academy narration" sub={`Studio-voice audio (ElevenLabs) for all ${LESSONS.length} lessons, with paragraph-by-paragraph follow-along. Unchanged lessons are skipped. About 1–2 minutes per lesson.`}>
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <button type="button" onClick={run} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent disabled:opacity-60">
          <Headphones className="h-4 w-4" />{busy ? "Narrating…" : "Narrate all lessons"}
        </button>
        {msg ? <p role="status" className="text-[14px] text-ab-text2">{msg}</p> : null}
      </Card>
    </Section>
  );
}
