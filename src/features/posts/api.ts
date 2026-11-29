"use client";
// Content workstream data access (posting). Shared wrappers live in @/lib/api.
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { FrequencyTag, Visibility } from "@/lib/types";

export type NewPost = {
  /** Chosen once per composed post: sending the same id again never creates a second post. */
  id: string;
  content: string;
  media_urls?: string[];
  /** Image descriptions, index-aligned with media_urls. */
  media_alt?: string[];
  frequency_tag?: FrequencyTag;
  visibility?: Visibility;
  parent_id?: string | null;
  quote_of?: string | null;
  community_id?: string | null;
  link_url?: string | null;
  is_burst?: boolean;
  poll?: { options: string[]; closes_at: string | null } | null;
};

/** Publishes a transmission (and its poll, if any) in one transaction. */
export async function createPost(p: NewPost): Promise<{ id: string; duplicate: boolean }> {
  const { data, error } = await supabase().rpc("create_transmission", {
    _id: p.id,
    _content: p.content,
    _media_urls: p.media_urls ?? [],
    _media_alt: p.media_alt ?? [],
    _frequency_tag: p.frequency_tag ?? "StarMessage",
    _visibility: p.visibility ?? "public",
    _parent_id: p.parent_id ?? null,
    _quote_of: p.quote_of ?? null,
    _community_id: p.community_id ?? null,
    _link_url: p.link_url ?? null,
    _is_burst: p.is_burst ?? false,
    _post_type: null,
    _poll_options: p.poll ? p.poll.options : null,
    _poll_closes_at: p.poll ? p.poll.closes_at : null,
  });
  if (error) throw toAppError(error);
  return data as { id: string; duplicate: boolean };
}
