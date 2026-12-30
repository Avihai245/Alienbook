import type { Profile } from "@/lib/types";

export type RequestState = "accepted" | "pending" | "declined";

/** A raw row of public.messages. Only ciphertext ever reaches the client from the server. */
export type MessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  ciphertext: string | null;
  nonce: string | null;
  media_path: string | null;
  media_nonce: string | null;
  media_type: string | null;
  created_at: string;
  /** Deleted for everyone: the row stays as a mark, its ciphertext is gone. */
  deleted_at?: string | null;
  expires_at?: string | null;
};

export type InboxMember = Profile & {
  request_state: RequestState;
  /** Groups: "admin" or "member" (the owner is conversations.created_by). */
  role?: string;
  last_read_at: string;
  public_key: string | null;
  key_updated_at: string | null;
  i_blocked: boolean;
  blocked: boolean;
};

/** Shape returned by the get_inbox() RPC (supabase/migrations/20261129000710_messaging.sql). */
export type InboxConversation = {
  id: string;
  type: "dm" | "group";
  title: string | null;
  created_by: string;
  created_at: string;
  last_message_at: string;
  request_state: RequestState;
  last_read_at: string;
  /** Disappearing messages: seconds, or null when messages stay. */
  message_ttl?: number | null;
  muted?: boolean;
  my_role?: string;
  unread: number;
  last_message: Pick<MessageRow, "id" | "sender_id" | "ciphertext" | "nonce" | "media_type" | "created_at" | "deleted_at"> | null;
  members: InboxMember[];
};

export type MediaKind = "image" | "video" | "audio" | "file";

/** Attachment description. It travels inside the encrypted payload, never in clear. */
export type MediaMeta = { kind: MediaKind; name: string; mime: string; size: number; w?: number; h?: number; dur?: number };

/** The message being answered: its id, who wrote it and a short excerpt. Encrypted like the rest of the message. */
export type ReplyRef = { id: string; u: string; x: string };

/** What the sender encrypts. */
export type Payload = { t?: string; m?: MediaMeta; r?: ReplyRef };

export type LockReason = "legacy" | "not-for-device" | "corrupt" | "no-key";

export type ChatMessage = {
  id: string;
  senderId: string;
  mine: boolean;
  createdAt: string;
  status: "sent" | "sending" | "failed";
  locked: LockReason | null;
  text: string;
  reply?: ReplyRef | null;
  deleted?: boolean;
  expiresAt?: string | null;
  media: MediaMeta | null;
  mediaPath: string | null;
  mediaNonce: string | null;
  /** The sender's key in the envelope is not one this device has seen for them. */
  keyWarning: boolean;
  /** Optimistic sends keep the original file so the bubble can preview it and retry. */
  localFile?: Blob | null;
};

export type MessageReaction = { id: string; message_id: string; user_id: string; emoji: string };

/** A line between messages: who created the group, joined, left… (conversation_log RPC). */
export type ChatEvent = {
  id: string; kind: "created" | "added" | "joined" | "left" | "removed" | "renamed" | "timer" | "admin";
  actor_id: string | null; target_id: string | null; actor: string | null; target: string | null; value: string | null; created_at: string;
};

/** A broadcast channel (my_channels / get_channel). Channels are public and not end-to-end encrypted. */
export type Channel = {
  id: string; slug: string; name: string; about: string; official: boolean; followers: number; created_at: string; owner: Profile | null;
  can_post: boolean; staff: boolean; following: boolean; muted: boolean; joined_at: string | null; last_read_at: string | null;
  welcome: string | null; last_post: { body: string; image: boolean; created_at: string } | null; unread: number;
};
export type ChannelPost = { id: string; body: string; image_url: string | null; created_at: string };
export type Trust = { since: string; followers: number; posts: number; karma: number | null; mutuals: number };
