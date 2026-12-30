"use client";
import { env } from "@/lib/env";
import { uuid } from "@/lib/uuid";
// Typed data-access layer. Components never call supabase.from()/rpc() directly; they go through
// these functions so authorization rules, shapes and error handling live in one place.
import { supabase } from "@/lib/supabase/client";
import { stripVideo } from "@/lib/strip-video";
import { toAppError } from "@/lib/errors";
import type {
  Community, Conversation, FeedKind, MyProfile, Notification, Page, Post, Profile, ProfileView,
  ReactionType, ResonateVariant, Thread, UnreadCounts, FrequencyTag, Visibility,
} from "@/lib/types";

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

// ── feeds & threads ──────────────────────────────────────────────────
export type FeedCursor = { before?: string; before_id?: string; offset?: number } | null;

export function getFeed(kind: FeedKind, cursor: FeedCursor, opts: { tag?: string; target?: string; limit?: number } = {}) {
  if (kind === "beams") return rpc<Page<Post>>("get_beams", { _limit: opts.limit ?? 30, _offset: cursor?.offset ?? 0, _asof: cursor?.before ?? null });
  return rpc<Page<Post>>("get_feed", {
    _kind: kind, _limit: opts.limit ?? 30,
    _before: cursor?.before ?? null, _before_id: cursor?.before_id ?? null, _offset: cursor?.offset ?? 0,
    _tag: opts.tag ?? null, _target: opts.target ?? null,
  });
}
export const getThread = (id: string) => rpc<Thread>("get_thread", { _id: id });
export const getReplies = (parent: string, after?: string, afterId?: string) =>
  rpc<Page<Post>>("get_replies", { _parent: parent, _after: after ?? null, _after_id: afterId ?? null });

// ── posting ──────────────────────────────────────────────────────────
export type NewTransmission = {
  content: string;
  frequency_tag?: FrequencyTag;
  visibility?: Visibility;
  parent_id?: string | null;
  quote_of?: string | null;
  community_id?: string | null;
  media_urls?: string[];
  link_url?: string | null;
  is_burst?: boolean;
  post_type?: string;
};

export async function createTransmission(authorId: string, t: NewTransmission): Promise<{ id: string }> {
  const { data, error } = await supabase()
    .from("transmissions")
    .insert({
      author_id: authorId,
      content: t.content,
      frequency_tag: t.frequency_tag ?? "StarMessage",
      visibility: t.visibility ?? "public",
      parent_id: t.parent_id ?? null,
      quote_of: t.quote_of ?? null,
      community_id: t.community_id ?? null,
      media_urls: t.media_urls ?? [],
      link_url: t.link_url ?? null,
      is_burst: t.is_burst ?? false,
      post_type: t.post_type ?? (t.quote_of ? "quote" : (t.media_urls?.length ? (t.media_urls.some(isVideoUrl) ? "video" : "image") : "text")),
    })
    .select("id")
    .single();
  if (error) throw toAppError(error);
  return data as { id: string };
}

export async function editTransmission(id: string, patch: { content?: string; visibility?: Visibility; frequency_tag?: FrequencyTag; pinned?: boolean }) {
  const { error } = await supabase().from("transmissions").update(patch).eq("id", id);
  if (error) throw toAppError(error);
}
export const deleteTransmission = (id: string) => rpc<{ result: "deleted" | "tombstoned" | "removed" }>("delete_transmission", { _id: id });
export const createPoll = (tid: string, options: string[], closesAt: string | null) =>
  rpc<string>("create_poll", { _tid: tid, _options: options, _closes_at: closesAt });
export const votePoll = (poll: string, option: string) => rpc<Post["poll"]>("vote_poll", { _poll: poll, _option: option });

// ── reactions ────────────────────────────────────────────────────────
export const toggleReaction = (tid: string, type: ReactionType, variant?: ResonateVariant, on?: boolean) =>
  rpc<{ viewer: Post["viewer"]; counts: Omit<Post["counts"], "views" | "dissonance"> }>("toggle_reaction", {
    _tid: tid, _type: type, _variant: variant ?? null, _on: on ?? null,
  });
export const getReactors = (tid: string, type: ReactionType = "resonate") =>
  rpc<(Profile & { variant: string | null })[]>("get_reactors", { _tid: tid, _type: type });

// ── profiles & graph ─────────────────────────────────────────────────
export const getProfile = (handle: string) => rpc<ProfileView | null>("get_profile", { _handle: handle });
export const getMyProfile = () => rpc<MyProfile | null>("get_my_profile");
export const getFollowList = (handle: string, kind: "followers" | "following", before?: string) =>
  rpc<Page<Profile & { viewer_following: boolean }>>("get_follow_list", { _handle: handle, _kind: kind, _before: before ?? null });
export const suggestBeings = (limit = 5) => rpc<Profile[]>("suggest_beings", { _limit: limit });
export const followUser = (id: string) => rpc<{ state: "following" | "requested" }>("follow_user", { _target: id });
export const unfollowUser = (id: string) => rpc<{ state: "none" }>("unfollow_user", { _target: id });
export const respondFollowRequest = (requester: string, accept: boolean) => rpc("respond_follow_request", { _requester: requester, _accept: accept });
export const listFollowRequests = () => rpc<(Profile & { requested_at: string })[]>("list_follow_requests");
export const setBlock = (id: string, blocked: boolean) => rpc("set_block", { _target: id, _blocked: blocked });
export const setMute = (type: "being" | "keyword", target: string, muted: boolean) => rpc("set_mute", { _type: type, _target: target, _muted: muted });
export const listMySafety = () => rpc<{ blocked: Profile[]; muted_beings: Profile[]; muted_keywords: string[] }>("list_my_safety");

export async function updateMyProfile(id: string, patch: Partial<Pick<Profile, "display_name" | "bio" | "handle" | "species" | "aura_color" | "frequency" | "mission" | "profile_link" | "links" | "avatar_url" | "banner_url" | "location">> & { onboarding_complete?: boolean }) {
  const { error } = await supabase().from("profiles").update(patch).eq("id", id);
  if (error) throw toAppError(error);
}

export async function isHandleAvailable(handle: string, myId?: string): Promise<boolean> {
  const { data, error } = await supabase().from("profiles").select("id").ilike("handle", handle.replace(/[%_\\]/g, (c) => "\\" + c)).limit(1);
  if (error) throw toAppError(error);
  return !data?.length || data[0].id === myId;
}

export async function savePrivacy(userId: string, patch: Record<string, unknown>) {
  const { error } = await supabase().from("privacy_settings").upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() });
  if (error) throw toAppError(error);
}
export async function saveNotificationPrefs(userId: string, patch: Record<string, boolean>) {
  const { error } = await supabase().from("notification_preferences").upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() });
  if (error) throw toAppError(error);
}

// ── search & discovery ───────────────────────────────────────────────
/** "suggest" is the typeahead: beings, tags and communities only (posts stays empty, no full-text scan). */
export type SearchKind = "all" | "beings" | "posts" | "tags" | "communities" | "suggest";
export const search = (q: string, kind: SearchKind = "all", limit = 20) =>
  rpc<{ beings: Profile[]; posts: Post[]; tags: { tag: string; count: number }[]; communities: Community[] }>("search", { _q: q, _kind: kind, _limit: limit });
export const getTrending = (hours = 72) =>
  rpc<{ hashtags: { tag: string; count: number }[]; frequencies: { tag: string; count: number }[] }>("get_trending", { _hours: hours });

// ── notifications ────────────────────────────────────────────────────
export const getNotifications = (filter: "all" | "mentions" | "unread" = "all", before?: string) =>
  rpc<Page<Notification>>("get_notifications", { _filter: filter, _before: before ?? null });
export const markNotificationsRead = (ids?: string[]) => rpc<number>("mark_notifications_read", { _ids: ids ?? null });
export const getUnreadCounts = () => rpc<UnreadCounts>("get_unread_counts");

// ── safety ───────────────────────────────────────────────────────────
export type ReportReason = "spam" | "harassment" | "hate" | "violence" | "self_harm" | "child_safety" | "sexual" | "misinformation" | "impersonation" | "copyright" | "privacy" | "scam" | "other";
export const reportContent = (type: "transmission" | "comment" | "profile" | "message" | "community" | "channel" | "broadcast", target: string, reason: ReportReason, details?: string) =>
  rpc<{ ok: boolean; duplicate: boolean }>("report_content", { _type: type, _target: target, _reason: reason, _details: details ?? null });
export const submitAppeal = (targetType: "transmission" | "profile", targetId: string, message: string) =>
  rpc<{ ok: boolean }>("submit_appeal", { _target_type: targetType, _target_id: targetId, _message: message });

// ── messaging ────────────────────────────────────────────────────────
export const startConversation = (other: string) => rpc<string>("start_conversation", { _other: other });
export const listConversations = () => rpc<Conversation[]>("list_conversations");
export const respondMessageRequest = (id: string, accept: boolean) => rpc("respond_message_request", { _conversation: id, _accept: accept });
export const markConversationRead = (id: string) => rpc("mark_conversation_read", { _conversation: id });

// ── communities ──────────────────────────────────────────────────────
export const joinCommunity = (id: string, message?: string) => rpc<{ state: "member" | "requested" }>("join_community", { _community: id, _message: message ?? null });
export const leaveCommunity = (id: string) => rpc("leave_community", { _community: id });
export const communityManage = (id: string, action: string, args: { user?: string; transmission?: string; reason?: string } = {}) =>
  rpc("community_manage", { _community: id, _action: action, _user: args.user ?? null, _transmission: args.transmission ?? null, _reason: args.reason ?? null });

// ── economy (existing mechanics) ─────────────────────────────────────
export const myMissions = () => rpc<{ id: string; title: string; description: string | null; type: string; requirement_type: string; requirement_value: number; reward_starseeds: number; progress: number; claimed: boolean }[]>("my_missions");
export const claimMission = (id: string) => rpc<{ ok: boolean; balance: number; reward: number }>("claim_mission", { _mission: id });
export const giveAward = (tid: string, award: string) => rpc<{ ok: boolean; balance: number }>("give_award", { _tid: tid, _award: award });
export const unlockChannel = (id: string) => rpc<{ ok: boolean; balance?: number }>("unlock_channel", { _channel: id });

// ── account ──────────────────────────────────────────────────────────
export const touchActivity = () => rpc("touch_activity").catch(() => undefined);
export const exportMyData = () => rpc<Record<string, unknown>>("export_my_data");
export const deleteMyAccount = (confirmHandle: string) => rpc<{ deleted: boolean }>("delete_my_account", { _confirm_handle: confirmHandle });
export const logClientEvent = (kind: "error" | "web_vital" | "realtime" | "upload_failed", name: string, value?: number, detail?: string) =>
  rpc("log_client_event", { _kind: kind, _name: name, _value: value ?? null, _path: typeof location !== "undefined" ? location.pathname : null, _detail: detail ?? null }).catch(() => undefined);

// ── media ────────────────────────────────────────────────────────────
export function isVideoUrl(u: string) { return /\.(mp4|webm|mov)(\?|$)/i.test(u); }

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

/**
 * Photos are drawn again before upload: this drops EXIF (GPS position, time, device) that a raw file can carry, applies
 * the camera's rotation, and caps the long side at 2560 px. GIFs go up as they are (animation; they carry no position).
 * MP4 and MOV videos keep every frame but lose their metadata boxes. A file that cannot be cleaned is not uploaded.
 */
const CLEAN_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic", "image/heif"];
export async function cleanImage(file: File | Blob): Promise<File | Blob> {
  if (typeof document === "undefined" || typeof createImageBitmap !== "function" || !CLEAN_TYPES.includes(file.type)) {
    if (file.type === "video/mp4" || file.type === "video/quicktime") return stripVideo(file).catch(() => { throw toAppError({ code: "22023", message: "We couldn't read that video. Try exporting it as MP4." }); });
    return file;
  }
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const as = (type: string) => new Promise<Blob | null>((res) => c.toBlob(res, type, 0.9));
    let out = await as(/avif|hei[cf]/.test(file.type) ? "image/jpeg" : file.type);
    // A photo saved as PNG can stay huge even at this size: a smaller format instead of turning the person away.
    if (out && out.size > 6 * 1024 * 1024) { const small = await as("image/webp"); if (small?.type === "image/webp" && small.size > 0) out = small; else if (out.size > 10 * 1024 * 1024) out = await as("image/jpeg"); }
    if (out && out.size > 0) return out;
  } catch { /* told below */ }
  throw toAppError({ code: "22023", message: "We couldn't read that photo. Try saving it as JPG or PNG." });
}

/** The same upload as storage.upload(), through XMLHttpRequest because fetch cannot say how much has been sent. */
async function putWithProgress(bucket: string, path: string, file: File | Blob, type: string, onProgress: (share: number) => void): Promise<{ error: { message: string } | null }> {
  const { data } = await supabase().auth.getSession();
  return new Promise((resolve) => {
    const x = new XMLHttpRequest();
    x.open("POST", `${env.supabaseUrl}/storage/v1/object/${bucket}/${path}`);
    x.setRequestHeader("Authorization", `Bearer ${data.session?.access_token ?? env.supabaseAnonKey}`);
    x.setRequestHeader("apikey", env.supabaseAnonKey);
    x.setRequestHeader("Content-Type", type);
    x.setRequestHeader("Cache-Control", "max-age=31536000");
    x.setRequestHeader("x-upsert", "false");
    x.upload.onprogress = (e) => { if (e.lengthComputable && e.total) onProgress(e.loaded / e.total); };
    x.onload = () => { if (x.status < 300) onProgress(1); resolve({ error: x.status < 300 ? null : { message: `${x.status} ${x.responseText}` } }); };
    x.onerror = x.onabort = x.ontimeout = () => resolve({ error: { message: "network" } });
    x.send(file);
  });
}

export async function uploadMedia(userId: string, original: File | Blob, bucket: "post-media" | "profile-images" = "post-media", onProgress?: (share: number) => void): Promise<string> {
  const file = await cleanImage(original);
  const type = file.type || "application/octet-stream";
  const isImage = IMAGE_TYPES.includes(type), isVideo = VIDEO_TYPES.includes(type);
  if (!isImage && !isVideo) throw toAppError({ code: "22023", message: "That file type isn't supported. Use JPG, PNG, WebP, GIF, MP4 or WebM." });
  const max = (isVideo ? 50 : 10) * 1024 * 1024;
  if (file.size > max) throw toAppError({ code: "22023", message: `Files must be under ${isVideo ? 50 : 10} MB.` });
  const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" } as Record<string, string>)[type];
  const path = `${userId}/${uuid()}.${ext}`;
  const { error } = onProgress ? await putWithProgress(bucket, path, file, type, onProgress)
    : await supabase().storage.from(bucket).upload(path, file, { contentType: type, upsert: false, cacheControl: "31536000" });
  if (error) {
    logClientEvent("upload_failed", bucket, file.size, error.message.slice(0, 200));
    throw toAppError({ code: "22023", message: "Upload failed. Please try again." });
  }
  return supabase().storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export type { Community, Conversation, Notification, Post, Profile };
