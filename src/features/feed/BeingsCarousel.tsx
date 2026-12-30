"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { toast } from "@/components/ui/toast";
import { followUser, suggestBeings, unfollowUser } from "@/lib/api";
import { emitFollowChanged, onFollowChanged } from "@/features/posts/events";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { NameMark } from "@/components/ui/VerifiedBadge";
import { pageOf } from "@/features/pages/pages";
import { orderOf } from "@/features/guides/guides";

type FollowState = "none" | "following" | "requested";

/**
 * Why a being is suggested, from what suggest_beings actually ranks on (same lineage first, then
 * followers). Never an invented reason.
 */
export function reasonFor(p: Profile, mySpecies: string | null | undefined) {
  const page = pageOf(p);
  if (page) return page.subject;
  if (p.is_demo) return orderOf(p).title;
  const key = speciesKeyFromName(p.species);
  if (mySpecies && p.species && key === speciesKeyFromName(mySpecies)) return "Same lineage";
  if (p.followers_count > 0) return `${p.followers_count.toLocaleString("en-US")} ${p.followers_count === 1 ? "follower" : "followers"}`;
  if (Date.now() - new Date(p.created_at).getTime() < 14 * 86400_000) return "New on Alienbook";
  return p.species ? SPECIES[key].name : "Suggested for you";
}

/** The right rail's "Who to follow" shows the first suggestions (suggestBeings(3)) from lg up. */
const RAIL_SHOWS = 3;
const RAIL_QUERY = "(min-width: 1024px)";

/**
 * Loads suggestions once per signed-in user. Empty for guests, on error or when nobody is left to
 * suggest. While the right rail is visible its first picks are skipped, as in the design
 * (rail = ranked[0..3], feed = ranked[3..9]), so the same being is not suggested twice on screen.
 */
export function useBeingSuggestions(limit = 9) {
  const { user } = useAuth();
  const [beings, setBeings] = useState<Profile[]>([]);
  const [railVisible, setRailVisible] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(RAIL_QUERY);
    const on = () => setRailVisible(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const uid = user?.id;
  useEffect(() => {
    if (!uid) { setBeings([]); return; }
    let on = true;
    suggestBeings(limit).then((r) => on && setBeings(r.filter((p) => p.id !== uid))).catch(() => on && setBeings([]));
    return () => { on = false; };
  }, [uid, limit]);
  return railVisible ? beings.slice(RAIL_SHOWS) : beings;
}

/** "People tuned to your frequency" (design M:1025, S:5670): a horizontal rail of 168px cards in the feed. */
export function BeingsCarousel({ beings }: { beings: Profile[] }) {
  const { user, profile } = useAuth();
  const [states, setStates] = useState<Record<string, FollowState>>({});
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => onFollowChanged(({ userId, state }) => setStates((s) => ({ ...s, [userId]: state }))), []);
  if (!user || beings.length === 0) return null;

  const toggle = async (p: Profile) => {
    const cur = states[p.id] ?? "none";
    setBusy(p.id);
    try {
      if (cur !== "none") { await unfollowUser(p.id); emitFollowChanged(p.id, "none"); }
      else {
        const r = await followUser(p.id);
        emitFollowChanged(p.id, r.state);
        toast(r.state === "requested" ? `Request sent to @${p.handle}` : `Following @${p.handle}`);
      }
    } catch (e) { toast.error("Couldn't update follow", (e as AppError).message); }
    finally { setBusy(null); }
  };

  return (
    <section aria-labelledby="beings-tuned" className="ab-card !px-0">
      <h2 id="beings-tuned" className="px-4 text-[20px] font-extrabold tracking-[-0.01em] text-ab-text">People you may like</h2>
      <p className="px-4 pb-3 text-[14px] text-ab-muted">Say hello. You can follow anyone, from any lineage.</p>
      <ul className="ab-noscroll flex gap-3 overflow-x-auto px-4 pb-1">
        {beings.map((p) => {
          const s = states[p.id] ?? "none";
          const on = s !== "none";
          return (
            <li key={p.id} className="flex w-[180px] shrink-0 flex-col items-center rounded-2xl bg-ab-surf2 p-4 text-center">
              <Link href={`/profile/${p.handle}`} tabIndex={-1} aria-hidden className="block h-[92px] w-[92px] overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p} size="lg" /></Link>
              <Link href={`/profile/${p.handle}`} className="mt-2 flex min-h-6 w-full min-w-0 items-center justify-center gap-1 text-[15px] font-bold text-ab-text hover:underline">
                <span className="truncate">{p.display_name || p.handle}</span>
                <NameMark being={p} className="ml-1 align-[-3px]" size={14} />
              </Link>
              <span className="w-full truncate text-[12px] text-ab-muted">@{p.handle}</span>
              <span className="w-full truncate text-[12px] text-ab-ink">{reasonFor(p, profile?.species)}</span>
              <button onClick={() => toggle(p)} disabled={busy === p.id} aria-label={`${on ? (s === "requested" ? "Cancel request to" : "Unfollow") : "Follow"} @${p.handle}`}
                className={on
                  ? "group/f mt-3 h-10 w-full shrink-0 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text transition-colors hover:border-ab-danger/25 hover:bg-ab-danger/10 hover:text-ab-danger disabled:opacity-60"
                  : "mt-3 h-10 w-full shrink-0 rounded-full bg-ab-text px-4 text-[15px] font-bold text-ab-bg transition-colors hover:bg-ab-text/85 disabled:opacity-60"}>
                {s === "following" ? <><span className="group-hover/f:hidden">Following</span><span className="hidden group-hover/f:inline">Unfollow</span></>
                  : s === "requested" ? <><span className="group-hover/f:hidden">Requested</span><span className="hidden group-hover/f:inline">Cancel</span></> : "Follow"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
