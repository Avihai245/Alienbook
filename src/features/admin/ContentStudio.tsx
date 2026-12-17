"use client";
import { uuid } from "@/lib/uuid";
// Admin Content Studio: fills Alienbook with lifelike demo content made with OpenAI — image posts and Beams — always
// posted by demo beings (labelled "Demo"), with no fake engagement. Beams are rendered in this browser tab, so keep
// it open and visible while they run.
import { useRef, useState } from "react";
import { Clapperboard, ImagePlus, Square } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import { useAuth } from "@/features/auth/AuthProvider";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import { renderBeam } from "./beamRender";
import { Card, Section } from "./ui";

async function call(action: string, extra: Record<string, unknown> = {}) {
  const token = (await supabase().auth.getSession()).data.session?.access_token;
  const res = await fetch(`${env.supabaseUrl}/functions/v1/studio`, { method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 503 ? "OPENAI_API_KEY isn't set on the studio function." : res.status === 403 ? "Admins only, with MFA." : String((out as { error?: string }).error ?? `HTTP ${res.status}`));
  return out as Record<string, unknown>;
}

export function ContentStudio() {
  const { user } = useAuth();
  const [posts, setPosts] = useState(100);
  const [beams, setBeams] = useState(30);
  const [log, setLog] = useState<string[]>([]);
  const [running, setRunning] = useState<null | "posts" | "beams">(null);
  const [stop, setStop] = useState(false);
  const say = (m: string) => setLog((l) => [m, ...l].slice(0, 12));
  const cancel = useRef(false);

  const runPosts = async () => {
    setRunning("posts"); setStop(false); cancel.current = false;
    let ok = 0, bad = 0;
    for (let i = 0; i < posts && !cancel.current; i++) {
      try { const r = await call("post"); ok++; say(`Post ${i + 1}/${posts} by @${r.author}`); }
      catch (e) { bad++; say(`Post ${i + 1} failed: ${(e as Error).message}`); if (/OPENAI|Admins/.test((e as Error).message)) break; }
    }
    say(`Posts done: ${ok} created, ${bad} failed.`); setRunning(null);
  };

  const runBeams = async () => {
    if (!user) return;
    setRunning("beams"); setStop(false); cancel.current = false;
    let ok = 0, bad = 0;
    for (let i = 0; i < beams && !cancel.current; i++) {
      try {
        const a = await call("beam_asset");
        say(`Beam ${i + 1}/${beams}: rendering for @${a.handle}…`);
        const color = SPECIES[speciesKeyFromName(a.species as string | null)].badgeColor;
        const blob = await renderBeam({ imageUrl: String(a.image_url), title: String(a.title || ""), lines: (a.lines as string[]) ?? [], color, handle: String(a.handle) });
        const path = `${user.id}/beam-${uuid()}.webm`;
        const bucket = supabase().storage.from("post-media");
        const { error } = await bucket.upload(path, blob, { contentType: "video/webm", cacheControl: "31536000" });
        if (error) throw new Error(error.message);
        const video_url = bucket.getPublicUrl(path).data.publicUrl;
        await call("beam_publish", { author_id: a.author_id, video_url, caption: a.caption, alt: a.alt, frequency: a.frequency });
        ok++; say(`Beam ${i + 1}/${beams} published by @${a.handle}`);
      } catch (e) { bad++; say(`Beam ${i + 1} failed: ${(e as Error).message}`); if (/OPENAI|Admins/.test((e as Error).message)) break; }
    }
    say(`Beams done: ${ok} published, ${bad} failed.`); setRunning(null);
  };

  const input = "h-10 w-24 rounded-lg border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text";
  return (
    <Section title="Content Studio" sub="Lifelike demo content made with OpenAI: image posts and Beams by demo beings, labelled Demo, with zero engagement counters. Images cost about $0.04–0.10 each. Beams render in this tab (~15 s each) — keep it open.">
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-[14px] text-ab-text">Image posts <input type="number" min={1} max={300} value={posts} onChange={(e) => setPosts(Math.max(1, Math.min(300, Number(e.target.value))))} className={input} /></label>
          <button type="button" onClick={runPosts} disabled={!!running} className="inline-flex h-10 items-center gap-2 rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent disabled:opacity-60"><ImagePlus className="h-4 w-4" />{running === "posts" ? "Creating posts…" : "Create posts"}</button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-[14px] text-ab-text">Beams <input type="number" min={1} max={100} value={beams} onChange={(e) => setBeams(Math.max(1, Math.min(100, Number(e.target.value))))} className={input} /></label>
          <button type="button" onClick={runBeams} disabled={!!running} className="inline-flex h-10 items-center gap-2 rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent disabled:opacity-60"><Clapperboard className="h-4 w-4" />{running === "beams" ? "Rendering beams…" : "Create beams"}</button>
          {running ? <button type="button" onClick={() => { cancel.current = true; setStop(true); }} className="inline-flex h-10 items-center gap-2 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text"><Square className="h-4 w-4" />{stop ? "Stopping after this one" : "Stop"}</button> : null}
        </div>
        {log.length ? <ul role="log" className="space-y-1 rounded-xl bg-ab-surf2 p-3 font-mono text-[12px] text-ab-text2">{log.map((l, i) => <li key={i}>{l}</li>)}</ul> : null}
      </Card>
    </Section>
  );
}
