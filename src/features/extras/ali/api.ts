"use client";
// Talking to the `ali` Edge Function, and running what the member confirms. Ali itself never changes an account: each
// button below runs in the browser, with the member's own rights, after they press it.
import { env } from "@/lib/env";
import { toAppError } from "@/lib/errors";
import { supabase } from "@/lib/supabase/client";
import { followUser, joinCommunity, leaveCommunity, setMute, startConversation, toggleReaction, unfollowUser } from "@/lib/api";
import { rsvp } from "@/features/gatherings/api";
import { emitFollowChanged } from "@/features/posts/events";
import { compose } from "@/components/shell/compose-store";
import { rpc } from "@/features/extras/shared/api";
import type { Action, Card, Extras } from "../../../../supabase/functions/ali/lib";

export type { Action, Card, Extras };
export type Tier = "plus" | "premium" | "authority";
export type Quota = { tier: Tier | null; limit: number; used: number; left: number; resets_at: string };
export type Message = { id: string; role: "user" | "oracle"; content: string; created_at: string; extras?: Extras | null; /** the photo just sent (kept in this browser tab only) */ photo?: string; saved?: boolean };
export class AliError extends Error { constructor(public code: string, message: string, public quota: Quota | null = null) { super(message); } }

const SAY: Record<string, string> = {
  daily_limit: "You've used today's requests.", unavailable: "Ali is resting right now. Try again soon.", auth: "Please sign in again to talk with Ali.",
  too_large: "That is too large to send.", offline: "The connection dropped. Check your internet and try again.",
};
const say = (code: string) => SAY[code] ?? "Ali couldn't answer just now. Nothing was counted. Try again.";

async function call(body: BodyInit, headers: Record<string, string> = {}, signal?: AbortSignal): Promise<Response> {
  const token = (await supabase().auth.getSession()).data.session?.access_token;
  let res: Response;
  try { res = await fetch(`${env.supabaseUrl}/functions/v1/ali`, { method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey, ...headers }, body, signal }); }
  catch (e) { if ((e as Error).name === "AbortError") throw e; throw new AliError("offline", say("offline")); }
  if (res.ok) return res;
  const out = (await res.json().catch(() => ({}))) as { error?: string; quota?: Quota };
  throw new AliError(out.error ?? "failed", say(out.error ?? "failed"), out.quota ?? null);
}
const JSON_TYPE = { "Content-Type": "application/json" };

export async function myHistory(): Promise<Message[]> {
  const { data, error } = await supabase().from("oracle_messages").select("*").order("created_at", { ascending: false }).limit(100);
  if (error) throw toAppError(error);
  return ((data ?? []) as Message[]).reverse().map((m) => ({ ...m, saved: true }));
}
export async function clearHistory(userId: string) {
  const { error } = await supabase().from("oracle_messages").delete().eq("user_id", userId);
  if (error) throw toAppError(error);
}
export const getQuota = () => rpc<Quota | null>("ali_quota");

export type AskInput = { message: string; photo?: string | null; photo_again?: boolean; post_id?: string | null; voice?: boolean };
export type Answer = { id: string | null; reply: string; extras: Extras; quota: Quota };
/** One request. `on` hears the steps and the words as they arrive; the finished answer is the return value. */
export async function askAli(input: AskInput, on: { step?: (label: string) => void; text?: (all: string) => void } = {}, signal?: AbortSignal): Promise<Answer> {
  const res = await call(JSON.stringify({ ...input, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }), { ...JSON_TYPE, Accept: "application/x-ndjson" }, signal);
  if (!res.body || !(res.headers.get("content-type") ?? "").includes("ndjson")) {   // an older function answers in one piece
    const o = (await res.json()) as Partial<Answer>;
    return { id: o.id ?? null, reply: o.reply ?? "", extras: o.extras ?? {}, quota: o.quota as Quota };
  }
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = "", text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      buf += done ? dec.decode() : dec.decode(value, { stream: true });
      let at: number;
      while ((at = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, at); buf = buf.slice(at + 1);
        if (!line) continue;
        const e = JSON.parse(line) as { t: string; label?: string; d?: string; error?: string; quota?: Quota } & Partial<Answer>;
        if (e.t === "step") on.step?.(e.label ?? "");
        else if (e.t === "delta") on.text?.((text += e.d ?? ""));
        else if (e.t === "reset") on.text?.((text = ""));
        else if (e.t === "done") return { id: e.id ?? null, reply: e.reply ?? text, extras: e.extras ?? {}, quota: e.quota as Quota };
        else if (e.t === "error") throw new AliError(e.error ?? "failed", say(e.error ?? "failed"), e.quota ?? null);
      }
      if (done) break;
    }
  } catch (e) { if (e instanceof AliError || (e as Error).name === "AbortError") throw e; }
  throw new AliError("offline", "The connection dropped before Ali finished. Reload the page: if the answer was ready, it is saved there.");
}

export async function transcribe(audio: Blob): Promise<string> {
  const f = new FormData();
  f.append("audio", audio, audio.type.includes("mp4") ? "voice.mp4" : audio.type.includes("ogg") ? "voice.ogg" : "voice.webm");
  return ((await (await call(f)).json()) as { text: string }).text;
}
/** One of Ali's answers as sound. Null when the site has no voice service: the browser reads it instead. */
export async function speech(id: string, signal?: AbortSignal): Promise<Blob | null> {
  try { return await (await call(JSON.stringify({ speak: id }), JSON_TYPE, signal)).blob(); }
  catch (e) { if ((e as Error).name === "AbortError") throw e; return null; }
}

/** A photo small enough to send: at most 1280 px, as JPEG (which also leaves its location data behind). */
export async function shrinkPhoto(file: File): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL("image/jpeg", 0.82);
}

/** Runs a confirmed action. Returns what to say on the button, and where to go when the action opens a page. */
export async function runAction(a: Action, setTheme: (t: "dark" | "light") => void): Promise<{ done: string | null; go?: string }> {
  const t = a.target ?? "";
  switch (a.kind) {
    case "post": compose.open({ text: a.text ?? "", media: a.image ? [a.image] : undefined }); return { done: null };
    case "follow": { const r = await followUser(t); emitFollowChanged(t, r.state); return { done: r.state === "requested" ? "Request sent" : `Following @${a.name}` }; }
    case "unfollow": await unfollowUser(t); emitFollowChanged(t, "none"); return { done: `Unfollowed @${a.name}` };
    case "message": return { done: null, go: `/messages/${await startConversation(t)}` };
    case "join": { const r = await joinCommunity(t); return { done: r.state === "requested" ? "Request sent" : "Joined" }; }
    case "leave": await leaveCommunity(t); return { done: "Left" };
    case "save_article": {
      const { error } = await supabase().from("saved_items").insert({ ref: t });
      if (error && error.code !== "23505") throw toAppError(error);
      return { done: "Saved" };
    }
    case "save_post": await toggleReaction(t, "codex", undefined, true); return { done: "Saved" };
    case "rsvp": await rsvp(t, "going"); return { done: "You're going" };
    case "mute_word": await setMute("keyword", t, true); return { done: "Muted" };
    case "theme": setTheme(t === "light" ? "light" : "dark"); return { done: "Done" };
  }
}
