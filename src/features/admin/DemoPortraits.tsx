"use client";
// Admin: give demo beings lifelike lineage portraits (demo-portraits Edge Function, invented faces only).
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import { Card, Section } from "./ui";

export function DemoPortraits() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async () => {
    setBusy(true); setMsg(null);
    let total = 0;
    try {
      for (let i = 0; i < 20; i++) {
        const token = (await supabase().auth.getSession()).data.session?.access_token;
        const res = await fetch(`${env.supabaseUrl}/functions/v1/demo-portraits`, { method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey } });
        const out = (await res.json().catch(() => ({}))) as { done?: number; failed?: number; remaining?: number; error?: string };
        if (!res.ok) { setMsg(out.error === "unavailable" ? "The OPENAI_API_KEY secret isn't set on the function." : out.error === "forbidden" ? "Admins only, with MFA." : "The run stopped with an error."); break; }
        total += out.done ?? 0;
        setMsg(`${total} portraits created · ${out.remaining ?? 0} demo beings left`);
        if (!out.remaining || (out.done ?? 0) === 0) break;
      }
    } finally { setBusy(false); }
  };
  return (
    <Section title="Demo portraits" sub="Lifelike lineage portraits for demo beings that have no picture. Faces are invented by the image model — never real people. About 4 per minute.">
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <button type="button" onClick={run} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent disabled:opacity-60">
          <Sparkles className="h-4 w-4" />{busy ? "Generating…" : "Generate demo portraits"}
        </button>
        {msg ? <p role="status" className="text-[14px] text-ab-text2">{msg}</p> : null}
      </Card>
    </Section>
  );
}
