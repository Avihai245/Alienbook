"use client";
import { useEffect, useState } from "react";
import { getCommunity, listCommunities } from "@/features/communities/api";
import type { CommunityCard, CommunityDetail } from "@/features/communities/types";

/** The communities the person can post in, and the chosen one's flair and rules. Loads only when the composer needs it. */
export function useMyCommunities(wanted: boolean, chosenId: string | null) {
  const [mine, setMine] = useState<CommunityCard[] | null>(null);
  const [detail, setDetail] = useState<CommunityDetail | null>(null);
  const need = wanted || !!chosenId;
  useEffect(() => {
    if (!need || mine) return;
    let on = true;
    listCommunities("mine", { limit: 50 }).then((r) => on && setMine(r.items.filter((c) => c.status === "active" && c.viewer.role))).catch(() => on && setMine([]));
    return () => { on = false; };
  }, [need, mine]);
  const slug = chosenId ? mine?.find((c) => c.id === chosenId)?.slug : undefined;
  useEffect(() => {
    setDetail(null);
    if (!slug) return;
    let on = true;
    getCommunity(slug).then((d) => on && setDetail(d)).catch(() => undefined);
    return () => { on = false; };
  }, [slug]);
  return { mine, detail };
}
