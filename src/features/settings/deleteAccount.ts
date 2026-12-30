"use client";
// Account deletion helpers. Storage objects are owned by the user (owner-only delete policies), so the
// client removes them BEFORE calling delete_my_account (after which the session can no longer act).
import { supabase } from "@/lib/supabase/client";
import { endMembership } from "@/features/membership/api";
import { deleteMyAccount, exportMyData, listConversations } from "@/lib/api";

type Entry = { name: string; id: string | null };

/** Lists every object path under `prefix` in `bucket`, descending into folders (bounded depth). */
async function listAll(bucket: string, prefix: string, depth = 0): Promise<string[]> {
  if (depth > 4) return [];
  const out: string[] = [];
  for (let offset = 0; offset < 20000; offset += 1000) {
    const { data, error } = await supabase().storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw new Error(`Couldn't list your files in ${bucket}: ${error.message}`);
    const rows = (data ?? []) as Entry[];
    for (const e of rows) {
      if (e.name === ".emptyFolderPlaceholder") { out.push(`${prefix}/${e.name}`); continue; }
      if (e.id === null) out.push(...await listAll(bucket, `${prefix}/${e.name}`, depth + 1)); // folder
      else out.push(`${prefix}/${e.name}`);
    }
    if (rows.length < 1000) break;
  }
  return out;
}

async function removeAll(bucket: string, paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabase().storage.from(bucket).remove(paths.slice(i, i + 100));
    if (error) throw new Error(`Couldn't remove your files from ${bucket}: ${error.message}`);
  }
}

/**
 * Removes the user's own uploads: post-media/<uid>/…, profile-images/<uid>/… (including <uid>/studio/…)
 * and their chat attachments chat-media/<conversation>/<uid>/…. Returns the number of files removed.
 */
export async function removeMyStorage(uid: string, onProgress?: (msg: string) => void): Promise<number> {
  let n = 0;
  for (const bucket of ["post-media", "profile-images"]) {
    onProgress?.(`Finding your files in ${bucket}…`);
    const paths = await listAll(bucket, uid);
    if (paths.length) { onProgress?.(`Removing ${paths.length} ${paths.length === 1 ? "file" : "files"} from ${bucket}…`); await removeAll(bucket, paths); n += paths.length; }
  }
  // Chat attachments live under <conversation>/<sender>/…; only conversations we belong to are listable.
  let convs: { id: string }[] = [];
  try { convs = await listConversations(); } catch { convs = []; }
  for (const c of convs) {
    const paths = await listAll("chat-media", `${c.id}/${uid}`).catch(() => [] as string[]);
    if (paths.length) { onProgress?.("Removing your chat attachments…"); await removeAll("chat-media", paths); n += paths.length; }
  }
  return n;
}

export async function downloadMyData(handle: string) {
  const data = await exportMyData();
  if (!data) throw new Error("Sign in to download your data.");
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `alienbook-${handle}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return blob.size;
}

/** Full deletion: the paid plan first, then storage, then the database account (handle re-typed as confirmation). */
export async function deleteAccountCompletely(uid: string, confirmHandle: string, onProgress?: (msg: string) => void) {
  onProgress?.("Checking your membership…");
  await endMembership();                       // a failure stops here: never delete an account that would still be charged
  await removeMyStorage(uid, onProgress);
  onProgress?.("Deleting your account…");
  await deleteMyAccount(confirmHandle);
  // Local, per-account device data (History, recent searches).
  try {
    for (const k of Object.keys(localStorage)) if (k.endsWith(`:${uid}`) && (k.startsWith("ab_history:") || k.startsWith("ab_recent_searches:"))) localStorage.removeItem(k);
  } catch { /* ignore */ }
}

/** Drops the persisted Supabase session (storage key "alienbook-auth", see lib/supabase/client) without a network call. */
export function forgetLocalSession() {
  try {
    for (const k of Object.keys(localStorage)) if (k === "alienbook-auth" || k.startsWith("alienbook-auth-")) localStorage.removeItem(k);
    sessionStorage.clear();
  } catch { /* private mode */ }
}
