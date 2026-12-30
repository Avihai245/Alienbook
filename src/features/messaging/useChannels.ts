"use client";
import { useCallback, useEffect, useState } from "react";
import { subscribeUserTopic } from "@/lib/userTopic";
import { myChannels } from "./api";
import type { Channel } from "./types";

/** The channels I follow, the official Alienbook Chat among them. null while loading. */
export function useChannels(uid: string) {
  const [channels, setChannels] = useState<Channel[] | null>(null);
  const load = useCallback(async () => { try { setChannels(await myChannels()); } catch { setChannels((c) => c ?? []); } }, []);
  useEffect(() => {
    void load();
    const off = subscribeUserTopic(uid, { onRefresh: () => void load(), onSubscribed: () => void load() });
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => { off(); window.removeEventListener("focus", onFocus); };
  }, [uid, load]);
  const patch = useCallback((id: string, p: Partial<Channel>) => setChannels((l) => l?.map((c) => (c.id === id ? { ...c, ...p } : c)) ?? l), []);
  return { channels, load, patch };
}
