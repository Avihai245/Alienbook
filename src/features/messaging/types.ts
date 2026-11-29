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
};

export type InboxMember = Profile & {
  request_state: RequestState;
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
  unread: number;
  last_message: Pick<MessageRow, "id" | "sender_id" | "ciphertext" | "nonce" | "media_type" | "created_at"> | null;
  members: InboxMember[];
};

export type MediaKind = "image" | "video" | "audio" | "file";

/** Attachment description. It travels inside the encrypted payload, never in clear. */
export type MediaMeta = { kind: MediaKind; name: string; mime: string; size: number; w?: number; h?: number; dur?: number };

/** What the sender encrypts. */
export type Payload = { t?: string; m?: MediaMeta };

export type LockReason = "legacy" | "not-for-device" | "corrupt" | "no-key";

export type ChatMessage = {
  id: string;
  senderId: string;
  mine: boolean;
  createdAt: string;
  status: "sent" | "sending" | "failed";
  locked: LockReason | null;
  text: string;
  media: MediaMeta | null;
  mediaPath: string | null;
  mediaNonce: string | null;
  /** The sender's key in the envelope is not one this device has seen for them. */
  keyWarning: boolean;
  /** Optimistic sends keep the original file so the bubble can preview it and retry. */
  localFile?: Blob | null;
};

export type MessageReaction = { id: string; message_id: string; user_id: string; emoji: string };
